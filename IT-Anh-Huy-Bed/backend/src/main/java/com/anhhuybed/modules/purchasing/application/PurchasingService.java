package com.anhhuybed.modules.purchasing.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.inventory.application.InventoryService;
import com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand;
import com.anhhuybed.modules.inventory.domain.MovementType;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style purchasing: suppliers, purchase orders ("phiếu nhập hàng") and supplier payments.
 * Receiving a purchase order books PURCHASE_IN stock (with lot/expiry) and updates the variant's
 * weighted-average cost. Supplier debt = received totals - payments.
 */
@Service
public class PurchasingService {

    public static final Set<String> PAY_METHODS = Set.of("CASH", "BANK_TRANSFER", "CARD", "EWALLET", "OTHER");
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    public record SupplierRequest(String code, String name, String phone, String email, String address, String taxCode, String note, Boolean active) {}
    public record Supplier(Long id, String code, String name, String phone, String email, String address, String taxCode, String note,
                           boolean active, long totalPurchasedVnd, long paidVnd, long debtVnd, int orderCount) {}

    public record LineInput(Long variantId, Integer quantity, Long unitCostVnd, String lotCode, LocalDate expiresOn) {}
    public record PurchaseRequest(Long supplierId, Long warehouseId, List<LineInput> lines, Long discountVnd, String note, LocalDate expectedOn) {}
    public record PaymentRequest(Long amountVnd, String method, String reference, String note) {}

    public record Line(Long id, Long variantId, String sku, String productName, String variantLabel, int quantity, long unitCostVnd,
                       long lineTotalVnd, String lotCode, LocalDate expiresOn) {}
    public record Payment(Long id, long amountVnd, String method, String reference, String note, Instant paidAt, String createdByName) {}
    public record PurchaseSummary(Long id, String code, Long supplierId, String supplierName, Long warehouseId, String warehouseName,
                                  String status, long totalVnd, long paidVnd, String paymentStatus, int itemCount,
                                  LocalDate expectedOn, Instant receivedAt, Instant createdAt) {}
    public record ReturnRef(Long id, String code, long totalVnd, long refundedVnd, Instant createdAt) {}
    /** returnedNetVnd = giá trị đã trả NCC trừ tiền NCC đã hoàn: phần này giảm số còn phải trả của phiếu. */
    public record PurchaseDetail(PurchaseSummary summary, long subtotalVnd, long discountVnd, String note, String createdByName,
                                 List<Line> lines, List<Payment> payments, List<ReturnRef> returns, long returnedNetVnd) {}

    private final JdbcClient jdbc;
    private final InventoryService inventory;
    private final AuditLogService audit;

    public PurchasingService(JdbcClient jdbc, InventoryService inventory, AuditLogService audit) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.audit = audit;
    }

    // ---------------- suppliers ----------------

    @Transactional(readOnly = true)
    public List<Supplier> suppliers(String q, boolean activeOnly) {
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase() + "%";
        return jdbc.sql(SUPPLIER_SQL + " " + """
             WHERE (CAST(:like AS TEXT) IS NULL OR lower(s.name) LIKE :like OR lower(s.code) LIKE :like OR s.phone LIKE :like)
               AND (:activeOnly = FALSE OR s.active)
             ORDER BY s.active DESC, s.name LIMIT 500""")
            .param("like", like).param("activeOnly", activeOnly)
            .query((rs, i) -> supplier(rs)).list();
    }

    @Transactional(readOnly = true)
    public Supplier supplier(Long id) {
        return jdbc.sql(SUPPLIER_SQL + " WHERE s.id = :id").param("id", id).query((rs, i) -> supplier(rs)).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhà cung cấp"));
    }

    @Transactional
    public Supplier saveSupplier(AuthPrincipal p, Long id, SupplierRequest r, String ip) {
        String name = clip(r.name(), 200);
        if (name == null) throw new BusinessRuleException("Nhập tên nhà cung cấp");
        String code = clip(r.code(), 32);
        if (code == null) {
            if (id != null) code = jdbc.sql("SELECT code FROM suppliers WHERE id = ?").param(id).query(String.class).optional().orElse(null);
            if (code == null) {
                long n = jdbc.sql("SELECT COALESCE(MAX(id), 0) + 1 FROM suppliers").query(Long.class).single();
                code = String.format("NCC%04d", n);
            }
        }
        code = code.toUpperCase();
        if (!code.matches("[A-Z0-9_-]{2,32}")) throw new BusinessRuleException("Mã NCC chỉ gồm chữ, số, - và _");
        boolean taken = jdbc.sql("SELECT EXISTS (SELECT 1 FROM suppliers WHERE code = ? AND (CAST(? AS BIGINT) IS NULL OR id <> ?))")
            .params(code, id, id).query(Boolean.class).single();
        if (taken) throw new ConflictException("Mã NCC " + code + " đã tồn tại");
        String phone = clip(r.phone(), 20);
        if (phone != null && !phone.replaceAll("[\\s.-]", "").matches("^\\+?\\d{8,15}$")) throw new BusinessRuleException("Số điện thoại không hợp lệ");
        Object[] vals = { code, name, phone, clip(r.email(), 160), clip(r.address(), 500), clip(r.taxCode(), 20), clip(r.note(), 1000),
            r.active() == null || r.active() };
        Long sid;
        if (id == null) {
            sid = jdbc.sql("INSERT INTO suppliers (code, name, phone, email, address, tax_code, note, active) VALUES (?,?,?,?,?,?,?,?) RETURNING id")
                .params(vals).query(Long.class).single();
        } else {
            int n = jdbc.sql("UPDATE suppliers SET code=?, name=?, phone=?, email=?, address=?, tax_code=?, note=?, active=?, updated_at=now() WHERE id=?")
                .params(vals[0], vals[1], vals[2], vals[3], vals[4], vals[5], vals[6], vals[7], id).update();
            if (n == 0) throw new ResourceNotFoundException("Không tìm thấy nhà cung cấp");
            sid = id;
        }
        audit.record("STAFF", p.id(), null, id == null ? "SUPPLIER_CREATE" : "SUPPLIER_UPDATE", "SUPPLIER", String.valueOf(sid), null,
            Map.of("code", code, "name", name), ip);
        return supplier(sid);
    }

    // ---------------- purchase orders ----------------

    @Transactional(readOnly = true)
    public PageResponse<PurchaseSummary> list(AuthPrincipal p, String status, Long supplierId, String q, int page, int size) {
        int sz = Math.min(Math.max(size, 1), 100);
        int pg = Math.max(page, 0);
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        Map<String, Object> params = new HashMap<>();
        if (!p.isSuperAdmin()) {
            Set<Long> b = p.branchIds() == null ? Set.of() : p.branchIds();
            if (b.isEmpty()) return new PageResponse<>(List.of(), pg, sz, 0, 0);
            where.append(" AND w.branch_id IN (:branches)");
            params.put("branches", b);
        }
        if (status != null && !status.isBlank()) { where.append(" AND po.status = :status"); params.put("status", status.trim().toUpperCase()); }
        if (supplierId != null) { where.append(" AND po.supplier_id = :sid"); params.put("sid", supplierId); }
        if (q != null && !q.isBlank()) {
            where.append(" AND (po.code ILIKE :q OR s.name ILIKE :q)");
            params.put("q", "%" + q.trim().replace("%", "") + "%");
        }
        long total = jdbc.sql("SELECT COUNT(*)" + PO_FROM + where).params(params).query(Long.class).single();
        params.put("limit", sz);
        params.put("offset", (long) pg * sz);
        List<PurchaseSummary> rows = jdbc.sql(PO_COLS + PO_FROM + where + " ORDER BY po.created_at DESC, po.id DESC LIMIT :limit OFFSET :offset")
            .params(params).query((rs, i) -> summary(rs)).list();
        return new PageResponse<>(rows, pg, sz, total, (int) ((total + sz - 1) / sz));
    }

    @Transactional(readOnly = true)
    public PurchaseDetail detail(AuthPrincipal p, Long id) {
        var head = jdbc.sql(PO_COLS + ", po.subtotal_vnd, po.discount_vnd, po.note, cb.full_name, w.branch_id" + PO_FROM
                + " LEFT JOIN staff_users cb ON cb.id = po.created_by WHERE po.id = :id")
            .param("id", id)
            .query((rs, i) -> new Object[] { summary(rs), rs.getLong("subtotal_vnd"), rs.getLong("discount_vnd"), rs.getString("note"),
                rs.getString("full_name"), rs.getLong("branch_id") })
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu nhập"));
        if (!p.hasBranchAccess((Long) head[5])) throw new ForbiddenException("Bạn không có quyền với kho này");
        List<Line> lines = jdbc.sql("""
            SELECT l.id, l.variant_id, v.sku, pr.name, concat_ws(' · ', v.size_label, v.color_label, v.thickness_label, v.material_label), l.quantity, l.unit_cost_vnd, l.line_total_vnd, l.lot_code, l.expires_on
            FROM purchase_order_lines l JOIN product_variants v ON v.id = l.variant_id JOIN products pr ON pr.id = v.product_id
            WHERE l.purchase_order_id = ? ORDER BY l.id""")
            .param(id)
            .query((rs, i) -> new Line(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getInt(6),
                rs.getLong(7), rs.getLong(8), rs.getString(9), rs.getObject(10, LocalDate.class)))
            .list();
        List<Payment> pays = jdbc.sql("""
            SELECT sp.id, sp.amount_vnd, sp.method, sp.reference, sp.note, sp.paid_at, s.full_name
            FROM supplier_payments sp LEFT JOIN staff_users s ON s.id = sp.created_by WHERE sp.purchase_order_id = ? ORDER BY sp.paid_at, sp.id""")
            .param(id)
            .query((rs, i) -> new Payment(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getTimestamp(6).toInstant(), rs.getString(7)))
            .list();
        List<ReturnRef> returns = jdbc.sql("""
            SELECT sr.id, sr.code, sr.total_vnd, COALESCE((SELECT SUM(amount_vnd) FROM supplier_refunds WHERE supplier_return_id = sr.id), 0), sr.created_at
            FROM supplier_returns sr WHERE sr.purchase_order_id = ? ORDER BY sr.id""").param(id)
            .query((rs, i) -> new ReturnRef(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getTimestamp(5).toInstant())).list();
        long returnedNet = returns.stream().mapToLong(r -> r.totalVnd() - r.refundedVnd()).sum();
        return new PurchaseDetail((PurchaseSummary) head[0], (Long) head[1], (Long) head[2], (String) head[3], (String) head[4], lines, pays,
            returns, returnedNet);
    }

    @Transactional
    public PurchaseDetail create(AuthPrincipal p, PurchaseRequest r, String ip) {
        long[] totals = validate(p, r);
        String code = nextCode("PN", "purchase_orders");
        Long id = jdbc.sql("""
            INSERT INTO purchase_orders (code, supplier_id, warehouse_id, subtotal_vnd, discount_vnd, total_vnd, note, expected_on, created_by)
            VALUES (?,?,?,?,?,?,?,?,?) RETURNING id""")
            .params(code, r.supplierId(), r.warehouseId(), totals[0], totals[1], totals[0] - totals[1], clip(r.note(), 1000), r.expectedOn(), p.id())
            .query(Long.class).single();
        insertLines(id, r.lines());
        audit.record("STAFF", p.id(), null, "PURCHASE_CREATE", "PURCHASE_ORDER", String.valueOf(id), null,
            Map.of("code", code, "totalVnd", totals[0] - totals[1]), ip);
        return detail(p, id);
    }

    @Transactional
    public PurchaseDetail update(AuthPrincipal p, Long id, PurchaseRequest r, String ip) {
        PurchaseDetail d = detail(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Chỉ sửa được phiếu chưa nhập kho");
        long[] totals = validate(p, r);
        if (d.summary().paidVnd() > totals[0] - totals[1]) throw new BusinessRuleException("Tổng phiếu nhỏ hơn số đã trả NCC");
        jdbc.sql("""
            UPDATE purchase_orders SET supplier_id=?, warehouse_id=?, subtotal_vnd=?, discount_vnd=?, total_vnd=?, note=?, expected_on=?, updated_at=now()
            WHERE id=?""")
            .params(r.supplierId(), r.warehouseId(), totals[0], totals[1], totals[0] - totals[1], clip(r.note(), 1000), r.expectedOn(), id)
            .update();
        jdbc.sql("DELETE FROM purchase_order_lines WHERE purchase_order_id = ?").param(id).update();
        insertLines(id, r.lines());
        audit.record("STAFF", p.id(), null, "PURCHASE_UPDATE", "PURCHASE_ORDER", String.valueOf(id), null, Map.of("totalVnd", totals[0] - totals[1]), ip);
        return detail(p, id);
    }

    /** Goods arrived: stock in every line (with lot/expiry) and roll the weighted-average cost. */
    @Transactional
    public PurchaseDetail receive(AuthPrincipal p, Long id, String ip) {
        PurchaseDetail d = detail(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Phiếu đã nhập kho hoặc đã hủy");
        Long wh = d.summary().warehouseId();
        long sub = Math.max(1, d.subtotalVnd());
        for (Line l : d.lines()) {
            // Spread the PO discount over lines by value so cost reflects what was actually paid.
            long lineNet = l.lineTotalVnd() - Math.round((double) d.discountVnd() * l.lineTotalVnd() / sub);
            long unitNet = Math.max(0, Math.round((double) lineNet / l.quantity()));
            int before = jdbc.sql("SELECT COALESCE(SUM(on_hand), 0) FROM inventory_balances WHERE variant_id = ?").param(l.variantId()).query(Integer.class).single();
            long oldCost = jdbc.sql("SELECT cost_vnd FROM product_variants WHERE id = ?").param(l.variantId()).query(Long.class).single();
            long newCost = before <= 0 ? unitNet : Math.round(((double) before * oldCost + (double) l.quantity() * unitNet) / (before + l.quantity()));
            jdbc.sql("UPDATE product_variants SET cost_vnd = ?, updated_at = now() WHERE id = ?").params(newCost, l.variantId()).update();
            inventory.recordMovement(p, new RecordMovementCommand(wh, l.variantId(), MovementType.PURCHASE_IN, l.quantity(), "PURCHASE_ORDER",
                d.summary().code(), "Nhập hàng " + d.summary().code() + " từ " + d.summary().supplierName(), l.lotCode(), l.expiresOn()), ip);
        }
        jdbc.sql("UPDATE purchase_orders SET status = 'RECEIVED', received_at = now(), updated_at = now() WHERE id = ?").param(id).update();
        audit.record("STAFF", p.id(), null, "PURCHASE_RECEIVE", "PURCHASE_ORDER", String.valueOf(id), Map.of("status", "DRAFT"),
            Map.of("status", "RECEIVED"), ip);
        return detail(p, id);
    }

    @Transactional
    public PurchaseDetail cancel(AuthPrincipal p, Long id, String ip) {
        PurchaseDetail d = detail(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Phiếu đã nhập kho thì không hủy được. Hãy xuất trả bằng điều chỉnh kho.");
        if (d.summary().paidVnd() > 0) throw new BusinessRuleException("Phiếu đã trả tiền NCC, không hủy được");
        jdbc.sql("UPDATE purchase_orders SET status = 'CANCELLED', updated_at = now() WHERE id = ?").param(id).update();
        audit.record("STAFF", p.id(), null, "PURCHASE_CANCEL", "PURCHASE_ORDER", String.valueOf(id), null, Map.of("status", "CANCELLED"), ip);
        return detail(p, id);
    }

    @Transactional
    public PurchaseDetail pay(AuthPrincipal p, Long id, PaymentRequest r, String ip) {
        PurchaseDetail d = detail(p, id);
        if ("CANCELLED".equals(d.summary().status())) throw new BusinessRuleException("Phiếu đã hủy");
        long amount = r == null || r.amountVnd() == null ? 0 : r.amountVnd();
        String method = r == null || r.method() == null ? "" : r.method().trim().toUpperCase();
        if (amount <= 0) throw new BusinessRuleException("Số tiền phải lớn hơn 0");
        if (!PAY_METHODS.contains(method)) throw new BusinessRuleException("Hình thức thanh toán không hợp lệ");
        long remaining = d.summary().totalVnd() - d.summary().paidVnd() - d.returnedNetVnd();
        if (amount > remaining) throw new BusinessRuleException("Số tiền vượt số còn phải trả NCC (" + remaining + "đ)");
        jdbc.sql("INSERT INTO supplier_payments (purchase_order_id, amount_vnd, method, reference, note, created_by) VALUES (?,?,?,?,?,?)")
            .params(id, amount, method, clip(r.reference(), 120), clip(r.note(), 500), p.id()).update();
        audit.record("STAFF", p.id(), null, "SUPPLIER_PAYMENT", "PURCHASE_ORDER", String.valueOf(id), null,
            Map.of("amountVnd", amount, "method", method), ip);
        return detail(p, id);
    }

    // ---------------- helpers ----------------

    private long[] validate(AuthPrincipal p, PurchaseRequest r) {
        if (r == null || r.supplierId() == null) throw new BusinessRuleException("Chọn nhà cung cấp");
        boolean supOk = jdbc.sql("SELECT EXISTS (SELECT 1 FROM suppliers WHERE id = ? AND active)").param(r.supplierId()).query(Boolean.class).single();
        if (!supOk) throw new BusinessRuleException("Nhà cung cấp không tồn tại hoặc đã ngừng giao dịch");
        if (r.warehouseId() == null) throw new BusinessRuleException("Chọn kho nhập");
        Long branch = jdbc.sql("SELECT branch_id FROM warehouses WHERE id = ? AND is_active").param(r.warehouseId()).query(Long.class).optional()
            .orElseThrow(() -> new BusinessRuleException("Kho không hợp lệ"));
        if (!p.hasBranchAccess(branch)) throw new ForbiddenException("Bạn không có quyền nhập hàng vào kho này");
        if (r.lines() == null || r.lines().isEmpty()) throw new BusinessRuleException("Thêm ít nhất một sản phẩm");
        if (r.lines().size() > 300) throw new BusinessRuleException("Tối đa 300 dòng mỗi phiếu");
        long subtotal = 0;
        Set<String> seen = new HashSet<>();
        for (LineInput l : r.lines()) {
            if (l == null || l.variantId() == null) throw new BusinessRuleException("Dòng sản phẩm không hợp lệ");
            int qty = l.quantity() == null ? 0 : l.quantity();
            long cost = l.unitCostVnd() == null ? -1 : l.unitCostVnd();
            if (qty <= 0 || qty > 100000) throw new BusinessRuleException("Số lượng nhập phải từ 1 đến 100.000");
            if (cost < 0 || cost > 10_000_000_000L) throw new BusinessRuleException("Giá nhập không hợp lệ");
            String lot = clip(l.lotCode(), 64);
            if (!seen.add(l.variantId() + "|" + (lot == null ? "" : lot.toUpperCase()))) throw new BusinessRuleException("Sản phẩm bị nhập trùng dòng (cùng lô)");
            boolean exists = jdbc.sql("SELECT EXISTS (SELECT 1 FROM product_variants WHERE id = ?)").param(l.variantId()).query(Boolean.class).single();
            if (!exists) throw new BusinessRuleException("Sản phẩm id=" + l.variantId() + " không tồn tại");
            subtotal += cost * qty;
        }
        long discount = r.discountVnd() == null ? 0 : r.discountVnd();
        if (discount < 0 || discount > subtotal) throw new BusinessRuleException("Chiết khấu không hợp lệ");
        return new long[] { subtotal, discount };
    }

    private void insertLines(Long poId, List<LineInput> lines) {
        for (LineInput l : lines) {
            jdbc.sql("""
                INSERT INTO purchase_order_lines (purchase_order_id, variant_id, quantity, unit_cost_vnd, line_total_vnd, lot_code, expires_on)
                VALUES (?,?,?,?,?,?,?)""")
                .params(poId, l.variantId(), l.quantity(), l.unitCostVnd(), l.unitCostVnd() * l.quantity(), clip(l.lotCode(), 64), l.expiresOn())
                .update();
        }
    }

    /** PN-YYMMDD-001 style codes, sequential per day. */
    String nextCode(String prefix, String table) {
        String day = LocalDate.now(VN).format(DateTimeFormatter.ofPattern("yyMMdd"));
        String base = prefix + day + "-";
        long n = jdbc.sql("SELECT COUNT(*) FROM " + table + " WHERE code LIKE ?").param(base + "%").query(Long.class).single();
        String code;
        do {
            n++;
            code = base + String.format("%03d", n);
        } while (jdbc.sql("SELECT EXISTS (SELECT 1 FROM " + table + " WHERE code = ?)").param(code).query(Boolean.class).single());
        return code;
    }

    private static final String SUPPLIER_SQL = """
        SELECT s.id, s.code, s.name, s.phone, s.email, s.address, s.tax_code, s.note, s.active,
               COALESCE((SELECT SUM(total_vnd) FROM purchase_orders WHERE supplier_id = s.id AND status = 'RECEIVED'), 0)
                 - COALESCE((SELECT SUM(total_vnd) FROM supplier_returns WHERE supplier_id = s.id), 0) AS purchased,
               COALESCE((SELECT SUM(sp.amount_vnd) FROM supplier_payments sp JOIN purchase_orders po ON po.id = sp.purchase_order_id
                         WHERE po.supplier_id = s.id AND po.status <> 'CANCELLED'), 0)
                 - COALESCE((SELECT SUM(rf.amount_vnd) FROM supplier_refunds rf JOIN supplier_returns sr ON sr.id = rf.supplier_return_id
                         WHERE sr.supplier_id = s.id), 0) AS paid,
               (SELECT COUNT(*) FROM purchase_orders WHERE supplier_id = s.id AND status <> 'CANCELLED') AS cnt
        FROM suppliers s""";

    private static Supplier supplier(java.sql.ResultSet rs) throws java.sql.SQLException {
        long purchased = rs.getLong("purchased");
        long paid = rs.getLong("paid");
        return new Supplier(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
            rs.getString(7), rs.getString(8), rs.getBoolean(9), purchased, paid, purchased - paid, rs.getInt("cnt"));
    }

    private static final String PO_COLS = """
        SELECT po.id, po.code, po.supplier_id, s.name AS supplier_name, po.warehouse_id, w.name AS warehouse_name, po.status, po.total_vnd,
               COALESCE((SELECT SUM(amount_vnd) FROM supplier_payments WHERE purchase_order_id = po.id), 0) AS paid,
               (SELECT COALESCE(SUM(quantity), 0) FROM purchase_order_lines WHERE purchase_order_id = po.id) AS items,
               po.expected_on, po.received_at, po.created_at""";
    private static final String PO_FROM = " FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id JOIN warehouses w ON w.id = po.warehouse_id";

    private static PurchaseSummary summary(java.sql.ResultSet rs) throws java.sql.SQLException {
        long total = rs.getLong("total_vnd");
        long paid = rs.getLong("paid");
        String pay = paid <= 0 ? "UNPAID" : paid >= total ? "PAID" : "PARTIALLY_PAID";
        return new PurchaseSummary(rs.getLong("id"), rs.getString("code"), rs.getLong("supplier_id"), rs.getString("supplier_name"),
            rs.getLong("warehouse_id"), rs.getString("warehouse_name"), rs.getString("status"), total, paid, pay, rs.getInt("items"),
            rs.getObject("expected_on", LocalDate.class),
            rs.getTimestamp("received_at") == null ? null : rs.getTimestamp("received_at").toInstant(),
            rs.getTimestamp("created_at").toInstant());
    }

    static String clip(String s, int max) {
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
