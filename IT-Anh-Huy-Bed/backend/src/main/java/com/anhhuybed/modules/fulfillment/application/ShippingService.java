package com.anhhuybed.modules.fulfillment.application;

import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.notification.application.NotificationDispatcher;
import com.anhhuybed.modules.notification.domain.ShipmentStatusNotification;
import com.anhhuybed.modules.order.application.OrderCommandService;
import com.anhhuybed.modules.order.application.OrderOpsService;
import com.anhhuybed.modules.order.domain.OrderStatus;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style packing and shipping. Steps: confirmed order → "Bắt đầu soạn" (a packing slip DG000001 is opened) →
 * scan each item and "Đóng gói xong" (a shipment waiting for pickup is created with the COD to collect) → print the
 * delivery slip → hand a batch of parcels to the carrier (BG... handover note) → carrier status updates
 * (delivered completes the order, returned cancels it and frees the reserved stock) → COD reconciliation, which
 * records the money on the order as a COD payment.
 */
@Service
public class ShippingService {

    static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    public static final Map<String, String> SHIPMENT_LABELS = new LinkedHashMap<>();
    static {
        SHIPMENT_LABELS.put("PENDING", "Chờ lấy hàng");
        SHIPMENT_LABELS.put("READY_TO_SHIP", "Chờ lấy hàng");
        SHIPMENT_LABELS.put("IN_TRANSIT", "Đã lấy hàng");
        SHIPMENT_LABELS.put("OUT_FOR_DELIVERY", "Đang giao");
        SHIPMENT_LABELS.put("FAILED_DELIVERY", "Chờ giao lại");
        SHIPMENT_LABELS.put("RETURNING", "Đang hoàn");
        SHIPMENT_LABELS.put("RETURNED", "Đã hoàn");
        SHIPMENT_LABELS.put("DELIVERED", "Đã giao");
        SHIPMENT_LABELS.put("CANCELLED", "Hủy giao");
    }

    private static final Map<String, Set<String>> SHIP_FLOW = Map.of(
        "IN_TRANSIT", Set.of("OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY", "RETURNING"),
        "OUT_FOR_DELIVERY", Set.of("DELIVERED", "FAILED_DELIVERY", "RETURNING"),
        "FAILED_DELIVERY", Set.of("OUT_FOR_DELIVERY", "DELIVERED", "RETURNING"),
        "RETURNING", Set.of("RETURNED"));

    public record QueueRow(Long orderId, String orderCode, String customerName, String customerPhone, String shippingAddress,
                           String channel, String orderStatus, long totalVnd, long dueVnd, int itemCount, Instant createdAt,
                           LocalDate deliveryDate, Long fulfillmentId, String fulfillmentCode, String fulfillmentStatus,
                           Instant packedAt, Instant printedAt, boolean scanVerified, Long shipmentId, String carrierCode,
                           String trackingNumber, long codAmountVnd, String note) {}
    public record Counts(long toPick, long picking, long packed, Map<String, Long> shipments, long codPendingCount,
                         long codPendingVnd) {}
    public record StartResult(int started, List<String> skipped) {}
    public record PackLine(Long variantId, String sku, String barcode, String name, int quantity) {}
    public record PackView(QueueRow row, List<PackLine> lines) {}
    public record PackRequest(Map<Long, Integer> scanned, boolean skipScan, String carrierCode, String trackingNumber,
                              Long codAmountVnd, Long shippingFeeVnd, Integer weightG, String note) {}
    public record HandoverRequest(List<Long> fulfillmentIds, String carrierCode, String note) {}
    public record Handover(Long id, String code, String carrierCode, String carrierName, String note, String createdByName,
                           Instant createdAt, int parcels, long codVnd) {}
    public record HandoverView(Handover handover, List<ShipmentRow> shipments) {}
    public record ShipmentRow(Long id, Long orderId, String orderCode, String customerName, String customerPhone,
                              String shippingAddress, String carrierCode, String carrierName, String trackingNumber,
                              String trackingUrl, String status, String statusLabel, long shippingFeeVnd, long codAmountVnd,
                              Instant codSettledAt, String codSettleRef, String fulfillmentCode, String handoverCode,
                              Instant createdAt, Instant pickedUpAt, Instant deliveredAt, Instant updatedAt, String note) {}
    public record TrackingRow(String status, String statusLabel, String description, Instant occurredAt) {}
    public record ShipmentView(ShipmentRow shipment, List<TrackingRow> events, List<String> nextStatuses) {}
    public record StatusRequest(String status, String trackingNumber, String note) {}
    public record SettleRequest(List<Long> shipmentIds, String reference, String note) {}
    public record SettleResult(int settled, long totalVnd) {}
    public record OverviewRow(String status, String label, long count, long codVnd) {}
    public record CarrierRow(String carrierCode, String carrierName, long count, long delivered, long codVnd) {}
    public record Overview(LocalDate from, LocalDate to, List<OverviewRow> byStatus, List<CarrierRow> byCarrier,
                           long total, long delivered, long returned) {}
    public record OrderShipping(List<QueueRow> fulfillments, List<ShipmentRow> shipments) {}

    private final JdbcClient jdbc;
    private final AuditLogService audit;
    private final OrderCommandService orders;
    private final OrderOpsService orderOps;
    private final NotificationDispatcher notifications;

    public ShippingService(JdbcClient jdbc, AuditLogService audit, OrderCommandService orders, OrderOpsService orderOps,
                           NotificationDispatcher notifications) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.orders = orders;
        this.orderOps = orderOps;
        this.notifications = notifications;
    }

    // ------------------------------------------------------------------ queue

    private static final String DUE = """
        CASE WHEN o.payment_status IN ('PAID', 'REFUNDED', 'PARTIALLY_REFUNDED') THEN 0
             ELSE GREATEST(o.total_vnd - COALESCE((SELECT SUM(op.amount_vnd) FROM order_payments op WHERE op.order_id = o.id), 0), 0) END""";

    private static final String QUEUE_SELECT = """
        SELECT o.id, o.order_code, o.customer_name, o.customer_phone, o.shipping_address, o.channel, o.order_status, o.total_vnd,
               """ + DUE + """
        ,      (SELECT COALESCE(SUM(l.quantity), 0) FROM order_lines l WHERE l.order_id = o.id), o.created_at, o.delivery_date,
               f.id, f.fulfillment_code, f.status, f.packed_at, f.printed_at, COALESCE(f.scan_verified, FALSE),
               s.id, s.carrier_code, s.tracking_number, COALESCE(s.cod_amount_vnd, 0), o.note
        FROM orders o
        LEFT JOIN LATERAL (SELECT * FROM fulfillments x WHERE x.order_id = o.id AND x.status <> 'CANCELLED' ORDER BY x.id DESC LIMIT 1) f ON TRUE
        LEFT JOIN LATERAL (SELECT * FROM shipments y WHERE y.fulfillment_id = f.id AND y.status <> 'CANCELLED' ORDER BY y.id DESC LIMIT 1) s ON TRUE
        """;

    private static QueueRow queueRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp packed = rs.getTimestamp(16);
        Timestamp printed = rs.getTimestamp(17);
        return new QueueRow(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
            rs.getString(7), rs.getLong(8), rs.getLong(9), rs.getInt(10), rs.getTimestamp(11).toInstant(),
            rs.getObject(12, LocalDate.class), (Long) rs.getObject(13), rs.getString(14), rs.getString(15),
            packed == null ? null : packed.toInstant(), printed == null ? null : printed.toInstant(), rs.getBoolean(18),
            (Long) rs.getObject(19), rs.getString(20), rs.getString(21), rs.getLong(22), rs.getString(23));
    }

    private static String stepWhere(String step) {
        return switch (step == null ? "TO_PICK" : step.toUpperCase(Locale.ROOT)) {
            case "TO_PICK" -> " o.order_status IN ('CONFIRMED', 'PROCESSING') AND o.fulfillment_status = 'UNFULFILLED' AND f.id IS NULL ";
            case "PICKING" -> " f.status = 'PICKING' ";
            case "PACKED" -> " f.status = 'PACKED' ";
            default -> throw new BusinessRuleException("Bước không hợp lệ: " + step);
        };
    }

    @Transactional(readOnly = true)
    public List<QueueRow> queue(AuthPrincipal p, String step, String q, String carrier) {
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        return jdbc.sql(QUEUE_SELECT + " WHERE o.archived_at IS NULL AND " + stepWhere(step) + """
             AND (:all OR o.branch_id IN (:branches))
             AND (CAST(:q AS TEXT) IS NULL OR lower(o.order_code) LIKE :q OR lower(o.customer_name) LIKE :q OR o.customer_phone LIKE :q
                  OR lower(COALESCE(f.fulfillment_code, '')) LIKE :q)
             AND (CAST(:carrier AS TEXT) IS NULL OR s.carrier_code = :carrier)
            ORDER BY o.delivery_date NULLS LAST, o.created_at LIMIT 300""")
            .param("all", p.isSuperAdmin()).param("branches", branches(p)).param("q", like)
            .param("carrier", carrier == null || carrier.isBlank() ? null : carrier.trim().toUpperCase(Locale.ROOT))
            .query((rs, i) -> queueRow(rs)).list();
    }

    @Transactional(readOnly = true)
    public Counts counts(AuthPrincipal p) {
        Map<String, Long> c = new HashMap<>();
        for (String step : List.of("TO_PICK", "PICKING", "PACKED")) {
            c.put(step, jdbc.sql("SELECT COUNT(*) FROM (" + QUEUE_SELECT + " WHERE o.archived_at IS NULL AND " + stepWhere(step)
                    + " AND (:all OR o.branch_id IN (:branches))) x")
                .param("all", p.isSuperAdmin()).param("branches", branches(p)).query(Long.class).single());
        }
        Map<String, Long> ships = new LinkedHashMap<>();
        jdbc.sql("""
            SELECT s.status, COUNT(*) FROM shipments s JOIN orders o ON o.id = s.order_id
            WHERE s.status NOT IN ('DELIVERED', 'RETURNED', 'CANCELLED') AND (:all OR o.branch_id IN (:branches)) GROUP BY s.status""")
            .param("all", p.isSuperAdmin()).param("branches", branches(p))
            .query((rs, i) -> ships.put(rs.getString(1), rs.getLong(2))).list();
        long[] cod = jdbc.sql("""
            SELECT COUNT(*), COALESCE(SUM(s.cod_amount_vnd), 0) FROM shipments s JOIN orders o ON o.id = s.order_id
            WHERE s.status = 'DELIVERED' AND s.cod_amount_vnd > 0 AND s.cod_settled_at IS NULL AND (:all OR o.branch_id IN (:branches))""")
            .param("all", p.isSuperAdmin()).param("branches", branches(p))
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2) }).single();
        return new Counts(c.get("TO_PICK"), c.get("PICKING"), c.get("PACKED"), ships, cod[0], cod[1]);
    }

    // ------------------------------------------------------------------ picking & packing

    @Transactional
    public StartResult start(AuthPrincipal p, List<Long> orderIds, String ip) {
        if (orderIds == null || orderIds.isEmpty()) throw new BusinessRuleException("Chọn ít nhất một đơn");
        if (orderIds.size() > 200) throw new BusinessRuleException("Tối đa 200 đơn mỗi lần");
        int started = 0;
        List<String> skipped = new ArrayList<>();
        for (Long id : orderIds) {
            Object[] o = jdbc.sql("""
                SELECT order_code, order_status, fulfillment_status, stock_state, branch_id,
                       EXISTS (SELECT 1 FROM fulfillments f WHERE f.order_id = orders.id AND f.status <> 'CANCELLED')
                FROM orders WHERE id = ?""").param(id)
                .query((rs, i) -> new Object[] { rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getObject(5), rs.getBoolean(6) })
                .optional().orElse(null);
            if (o == null) { skipped.add("#" + id + ": không tìm thấy"); continue; }
            String code = (String) o[0];
            Long branchId = ((Number) o[4]).longValue();
            if (!p.hasBranchAccess(branchId)) { skipped.add(code + ": không thuộc chi nhánh của bạn"); continue; }
            if (!Set.of("CONFIRMED", "PROCESSING").contains((String) o[1])) {
                skipped.add(code + (Set.of("COMPLETED", "CANCELLED").contains((String) o[1]) ? ": đơn đã hoàn thành hoặc đã hủy" : ": đơn chưa xác nhận"));
                continue;
            }
            if ((Boolean) o[5] || !"UNFULFILLED".equals(o[2])) { skipped.add(code + ": đã có phiếu đóng gói"); continue; }
            if (!"RESERVED".equals(o[3])) { skipped.add(code + ": đơn chưa giữ hàng trong kho"); continue; }
            Long wh = jdbc.sql("SELECT id FROM warehouses WHERE branch_id = ? AND is_active ORDER BY id LIMIT 1").param(branchId)
                .query(Long.class).optional()
                .orElseGet(() -> jdbc.sql("SELECT id FROM warehouses WHERE is_active ORDER BY id LIMIT 1").query(Long.class).optional()
                    .orElseThrow(() -> new BusinessRuleException("Chưa có kho nào đang hoạt động")));
            long seq = jdbc.sql("SELECT nextval('fulfillment_code_seq')").query(Long.class).single();
            String fcode = String.format("DG%06d", seq);
            jdbc.sql("INSERT INTO fulfillments (order_id, warehouse_id, fulfillment_code, status) VALUES (?,?,?,'PICKING')")
                .params(id, wh, fcode).update();
            if ("CONFIRMED".equals(o[1])) orders.changeStatus(p, id, OrderStatus.PROCESSING, "Bắt đầu soạn hàng " + fcode, ip);
            setOrderFulfillment(p, id, (String) o[2], "PICKING", "Soạn hàng " + fcode);
            audit.record("STAFF", p.id(), branchId, "PACKING_START", "ORDER", String.valueOf(id), null, Map.of("fulfillmentCode", fcode), ip);
            started++;
        }
        return new StartResult(started, skipped);
    }

    @Transactional(readOnly = true)
    public PackView packView(AuthPrincipal p, Long fulfillmentId) {
        QueueRow row = rowByFulfillment(p, fulfillmentId);
        List<PackLine> lines = jdbc.sql("""
            SELECT l.variant_id, COALESCE(v.sku, l.sku_snapshot), v.barcode,
                   l.name_snapshot || COALESCE(' · ' || l.size_snapshot, '') || COALESCE(' · ' || l.color_snapshot, ''), SUM(l.quantity)
            FROM order_lines l LEFT JOIN product_variants v ON v.id = l.variant_id WHERE l.order_id = ?
            GROUP BY l.variant_id, v.sku, l.sku_snapshot, v.barcode, l.name_snapshot, l.size_snapshot, l.color_snapshot ORDER BY MIN(l.id)""")
            .param(row.orderId())
            .query((rs, i) -> new PackLine((Long) rs.getObject(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5))).list();
        return new PackView(row, lines);
    }

    @Transactional
    public PackView pack(AuthPrincipal p, Long fulfillmentId, PackRequest r, String ip) {
        PackView v = packView(p, fulfillmentId);
        QueueRow row = v.row();
        if (!"PICKING".equals(row.fulfillmentStatus())) throw new BusinessRuleException("Phiếu không ở bước soạn hàng");
        if (!r.skipScan()) {
            Map<Long, Integer> want = new HashMap<>();
            v.lines().forEach(l -> want.merge(l.variantId(), l.quantity(), Integer::sum));
            Map<Long, Integer> got = r.scanned() == null ? Map.of() : r.scanned();
            for (var e : want.entrySet()) {
                int n = got.getOrDefault(e.getKey(), 0);
                if (n != e.getValue()) {
                    String name = v.lines().stream().filter(l -> java.util.Objects.equals(l.variantId(), e.getKey())).findFirst().map(PackLine::name).orElse("");
                    throw new BusinessRuleException("Chưa quét đủ: " + name + " (" + n + "/" + e.getValue() + ")");
                }
            }
            for (Long k : got.keySet()) if (!want.containsKey(k) && got.get(k) > 0) throw new BusinessRuleException("Có sản phẩm quét không thuộc đơn");
        }
        String carrier = r.carrierCode() == null ? "" : r.carrierCode().trim().toUpperCase(Locale.ROOT);
        boolean carrierOk = jdbc.sql("SELECT EXISTS (SELECT 1 FROM shipping_carriers WHERE code = ? AND is_active)").param(carrier)
            .query(Boolean.class).single();
        if (!carrierOk) throw new BusinessRuleException("Chọn đơn vị vận chuyển");
        long cod = r.codAmountVnd() == null ? row.dueVnd() : r.codAmountVnd();
        if (cod < 0 || cod > row.dueVnd()) throw new BusinessRuleException("Tiền thu hộ (COD) tối đa bằng số khách còn phải trả: " + row.dueVnd() + "đ");
        long fee = r.shippingFeeVnd() == null
            ? jdbc.sql("SELECT shipping_fee_vnd FROM orders WHERE id = ?").param(row.orderId()).query(Long.class).single()
            : Math.max(0, r.shippingFeeVnd());
        if (r.weightG() != null && (r.weightG() < 0 || r.weightG() > 500_000)) throw new BusinessRuleException("Khối lượng không hợp lệ");
        String tracking = trim(r.trackingNumber(), 80);
        jdbc.sql("""
            UPDATE fulfillments SET status = 'PACKED', packed_by = ?, packed_at = now(), scan_verified = ?, weight_g = ?,
                   note = COALESCE(?, note), updated_at = now() WHERE id = ?""")
            .params(p.id(), !r.skipScan(), r.weightG(), trim(r.note(), 500), fulfillmentId).update();
        jdbc.sql("""
            INSERT INTO shipments (order_id, fulfillment_id, carrier_code, tracking_number, status, shipping_fee_vnd, cod_amount_vnd, note)
            VALUES (?,?,?,?,'PENDING',?,?,?)""")
            .params(row.orderId(), fulfillmentId, carrier, tracking, fee, cod, trim(r.note(), 500)).update();
        setOrderFulfillment(p, row.orderId(), "PICKING", "PACKED", "Đóng gói xong " + row.fulfillmentCode());
        audit.record("STAFF", p.id(), null, "PACKING_DONE", "ORDER", String.valueOf(row.orderId()), null,
            Map.of("fulfillmentCode", row.fulfillmentCode(), "carrier", carrier, "codVnd", cod, "scanned", !r.skipScan()), ip);
        return packView(p, fulfillmentId);
    }

    @Transactional
    public int markPrinted(AuthPrincipal p, List<Long> fulfillmentIds) {
        if (fulfillmentIds == null || fulfillmentIds.isEmpty()) return 0;
        fulfillmentIds.forEach(id -> rowByFulfillment(p, id));
        return jdbc.sql("UPDATE fulfillments SET printed_at = now(), updated_at = now() WHERE id IN (:ids)")
            .param("ids", fulfillmentIds).update();
    }

    /** Undo picking/packing before handover: the order goes back to "waiting for picking". */
    @Transactional
    public void cancelPacking(AuthPrincipal p, Long fulfillmentId, String note, String ip) {
        QueueRow row = rowByFulfillment(p, fulfillmentId);
        if (!Set.of("PICKING", "PACKED").contains(row.fulfillmentStatus())) throw new BusinessRuleException("Đã bàn giao, không thể hủy đóng gói");
        jdbc.sql("UPDATE fulfillments SET status = 'CANCELLED', note = COALESCE(?, note), updated_at = now() WHERE id = ?")
            .params(trim(note, 500), fulfillmentId).update();
        jdbc.sql("UPDATE shipments SET status = 'CANCELLED', updated_at = now() WHERE fulfillment_id = ? AND status IN ('PENDING', 'READY_TO_SHIP')")
            .param(fulfillmentId).update();
        String from = jdbc.sql("SELECT fulfillment_status FROM orders WHERE id = ?").param(row.orderId()).query(String.class).single();
        setOrderFulfillment(p, row.orderId(), from, "UNFULFILLED", "Hủy phiếu " + row.fulfillmentCode() + (note == null ? "" : ": " + note));
        audit.record("STAFF", p.id(), null, "PACKING_CANCEL", "ORDER", String.valueOf(row.orderId()), null,
            Map.of("fulfillmentCode", row.fulfillmentCode()), ip);
    }

    // ------------------------------------------------------------------ handover

    @Transactional
    public HandoverView handover(AuthPrincipal p, HandoverRequest r, String ip) {
        if (r.fulfillmentIds() == null || r.fulfillmentIds().isEmpty()) throw new BusinessRuleException("Chọn kiện hàng để bàn giao");
        List<QueueRow> rows = r.fulfillmentIds().stream().map(id -> rowByFulfillment(p, id)).toList();
        String carrier = r.carrierCode() == null || r.carrierCode().isBlank() ? rows.get(0).carrierCode() : r.carrierCode().trim().toUpperCase(Locale.ROOT);
        for (QueueRow q : rows) {
            if (!"PACKED".equals(q.fulfillmentStatus())) throw new BusinessRuleException(q.fulfillmentCode() + " chưa đóng gói xong");
            if (!carrier.equals(q.carrierCode())) throw new BusinessRuleException(q.fulfillmentCode() + " thuộc đơn vị vận chuyển khác (" + q.carrierCode() + ")");
        }
        String prefix = "BG" + LocalDate.now(VN).format(DateTimeFormatter.ofPattern("yyMMdd")) + "-";
        long n = jdbc.sql("SELECT COUNT(*) FROM handover_batches WHERE code LIKE ?").param(prefix + "%").query(Long.class).single();
        String code = prefix + String.format("%03d", n + 1);
        Long batchId = jdbc.sql("INSERT INTO handover_batches (code, carrier_code, note, created_by) VALUES (?,?,?,?) RETURNING id")
            .params(code, carrier, trim(r.note(), 500), p.id()).query(Long.class).single();
        for (QueueRow q : rows) {
            jdbc.sql("UPDATE fulfillments SET status = 'HANDED_OVER', handed_over_at = now(), updated_at = now() WHERE id = ?")
                .param(q.fulfillmentId()).update();
            jdbc.sql("""
                UPDATE shipments SET status = 'IN_TRANSIT', handover_batch_id = ?, picked_up_at = now(), updated_at = now()
                WHERE id = ?""").params(batchId, q.shipmentId()).update();
            event(q.shipmentId(), "IN_TRANSIT", "Bàn giao cho đơn vị vận chuyển (" + code + ")");
            setOrderFulfillment(p, q.orderId(), "PACKED", "HANDED_OVER", "Bàn giao " + code);
            notifications.sendShipmentStatus(new ShipmentStatusNotification(q.orderCode(), q.trackingNumber(), carrier, "IN_TRANSIT",
                q.customerPhone(), null, Instant.now()));
        }
        audit.record("STAFF", p.id(), null, "HANDOVER_CREATE", "HANDOVER", String.valueOf(batchId), null,
            Map.of("code", code, "carrier", carrier, "parcels", rows.size()), ip);
        return handoverView(p, batchId);
    }

    private static final String HANDOVER_SELECT = """
        SELECT h.id, h.code, h.carrier_code, COALESCE(c.name, h.carrier_code), h.note, u.full_name, h.created_at,
               (SELECT COUNT(*) FROM shipments s WHERE s.handover_batch_id = h.id),
               (SELECT COALESCE(SUM(s.cod_amount_vnd), 0) FROM shipments s WHERE s.handover_batch_id = h.id)
        FROM handover_batches h LEFT JOIN shipping_carriers c ON c.code = h.carrier_code LEFT JOIN staff_users u ON u.id = h.created_by
        """;

    private static Handover handoverRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Handover(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
            rs.getTimestamp(7).toInstant(), rs.getInt(8), rs.getLong(9));
    }

    @Transactional(readOnly = true)
    public List<Handover> handovers() {
        return jdbc.sql(HANDOVER_SELECT + " ORDER BY h.id DESC LIMIT 100").query((rs, i) -> handoverRow(rs)).list();
    }

    @Transactional(readOnly = true)
    public HandoverView handoverView(AuthPrincipal p, Long id) {
        Handover h = jdbc.sql(HANDOVER_SELECT + " WHERE h.id = ?").param(id).query((rs, i) -> handoverRow(rs)).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy biên bản bàn giao"));
        List<ShipmentRow> ships = jdbc.sql(SHIP_SELECT + " WHERE s.handover_batch_id = :id AND (:all OR o.branch_id IN (:branches)) ORDER BY s.id")
            .param("id", id).param("all", p.isSuperAdmin()).param("branches", branches(p)).query((rs, i) -> shipRow(rs)).list();
        return new HandoverView(h, ships);
    }

    // ------------------------------------------------------------------ shipments

    private static final String SHIP_SELECT = """
        SELECT s.id, o.id, o.order_code, o.customer_name, o.customer_phone, o.shipping_address, s.carrier_code,
               COALESCE(c.name, s.carrier_code), s.tracking_number,
               CASE WHEN c.tracking_url_template IS NOT NULL AND s.tracking_number IS NOT NULL
                    THEN replace(c.tracking_url_template, '{code}', s.tracking_number) END,
               s.status, s.shipping_fee_vnd, s.cod_amount_vnd, s.cod_settled_at, s.cod_settle_ref, f.fulfillment_code, h.code,
               s.created_at, s.picked_up_at, s.delivered_at, s.updated_at, s.note
        FROM shipments s JOIN orders o ON o.id = s.order_id
        LEFT JOIN shipping_carriers c ON c.code = s.carrier_code
        LEFT JOIN fulfillments f ON f.id = s.fulfillment_id
        LEFT JOIN handover_batches h ON h.id = s.handover_batch_id
        """;

    private static Instant ts(java.sql.ResultSet rs, int i) throws java.sql.SQLException {
        Timestamp t = rs.getTimestamp(i);
        return t == null ? null : t.toInstant();
    }

    private static ShipmentRow shipRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        String st = rs.getString(11);
        return new ShipmentRow(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
            rs.getString(7), rs.getString(8), rs.getString(9), rs.getString(10), st, SHIPMENT_LABELS.getOrDefault(st, st),
            rs.getLong(12), rs.getLong(13), ts(rs, 14), rs.getString(15), rs.getString(16), rs.getString(17), ts(rs, 18),
            ts(rs, 19), ts(rs, 20), ts(rs, 21), rs.getString(22));
    }

    @Transactional(readOnly = true)
    public PageResponse<ShipmentRow> shipments(AuthPrincipal p, String status, String carrier, String q, String cod, int page, int size) {
        int sz = Math.min(Math.max(size, 1), 100);
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        List<String> statuses = status == null || status.isBlank() ? null
            : ("PENDING".equalsIgnoreCase(status) ? List.of("PENDING", "READY_TO_SHIP") : List.of(status.trim().toUpperCase(Locale.ROOT)));
        String codWhere = switch (cod == null ? "" : cod.toUpperCase(Locale.ROOT)) {
            case "PENDING" -> " AND s.status = 'DELIVERED' AND s.cod_amount_vnd > 0 AND s.cod_settled_at IS NULL";
            case "SETTLED" -> " AND s.cod_settled_at IS NOT NULL";
            case "" -> "";
            default -> throw new BusinessRuleException("Bộ lọc COD không hợp lệ");
        };
        String where = " WHERE (:all OR o.branch_id IN (:branches))"
            + (statuses == null ? "" : " AND s.status IN (:statuses)")
            + " AND (CAST(:carrier AS TEXT) IS NULL OR s.carrier_code = :carrier)"
            + " AND (CAST(:q AS TEXT) IS NULL OR lower(o.order_code) LIKE :q OR lower(COALESCE(s.tracking_number, '')) LIKE :q"
            + "      OR lower(o.customer_name) LIKE :q OR o.customer_phone LIKE :q)" + codWhere;
        String carrierCode = carrier == null || carrier.isBlank() ? null : carrier.trim().toUpperCase(Locale.ROOT);
        var countQ = jdbc.sql("SELECT COUNT(*) FROM shipments s JOIN orders o ON o.id = s.order_id" + where)
            .param("all", p.isSuperAdmin()).param("branches", branches(p)).param("carrier", carrierCode).param("q", like);
        var listQ = jdbc.sql(SHIP_SELECT + where + " ORDER BY s.updated_at DESC, s.id DESC LIMIT :lim OFFSET :off")
            .param("all", p.isSuperAdmin()).param("branches", branches(p)).param("carrier", carrierCode).param("q", like)
            .param("lim", sz).param("off", Math.max(page, 0) * sz);
        if (statuses != null) {
            countQ = countQ.param("statuses", statuses);
            listQ = listQ.param("statuses", statuses);
        }
        long total = countQ.query(Long.class).single();
        List<ShipmentRow> rows = listQ.query((rs, i) -> shipRow(rs)).list();
        return new PageResponse<>(rows, Math.max(page, 0), sz, total, (int) ((total + sz - 1) / sz));
    }

    @Transactional(readOnly = true)
    public ShipmentView shipment(AuthPrincipal p, Long id) {
        ShipmentRow s = jdbc.sql(SHIP_SELECT + " WHERE s.id = :id AND (:all OR o.branch_id IN (:branches))")
            .param("id", id).param("all", p.isSuperAdmin()).param("branches", branches(p))
            .query((rs, i) -> shipRow(rs)).optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vận đơn"));
        List<TrackingRow> events = jdbc.sql("SELECT status, description, occurred_at FROM tracking_events WHERE shipment_id = ? ORDER BY occurred_at DESC, id DESC")
            .param(id).query((rs, i) -> new TrackingRow(rs.getString(1), SHIPMENT_LABELS.getOrDefault(rs.getString(1), rs.getString(1)),
                rs.getString(2), rs.getTimestamp(3).toInstant())).list();
        return new ShipmentView(s, events, List.copyOf(SHIP_FLOW.getOrDefault(s.status(), Set.of())).stream()
            .sorted(java.util.Comparator.comparingInt(x -> new ArrayList<>(SHIPMENT_LABELS.keySet()).indexOf(x))).toList());
    }

    @Transactional
    public ShipmentView updateShipment(AuthPrincipal p, Long id, StatusRequest r, String ip) {
        ShipmentView v = shipment(p, id);
        ShipmentRow s = v.shipment();
        String tracking = trim(r.trackingNumber(), 80);
        if (tracking != null && !tracking.equals(s.trackingNumber())) {
            jdbc.sql("UPDATE shipments SET tracking_number = ?, updated_at = now() WHERE id = ?").params(tracking, id).update();
        }
        String target = r.status() == null || r.status().isBlank() ? null : r.status().trim().toUpperCase(Locale.ROOT);
        if (target != null && !target.equals(s.status())) {
            if (!SHIP_FLOW.getOrDefault(s.status(), Set.of()).contains(target)) {
                throw new BusinessRuleException("Không thể chuyển vận đơn từ “" + s.statusLabel() + "” sang “" + SHIPMENT_LABELS.getOrDefault(target, target) + "”");
            }
            if ("FAILED_DELIVERY".equals(target) && (r.note() == null || r.note().isBlank())) throw new BusinessRuleException("Ghi lý do giao không thành công");
            jdbc.sql("UPDATE shipments SET status = ?, note = COALESCE(?, note), delivered_at = CASE WHEN ? = 'DELIVERED' THEN now() ELSE delivered_at END, updated_at = now() WHERE id = ?")
                .params(target, trim(r.note(), 500), target, id).update();
            event(id, target, r.note() == null || r.note().isBlank() ? SHIPMENT_LABELS.get(target) : r.note().trim());
            String orderFrom = jdbc.sql("SELECT fulfillment_status FROM orders WHERE id = ?").param(s.orderId()).query(String.class).single();
            String orderTo = switch (target) {
                case "DELIVERED" -> "DELIVERED";
                case "RETURNING" -> "RETURNING";
                case "RETURNED" -> "RETURNED";
                default -> "IN_TRANSIT";
            };
            setOrderFulfillment(p, s.orderId(), orderFrom, orderTo, SHIPMENT_LABELS.get(target) + " (" + s.carrierName() + ")");
            String orderStatus = jdbc.sql("SELECT order_status FROM orders WHERE id = ?").param(s.orderId()).query(String.class).single();
            if ("DELIVERED".equals(target) && Set.of("CONFIRMED", "PROCESSING").contains(orderStatus)) {
                orders.changeStatus(p, s.orderId(), OrderStatus.COMPLETED, "Giao hàng thành công", ip);
            }
            if ("RETURNED".equals(target) && Set.of("CONFIRMED", "PROCESSING").contains(orderStatus)) {
                orders.changeStatus(p, s.orderId(), OrderStatus.CANCELLED, "Giao không thành công, hàng đã hoàn về kho", ip);
            }
            notifications.sendShipmentStatus(new ShipmentStatusNotification(s.orderCode(), tracking != null ? tracking : s.trackingNumber(),
                s.carrierCode(), target, s.customerPhone(), null, Instant.now()));
            audit.record("STAFF", p.id(), null, "SHIPMENT_STATUS", "ORDER", String.valueOf(s.orderId()),
                Map.of("status", s.status()), Map.of("status", target), ip);
        }
        return shipment(p, id);
    }

    // ------------------------------------------------------------------ COD

    @Transactional
    public SettleResult settleCod(AuthPrincipal p, SettleRequest r, String ip) {
        if (r.shipmentIds() == null || r.shipmentIds().isEmpty()) throw new BusinessRuleException("Chọn vận đơn cần đối soát");
        String ref = trim(r.reference(), 120);
        int n = 0;
        long total = 0;
        for (Long id : r.shipmentIds()) {
            ShipmentRow s = shipment(p, id).shipment();
            if (!"DELIVERED".equals(s.status())) throw new BusinessRuleException(s.orderCode() + ": vận đơn chưa giao thành công");
            if (s.codSettledAt() != null) throw new BusinessRuleException(s.orderCode() + ": đã đối soát rồi");
            if (s.codAmountVnd() <= 0) continue;
            long due = jdbc.sql("SELECT " + DUE + " FROM orders o WHERE o.id = ?").param(s.orderId()).query(Long.class).single();
            long amount = Math.min(due, s.codAmountVnd());
            if (amount > 0) {
                orderOps.receive(p, s.orderId(), new OrderOpsService.ReceiveRequest(amount, "COD",
                    ref == null ? "Đối soát COD " + s.carrierName() : ref, trim(r.note(), 500)), ip);
            }
            jdbc.sql("UPDATE shipments SET cod_settled_at = now(), cod_settle_ref = ?, updated_at = now() WHERE id = ?").params(ref, id).update();
            n++;
            total += amount;
        }
        audit.record("STAFF", p.id(), null, "COD_SETTLE", "SHIPMENT", null, null, Map.of("count", n, "totalVnd", total), ip);
        return new SettleResult(n, total);
    }

    // ------------------------------------------------------------------ overview & order panel

    @Transactional(readOnly = true)
    public Overview overview(AuthPrincipal p, LocalDate from, LocalDate to) {
        LocalDate t = to == null ? LocalDate.now(VN) : to;
        LocalDate f = from == null ? t.minusDays(29) : from;
        if (t.isBefore(f)) throw new BusinessRuleException("Khoảng ngày không hợp lệ");
        Timestamp start = Timestamp.from(f.atStartOfDay(VN).toInstant());
        Timestamp end = Timestamp.from(t.plusDays(1).atStartOfDay(VN).toInstant());
        Map<String, long[]> by = new LinkedHashMap<>();
        jdbc.sql("""
            SELECT CASE WHEN s.status = 'READY_TO_SHIP' THEN 'PENDING' ELSE s.status END AS st, COUNT(*), COALESCE(SUM(s.cod_amount_vnd), 0)
            FROM shipments s JOIN orders o ON o.id = s.order_id
            WHERE s.created_at >= :start AND s.created_at < :end AND (:all OR o.branch_id IN (:branches)) GROUP BY st""")
            .param("start", start).param("end", end).param("all", p.isSuperAdmin()).param("branches", branches(p))
            .query((rs, i) -> by.put(rs.getString(1), new long[] { rs.getLong(2), rs.getLong(3) })).list();
        List<OverviewRow> rows = new ArrayList<>();
        for (String st : SHIPMENT_LABELS.keySet()) {
            if ("READY_TO_SHIP".equals(st)) continue;
            long[] v = by.getOrDefault(st, new long[] { 0, 0 });
            rows.add(new OverviewRow(st, SHIPMENT_LABELS.get(st), v[0], v[1]));
        }
        List<CarrierRow> carriers = jdbc.sql("""
            SELECT s.carrier_code, COALESCE(c.name, s.carrier_code), COUNT(*), COUNT(*) FILTER (WHERE s.status = 'DELIVERED'),
                   COALESCE(SUM(s.cod_amount_vnd), 0)
            FROM shipments s JOIN orders o ON o.id = s.order_id LEFT JOIN shipping_carriers c ON c.code = s.carrier_code
            WHERE s.created_at >= :start AND s.created_at < :end AND s.status <> 'CANCELLED' AND (:all OR o.branch_id IN (:branches))
            GROUP BY s.carrier_code, c.name ORDER BY COUNT(*) DESC""")
            .param("start", start).param("end", end).param("all", p.isSuperAdmin()).param("branches", branches(p))
            .query((rs, i) -> new CarrierRow(rs.getString(1), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getLong(5))).list();
        long total = rows.stream().filter(x -> !"CANCELLED".equals(x.status())).mapToLong(OverviewRow::count).sum();
        long delivered = by.getOrDefault("DELIVERED", new long[] { 0, 0 })[0];
        long returned = by.getOrDefault("RETURNED", new long[] { 0, 0 })[0] + by.getOrDefault("RETURNING", new long[] { 0, 0 })[0];
        return new Overview(f, t, rows, carriers, total, delivered, returned);
    }

    @Transactional(readOnly = true)
    public OrderShipping orderShipping(AuthPrincipal p, Long orderId) {
        Long branch = jdbc.sql("SELECT branch_id FROM orders WHERE id = ?").param(orderId).query(Long.class).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng"));
        if (!p.hasBranchAccess(branch)) throw new ForbiddenException("Bạn không có quyền với đơn của chi nhánh này");
        List<QueueRow> fs = jdbc.sql(QUEUE_SELECT
                + " WHERE o.id = ? AND f.id IS NOT NULL").param(orderId).query((rs, i) -> queueRow(rs)).list();
        List<ShipmentRow> ships = jdbc.sql(SHIP_SELECT + " WHERE o.id = ? ORDER BY s.id DESC").param(orderId).query((rs, i) -> shipRow(rs)).list();
        return new OrderShipping(fs, ships);
    }

    // ------------------------------------------------------------------ helpers

    private QueueRow rowByFulfillment(AuthPrincipal p, Long fulfillmentId) {
        QueueRow row = jdbc.sql(QUEUE_SELECT.replace(
                "SELECT * FROM fulfillments x WHERE x.order_id = o.id AND x.status <> 'CANCELLED' ORDER BY x.id DESC LIMIT 1",
                "SELECT * FROM fulfillments x WHERE x.order_id = o.id AND x.id = :fid") + " WHERE f.id = :fid")
            .param("fid", fulfillmentId).query((rs, i) -> queueRow(rs)).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu đóng gói"));
        Long branch = jdbc.sql("SELECT branch_id FROM orders WHERE id = ?").param(row.orderId()).query(Long.class).single();
        if (!p.hasBranchAccess(branch)) throw new ForbiddenException("Bạn không có quyền với đơn của chi nhánh này");
        return row;
    }

    private void setOrderFulfillment(AuthPrincipal p, Long orderId, String from, String to, String note) {
        if (to.equals(from)) return;
        jdbc.sql("UPDATE orders SET fulfillment_status = ?, updated_at = now() WHERE id = ?").params(to, orderId).update();
        jdbc.sql("INSERT INTO order_status_history (order_id, field, from_status, to_status, note, actor_type, actor_id) VALUES (?,?,?,?,?,?,?)")
            .params(orderId, "FULFILLMENT", from, to, note, p.actorType().name(), p.id()).update();
    }

    private void event(Long shipmentId, String status, String description) {
        jdbc.sql("INSERT INTO tracking_events (shipment_id, status, description, occurred_at) VALUES (?,?,?, now())")
            .params(shipmentId, status, description).update();
    }

    private static List<Long> branches(AuthPrincipal p) {
        return p.branchIds() == null || p.branchIds().isEmpty() ? List.of(-1L) : List.copyOf(p.branchIds());
    }

    private static String trim(String s, int max) {
        if (s == null || s.isBlank()) return null;
        String t = s.trim();
        return t.length() > max ? t.substring(0, max) : t;
    }

    // ------------------------------------------------------------------ all parcels + scan screens (Sapo "Xử lý đơn hàng")

    public record ParcelRow(Long fulfillmentId, String fulfillmentCode, Long orderId, String orderCode, String customerName,
                            String fulfillmentStatus, String orderStatus, Long shipmentId, String shipmentStatus, String shipmentLabel,
                            String carrierCode, String trackingNumber, String handoverCode, boolean printed, Instant createdAt, Instant packedAt) {}
    public record ParcelStats(long inTransit, long returning, long returned, long delivered, long cancelled) {}
    public record ParcelPage(ParcelStats stats, PageResponse<ParcelRow> page) {}

    /** Every parcel (fulfillment) with its packing, printing, handover and delivery state. */
    @Transactional(readOnly = true)
    public ParcelPage parcels(AuthPrincipal p, String q, String pack, String ship, String printed, String handover, String cancelled,
                              LocalDate from, LocalDate to, int page, int size) {
        int sz = Math.min(Math.max(size, 1), 100);
        LocalDate t = to == null ? LocalDate.now(VN) : to;
        LocalDate f = from == null ? t.minusDays(6) : from;
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        StringBuilder w = new StringBuilder(" WHERE (:all OR o.branch_id IN (:branches)) AND fu.created_at >= :start AND fu.created_at < :end");
        w.append(" AND (CAST(:q AS TEXT) IS NULL OR lower(o.order_code) LIKE :q OR lower(fu.fulfillment_code) LIKE :q OR lower(COALESCE(s.tracking_number, '')) LIKE :q)");
        switch (pack == null ? "" : pack.toUpperCase(Locale.ROOT)) {
            case "WAITING" -> w.append(" AND fu.status = 'PICKING'");
            case "PACKED" -> w.append(" AND fu.status IN ('PACKED', 'HANDED_OVER')");
            case "" -> { }
            default -> throw new BusinessRuleException("Bộ lọc đóng gói không hợp lệ");
        }
        switch (printed == null ? "" : printed.toUpperCase(Locale.ROOT)) {
            case "YES" -> w.append(" AND fu.printed_at IS NOT NULL");
            case "NO" -> w.append(" AND fu.printed_at IS NULL");
            case "" -> { }
            default -> throw new BusinessRuleException("Bộ lọc in không hợp lệ");
        }
        switch (handover == null ? "" : handover.toUpperCase(Locale.ROOT)) {
            case "YES" -> w.append(" AND s.handover_batch_id IS NOT NULL");
            case "NO" -> w.append(" AND s.handover_batch_id IS NULL");
            case "" -> { }
            default -> throw new BusinessRuleException("Bộ lọc bàn giao không hợp lệ");
        }
        switch (cancelled == null ? "" : cancelled.toUpperCase(Locale.ROOT)) {
            case "YES" -> w.append(" AND (o.order_status = 'CANCELLED' OR fu.status = 'CANCELLED')");
            case "NO" -> w.append(" AND o.order_status <> 'CANCELLED' AND fu.status <> 'CANCELLED'");
            case "" -> { }
            default -> throw new BusinessRuleException("Bộ lọc hủy không hợp lệ");
        }
        String shipStatus = ship == null || ship.isBlank() ? null : ship.trim().toUpperCase(Locale.ROOT);
        if (shipStatus != null) {
            if ("NONE".equals(shipStatus)) w.append(" AND s.id IS NULL");
            else if ("PENDING".equals(shipStatus)) w.append(" AND s.status IN ('PENDING', 'READY_TO_SHIP')");
            else if (SHIPMENT_LABELS.containsKey(shipStatus)) w.append(" AND s.status = :ship");
            else throw new BusinessRuleException("Trạng thái giao hàng không hợp lệ");
        }
        String fromSql = """
             FROM fulfillments fu JOIN orders o ON o.id = fu.order_id
             LEFT JOIN LATERAL (SELECT * FROM shipments y WHERE y.fulfillment_id = fu.id ORDER BY y.id DESC LIMIT 1) s ON TRUE
             LEFT JOIN handover_batches h ON h.id = s.handover_batch_id""";
        Timestamp start = Timestamp.from(f.atStartOfDay(VN).toInstant());
        Timestamp end = Timestamp.from(t.plusDays(1).atStartOfDay(VN).toInstant());
        var countQ = jdbc.sql("SELECT COUNT(*) " + fromSql + w).param("all", p.isSuperAdmin()).param("branches", branches(p))
            .param("start", start).param("end", end).param("q", like);
        var listQ = jdbc.sql("""
            SELECT fu.id, fu.fulfillment_code, o.id, o.order_code, o.customer_name, fu.status, o.order_status, s.id, s.status,
                   s.carrier_code, s.tracking_number, h.code, fu.printed_at IS NOT NULL, fu.created_at, fu.packed_at""" + " " + fromSql + w
                + " ORDER BY fu.created_at DESC, fu.id DESC LIMIT :lim OFFSET :off")
            .param("all", p.isSuperAdmin()).param("branches", branches(p)).param("start", start).param("end", end).param("q", like)
            .param("lim", sz).param("off", Math.max(page, 0) * sz);
        if (shipStatus != null && SHIPMENT_LABELS.containsKey(shipStatus) && !"PENDING".equals(shipStatus)) {
            countQ = countQ.param("ship", shipStatus);
            listQ = listQ.param("ship", shipStatus);
        }
        long total = countQ.query(Long.class).single();
        List<ParcelRow> rows = listQ.query((rs, i) -> {
            Timestamp packed = rs.getTimestamp(15);
            String st = rs.getString(9);
            return new ParcelRow(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getString(4), rs.getString(5), rs.getString(6),
                rs.getString(7), (Long) rs.getObject(8), st, st == null ? null : SHIPMENT_LABELS.getOrDefault(st, st), rs.getString(10),
                rs.getString(11), rs.getString(12), rs.getBoolean(13), rs.getTimestamp(14).toInstant(), packed == null ? null : packed.toInstant());
        }).list();
        ParcelStats stats = jdbc.sql("""
            SELECT COUNT(*) FILTER (WHERE s.status IN ('IN_TRANSIT', 'OUT_FOR_DELIVERY', 'FAILED_DELIVERY')),
                   COUNT(*) FILTER (WHERE s.status = 'RETURNING'), COUNT(*) FILTER (WHERE s.status = 'RETURNED'),
                   COUNT(*) FILTER (WHERE s.status = 'DELIVERED'), COUNT(*) FILTER (WHERE s.status = 'CANCELLED')
            FROM shipments s JOIN orders o ON o.id = s.order_id
            WHERE (:all OR o.branch_id IN (:branches)) AND s.updated_at >= :start AND s.updated_at < :end""")
            .param("all", p.isSuperAdmin()).param("branches", branches(p)).param("start", start).param("end", end)
            .query((rs, i) -> new ParcelStats(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5))).single();
        return new ParcelPage(stats, new PageResponse<>(rows, Math.max(page, 0), sz, total, (int) ((total + sz - 1) / sz)));
    }

    public record ScanResult(PackView parcel, ShipmentRow shipment) {}

    /** Find a parcel by parcel code (DG...), order code or tracking number: used by the scan screens. */
    @Transactional(readOnly = true)
    public ScanResult lookup(AuthPrincipal p, String code) {
        String c = code == null ? "" : code.trim();
        if (c.isEmpty()) throw new BusinessRuleException("Quét hoặc nhập mã");
        Long fid = jdbc.sql("""
            SELECT fu.id FROM fulfillments fu JOIN orders o ON o.id = fu.order_id
            LEFT JOIN shipments s ON s.fulfillment_id = fu.id
            WHERE upper(fu.fulfillment_code) = upper(:c) OR upper(o.order_code) = upper(:c) OR upper(COALESCE(s.tracking_number, '')) = upper(:c)
            ORDER BY (fu.status = 'CANCELLED'), fu.id DESC LIMIT 1""")
            .param("c", c).query(Long.class).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy kiện hàng với mã " + c));
        PackView pv = packView(p, fid);
        ShipmentRow sh = jdbc.sql(SHIP_SELECT + " WHERE s.fulfillment_id = :fid ORDER BY s.id DESC LIMIT 1")
            .param("fid", fid).query((rs, i) -> shipRow(rs)).optional().orElse(null);
        return new ScanResult(pv, sh);
    }

    public record ReturnScanRequest(String code, String mode, boolean autoRefund, String note) {}
    public record ReturnScanResult(String orderCode, String fulfillmentCode, String trackingNumber, String mode, long refundedVnd, String message) {}
    public record ReturnOverview(long returnedInRange, long stillReturning, List<ShipmentRow> waiting) {}

    private com.anhhuybed.modules.inventory.application.InventoryService inventory;
    private com.anhhuybed.modules.finance.application.CashbookService cashbook;

    @org.springframework.beans.factory.annotation.Autowired
    void setReturnDeps(com.anhhuybed.modules.inventory.application.InventoryService inventory,
                       @org.springframework.context.annotation.Lazy com.anhhuybed.modules.finance.application.CashbookService cashbook) {
        this.inventory = inventory;
        this.cashbook = cashbook;
    }

    /**
     * Sapo "Quét nhận hàng hoàn": a parcel the carrier brings back. RESTOCK puts the goods back on sale (order cancelled,
     * reservation released); NO_RESTOCK also writes the goods off (damaged). autoRefund pays back what the customer paid.
     */
    @Transactional
    public ReturnScanResult receiveReturn(AuthPrincipal p, ReturnScanRequest r, String ip) {
        String mode = r.mode() == null || r.mode().isBlank() ? "RESTOCK" : r.mode().trim().toUpperCase(Locale.ROOT);
        if (!Set.of("RESTOCK", "NO_RESTOCK").contains(mode)) throw new BusinessRuleException("Chọn nhập kho hoặc không nhập kho");
        ScanResult found = lookup(p, r.code());
        ShipmentRow s = found.shipment();
        if (s == null) throw new BusinessRuleException("Kiện " + found.parcel().row().fulfillmentCode() + " chưa giao cho đơn vị vận chuyển");
        if ("RETURNED".equals(s.status())) throw new ConflictException("Kiện " + found.parcel().row().fulfillmentCode() + " đã nhận hoàn trước đó");
        if ("DELIVERED".equals(s.status())) throw new BusinessRuleException("Đơn " + s.orderCode() + " đã giao thành công: khách trả hàng thì tạo phiếu ở mục Trả hàng");
        if (!Set.of("RETURNING", "IN_TRANSIT", "OUT_FOR_DELIVERY", "FAILED_DELIVERY").contains(s.status())) {
            throw new BusinessRuleException("Vận đơn đang ở trạng thái “" + s.statusLabel() + "”, không nhận hoàn được");
        }
        String note = r.note() == null || r.note().isBlank() ? "Nhận hàng hoàn tại kho" : r.note().trim();
        if (!"RETURNING".equals(s.status())) updateShipment(p, s.id(), new StatusRequest("RETURNING", null, "Hàng hoàn về kho"), ip);
        // Refund before the order is cancelled (payments can only be refunded while the order is open).
        long paid = jdbc.sql("SELECT COALESCE(SUM(amount_vnd), 0) FROM order_payments WHERE order_id = ?").param(s.orderId()).query(Long.class).single();
        long refunded = 0;
        if (r.autoRefund() && paid > 0 && cashbook != null) {
            cashbook.create(p, new com.anhhuybed.modules.finance.application.CashbookService.EntryRequest("OUT", "CASH", paid,
                "Hoàn tiền đơn hoàn", s.customerName(), "Hoàn tiền đơn " + s.orderCode() + " (hàng hoàn về kho)", null), ip);
            jdbc.sql("UPDATE orders SET payment_status = 'REFUNDED', updated_at = now() WHERE id = ?").param(s.orderId()).update();
            refunded = paid;
        }
        updateShipment(p, s.id(), new StatusRequest("RETURNED", null, note), ip);
        if ("NO_RESTOCK".equals(mode) && inventory != null) {
            Long wh = jdbc.sql("SELECT warehouse_id FROM fulfillments WHERE id = ?").param(found.parcel().row().fulfillmentId()).query(Long.class).single();
            for (PackLine l : found.parcel().lines()) {
                if (l.variantId() == null) continue;
                inventory.recordMovement(p, new com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand(wh, l.variantId(),
                    com.anhhuybed.modules.inventory.domain.MovementType.STOCKTAKE_ADJUST, -l.quantity(), "ORDER", s.orderCode(),
                    "Hàng hoàn không nhập kho (hỏng/mất) đơn " + s.orderCode()), ip);
            }
        }
        audit.record("STAFF", p.id(), null, "RETURN_PARCEL_RECEIVED", "ORDER", String.valueOf(s.orderId()), null,
            Map.of("mode", mode, "refundedVnd", refunded), ip);
        return new ReturnScanResult(s.orderCode(), found.parcel().row().fulfillmentCode(), s.trackingNumber(), mode, refunded,
            ("RESTOCK".equals(mode) ? "Đã nhập kho hàng hoàn" : "Đã nhận hoàn, không nhập kho") + (refunded > 0 ? ", đã ghi phiếu chi hoàn tiền" : ""));
    }

    @Transactional(readOnly = true)
    public ReturnOverview returnOverview(AuthPrincipal p, LocalDate from, LocalDate to, String carrier) {
        LocalDate t = to == null ? LocalDate.now(VN) : to;
        LocalDate f = from == null ? t.minusDays(6) : from;
        String cc = carrier == null || carrier.isBlank() ? null : carrier.trim().toUpperCase(Locale.ROOT);
        long returned = jdbc.sql("""
            SELECT COUNT(*) FROM shipments s JOIN orders o ON o.id = s.order_id
            WHERE s.status = 'RETURNED' AND s.updated_at >= :start AND s.updated_at < :end AND (:all OR o.branch_id IN (:branches))
              AND (CAST(:cc AS TEXT) IS NULL OR s.carrier_code = :cc)""")
            .param("start", Timestamp.from(f.atStartOfDay(VN).toInstant())).param("end", Timestamp.from(t.plusDays(1).atStartOfDay(VN).toInstant()))
            .param("all", p.isSuperAdmin()).param("branches", branches(p)).param("cc", cc).query(Long.class).single();
        List<ShipmentRow> waiting = jdbc.sql(SHIP_SELECT + """
             WHERE s.status = 'RETURNING' AND (:all OR o.branch_id IN (:branches)) AND (CAST(:cc AS TEXT) IS NULL OR s.carrier_code = :cc)
             ORDER BY s.updated_at LIMIT 200""")
            .param("all", p.isSuperAdmin()).param("branches", branches(p)).param("cc", cc).query((rs, i) -> shipRow(rs)).list();
        return new ReturnOverview(returned, waiting.size(), waiting);
    }
}
