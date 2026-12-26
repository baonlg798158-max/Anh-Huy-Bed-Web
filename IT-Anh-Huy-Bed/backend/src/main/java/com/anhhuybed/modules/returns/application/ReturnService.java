package com.anhhuybed.modules.returns.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.inventory.application.InventoryService;
import com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand;
import com.anhhuybed.modules.inventory.domain.MovementType;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style returns ("Trả hàng"): create from a shipped order, receive goods back (restock or discard per line),
 * refund the customer, close. All stock and money rules live here, never in the admin UI.
 */
@Service
public class ReturnService {

    public record ItemInput(Long orderLineId, Integer quantity, Boolean restock, String conditionNote) {}
    public record CreateRequest(Long orderId, String reason, String note, List<ItemInput> items) {}
    public record RefundRequest(Long amountVnd, String method, String note) {}
    public record ActionRequest(String note) {}

    public record Summary(Long id, String returnCode, Long orderId, String orderCode, String customerName, String customerPhone,
                          String status, String reason, long refundAmountVnd, long refundedVnd, int itemCount, Instant createdAt) {}
    public record Item(Long id, Long orderLineId, Long variantId, String sku, String name, int quantity, long unitRefundVnd,
                       boolean restock, String conditionNote) {}
    public record Detail(Summary summary, String note, String restockDecision, String createdByName, List<Item> items) {}
    /** What can still be returned from an order, per line. */
    public record ReturnableLine(Long orderLineId, Long variantId, String sku, String name, int ordered, int alreadyReturned,
                                 int returnable, long unitRefundVnd) {}

    private static final Set<String> OPEN = Set.of("REQUESTED", "APPROVED");
    private static final Set<String> REFUND_METHODS = Set.of("CASH", "BANK_TRANSFER", "CARD", "EWALLET", "OTHER");

    private record OrderHead(Long id, String code, Long branchId, String orderStatus, String paymentStatus, String stockState, long totalVnd) {}

    private final JdbcClient jdbc;
    private final InventoryService inventory;
    private final AuditLogService audit;

    public ReturnService(JdbcClient jdbc, InventoryService inventory, AuditLogService audit) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.audit = audit;
    }

    private OrderHead order(AuthPrincipal p, Long orderId) {
        OrderHead h = jdbc.sql("SELECT id, order_code, branch_id, order_status, payment_status, stock_state, total_vnd FROM orders WHERE id = ?")
            .param(orderId)
            .query((rs, i) -> new OrderHead(rs.getLong(1), rs.getString(2), (Long) rs.getObject(3), rs.getString(4), rs.getString(5),
                rs.getString(6), rs.getLong(7)))
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng"));
        if (!p.hasBranchAccess(h.branchId())) throw new ForbiddenException("Bạn không có quyền với đơn của chi nhánh này");
        return h;
    }

    @Transactional(readOnly = true)
    public List<ReturnableLine> returnable(AuthPrincipal p, Long orderId) {
        order(p, orderId);
        return jdbc.sql("""
            SELECT l.id, l.variant_id, l.sku_snapshot, l.name_snapshot, l.quantity, l.line_total_vnd,
                   COALESCE((SELECT SUM(ri.quantity) FROM return_items ri JOIN return_requests rr ON rr.id = ri.return_request_id
                             WHERE ri.order_line_id = l.id AND rr.status <> 'REJECTED'), 0)
            FROM order_lines l WHERE l.order_id = ? ORDER BY l.id""")
            .param(orderId)
            .query((rs, i) -> {
                int qty = rs.getInt(5);
                int done = rs.getInt(7);
                return new ReturnableLine(rs.getLong(1), (Long) rs.getObject(2), rs.getString(3), rs.getString(4), qty, done,
                    Math.max(0, qty - done), rs.getLong(6) / qty);
            }).list();
    }

    @Transactional
    public Detail create(AuthPrincipal p, CreateRequest r, String ip) {
        if (r == null || r.orderId() == null) throw new BusinessRuleException("Thiếu đơn hàng cần trả");
        OrderHead h = order(p, r.orderId());
        if (!"DEDUCTED".equals(h.stockState())) {
            throw new BusinessRuleException("Đơn chưa xuất kho nên không cần trả hàng. Nếu khách không lấy nữa, hãy hủy đơn.");
        }
        String reason = clip(r.reason(), 300);
        if (reason == null) throw new BusinessRuleException("Vui lòng nhập lý do trả hàng");
        if (r.items() == null || r.items().isEmpty()) throw new BusinessRuleException("Chọn ít nhất một sản phẩm để trả");

        Map<Long, ReturnableLine> lines = new HashMap<>();
        for (ReturnableLine l : returnable(p, r.orderId())) lines.put(l.orderLineId(), l);
        Set<Long> seen = new HashSet<>();
        long maxRefund = 0;
        List<ItemInput> items = new ArrayList<>();
        for (ItemInput it : r.items()) {
            if (it == null || it.quantity() == null || it.quantity() <= 0) continue;
            ReturnableLine l = lines.get(it.orderLineId());
            if (l == null) throw new BusinessRuleException("Sản phẩm không thuộc đơn này");
            if (!seen.add(l.orderLineId())) throw new BusinessRuleException("Sản phẩm bị chọn trùng: " + l.sku());
            if (it.quantity() > l.returnable()) {
                throw new BusinessRuleException("Chỉ còn trả được " + l.returnable() + " " + l.sku());
            }
            maxRefund += l.unitRefundVnd() * it.quantity();
            items.add(it);
        }
        if (items.isEmpty()) throw new BusinessRuleException("Chọn ít nhất một sản phẩm để trả");

        long seq = jdbc.sql("SELECT COUNT(*) FROM return_requests WHERE order_id = ?").param(h.id()).query(Long.class).single() + 1;
        String code = clip("TH-" + h.code() + (seq > 1 ? "-" + seq : ""), 40);
        Long id = jdbc.sql("""
            INSERT INTO return_requests (return_code, order_id, status, reason, refund_amount_vnd, note, created_by)
            VALUES (?, ?, 'REQUESTED', ?, ?, ?, ?) RETURNING id""")
            .params(code, h.id(), reason, maxRefund, clip(r.note(), 1000), p.id())
            .query(Long.class).single();
        for (ItemInput it : items) {
            jdbc.sql("INSERT INTO return_items (return_request_id, order_line_id, quantity, condition_note, restock) VALUES (?,?,?,?,?)")
                .params(id, it.orderLineId(), it.quantity(), clip(it.conditionNote(), 300), it.restock() == null || it.restock())
                .update();
        }
        history(h.id(), "FULFILLMENT", null, "REQUESTED", "Tạo phiếu trả " + code, p);
        audit.record("STAFF", p.id(), h.branchId(), "RETURN_CREATE", "RETURN", String.valueOf(id), null,
            Map.of("orderId", h.id(), "refundMaxVnd", maxRefund), ip);
        return detail(p, id);
    }

    /** Goods are back in the shop: lines marked restock go back into stock, the rest are written off. */
    @Transactional
    public Detail receive(AuthPrincipal p, Long id, String ip) {
        Detail d = detail(p, id);
        String status = d.summary().status();
        if (!OPEN.contains(status)) throw new BusinessRuleException("Phiếu đã nhận hàng hoặc đã đóng");
        OrderHead h = order(p, d.summary().orderId());
        Long warehouseId = jdbc.sql("SELECT id FROM warehouses WHERE branch_id = ? AND is_active = TRUE ORDER BY id LIMIT 1")
            .param(h.branchId()).query(Long.class).optional()
            .orElseThrow(() -> new BusinessRuleException("Chi nhánh chưa có kho"));
        int restocked = 0;
        for (Item it : d.items()) {
            if (!it.restock() || it.variantId() == null) continue;
            inventory.recordMovement(p, new RecordMovementCommand(warehouseId, it.variantId(), MovementType.RETURN_RESTOCK, it.quantity(),
                "RETURN", d.summary().returnCode(), "Nhập lại kho từ phiếu trả " + d.summary().returnCode()), ip);
            restocked++;
        }
        String decision = restocked == 0 ? "DISCARD" : restocked == d.items().size() ? "RESTOCK" : "PARTIAL";
        String next = restocked == 0 ? "DISCARDED" : "RESTOCKED";
        jdbc.sql("UPDATE return_requests SET status = ?, restock_decision = ?, updated_at = now() WHERE id = ?")
            .params(next, decision, id).update();
        boolean allBack = jdbc.sql("""
            SELECT NOT EXISTS (SELECT 1 FROM order_lines l WHERE l.order_id = ? AND l.quantity >
              COALESCE((SELECT SUM(ri.quantity) FROM return_items ri JOIN return_requests rr ON rr.id = ri.return_request_id
                        WHERE ri.order_line_id = l.id AND rr.status NOT IN ('REJECTED','REQUESTED','APPROVED')), 0))""")
            .param(h.id()).query(Boolean.class).single();
        if (allBack) {
            jdbc.sql("UPDATE orders SET fulfillment_status = 'RETURNED', updated_at = now() WHERE id = ?").param(h.id()).update();
        }
        history(h.id(), "FULFILLMENT", status, next, "Nhận hàng trả " + d.summary().returnCode(), p);
        audit.record("STAFF", p.id(), h.branchId(), "RETURN_RECEIVE", "RETURN", String.valueOf(id), Map.of("status", status),
            Map.of("status", next, "decision", decision), ip);
        return detail(p, id);
    }

    @Transactional
    public Detail refund(AuthPrincipal p, Long id, RefundRequest r, String ip) {
        Detail d = detail(p, id);
        String status = d.summary().status();
        if (!Set.of("RESTOCKED", "DISCARDED", "RECEIVED", "INSPECTED").contains(status)) {
            throw new BusinessRuleException("Cần nhận hàng trả trước khi hoàn tiền");
        }
        long amount = r == null || r.amountVnd() == null ? 0 : r.amountVnd();
        String method = r == null || r.method() == null ? "" : r.method().trim().toUpperCase();
        if (amount < 0) throw new BusinessRuleException("Số tiền hoàn không hợp lệ");
        if (amount > 0 && !REFUND_METHODS.contains(method)) throw new BusinessRuleException("Phương thức hoàn tiền không hợp lệ");
        if (amount > d.summary().refundAmountVnd()) {
            throw new BusinessRuleException("Số tiền hoàn vượt giá trị hàng trả (" + d.summary().refundAmountVnd() + "đ)");
        }
        OrderHead h = order(p, d.summary().orderId());
        long paid = paidFor(h);
        long refundedBefore = jdbc.sql("SELECT COALESCE(SUM(refunded_vnd), 0) FROM return_requests WHERE order_id = ?")
            .param(h.id()).query(Long.class).single();
        if (refundedBefore + amount > paid) {
            throw new BusinessRuleException("Số tiền hoàn vượt số khách đã trả (" + Math.max(0, paid - refundedBefore) + "đ còn hoàn được)");
        }
        jdbc.sql("""
            UPDATE return_requests SET status = 'REFUNDED', refunded_vnd = ?, refund_method = ?, refunded_at = now(),
                   note = COALESCE(note || E'\\n', '') || ?, updated_at = now() WHERE id = ?""")
            .params(amount, amount > 0 ? method : null, "Hoàn tiền: " + amount + "đ" + (r != null && r.note() != null && !r.note().isBlank() ? " - " + clip(r.note(), 300) : ""), id)
            .update();
        if (amount > 0) {
            String nextPay = refundedBefore + amount >= paid ? "REFUNDED" : "PARTIALLY_REFUNDED";
            if (!nextPay.equals(h.paymentStatus())) {
                jdbc.sql("UPDATE orders SET payment_status = ?, updated_at = now() WHERE id = ?").params(nextPay, h.id()).update();
                history(h.id(), "PAYMENT", h.paymentStatus(), nextPay, "Hoàn " + amount + "đ (" + method + ") phiếu " + d.summary().returnCode(), p);
            }
        }
        audit.record("STAFF", p.id(), h.branchId(), "RETURN_REFUND", "RETURN", String.valueOf(id), Map.of("status", status),
            Map.of("amountVnd", amount, "method", method), ip);
        return detail(p, id);
    }

    @Transactional
    public Detail reject(AuthPrincipal p, Long id, ActionRequest r, String ip) {
        Detail d = detail(p, id);
        if (!OPEN.contains(d.summary().status())) throw new BusinessRuleException("Chỉ từ chối được phiếu chưa nhận hàng");
        String note = r == null ? null : clip(r.note(), 300);
        if (note == null) throw new BusinessRuleException("Vui lòng nhập lý do từ chối");
        jdbc.sql("UPDATE return_requests SET status = 'REJECTED', note = COALESCE(note || E'\\n', '') || ?, updated_at = now() WHERE id = ?")
            .params("Từ chối: " + note, id).update();
        history(d.summary().orderId(), "FULFILLMENT", d.summary().status(), "REJECTED", "Từ chối phiếu " + d.summary().returnCode() + ": " + note, p);
        audit.record("STAFF", p.id(), null, "RETURN_REJECT", "RETURN", String.valueOf(id), null, Map.of("note", note), ip);
        return detail(p, id);
    }

    @Transactional
    public Detail close(AuthPrincipal p, Long id, String ip) {
        Detail d = detail(p, id);
        if (!Set.of("RESTOCKED", "DISCARDED", "REFUNDED").contains(d.summary().status())) {
            throw new BusinessRuleException("Chỉ đóng được phiếu đã nhận hàng");
        }
        jdbc.sql("UPDATE return_requests SET status = 'CLOSED', updated_at = now() WHERE id = ?").param(id).update();
        audit.record("STAFF", p.id(), null, "RETURN_CLOSE", "RETURN", String.valueOf(id), null, Map.of("status", "CLOSED"), ip);
        return detail(p, id);
    }

    @Transactional(readOnly = true)
    public PageResponse<Summary> list(AuthPrincipal p, String status, Long orderId, String q, int page, int size) {
        int sz = Math.min(Math.max(size, 1), 100);
        int pg = Math.max(page, 0);
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        Map<String, Object> params = new HashMap<>();
        if (!p.isSuperAdmin()) {
            Set<Long> branches = p.branchIds() == null ? Set.of() : p.branchIds();
            if (branches.isEmpty()) return new PageResponse<>(List.of(), pg, sz, 0, 0);
            where.append(" AND o.branch_id IN (:branches)");
            params.put("branches", branches);
        }
        if (status != null && !status.isBlank()) { where.append(" AND r.status = :status"); params.put("status", status.trim().toUpperCase()); }
        if (orderId != null) { where.append(" AND r.order_id = :orderId"); params.put("orderId", orderId); }
        if (q != null && !q.isBlank()) {
            where.append(" AND (r.return_code ILIKE :q OR o.order_code ILIKE :q OR o.customer_name ILIKE :q OR o.customer_phone ILIKE :q)");
            params.put("q", "%" + q.trim().replace("%", "") + "%");
        }
        long total = jdbc.sql("SELECT COUNT(*) FROM return_requests r JOIN orders o ON o.id = r.order_id" + where)
            .params(params).query(Long.class).single();
        params.put("limit", sz);
        params.put("offset", (long) pg * sz);
        List<Summary> rows = jdbc.sql(SUMMARY_SQL + where + " ORDER BY r.created_at DESC, r.id DESC LIMIT :limit OFFSET :offset")
            .params(params).query((rs, i) -> summary(rs)).list();
        int pages = (int) ((total + sz - 1) / sz);
        return new PageResponse<>(rows, pg, sz, total, pages);
    }

    @Transactional(readOnly = true)
    public Detail detail(AuthPrincipal p, Long id) {
        var head = jdbc.sql(SUMMARY_COLS + ", r.note, r.restock_decision, s.full_name, o.branch_id" + SUMMARY_FROM + " WHERE r.id = :id")
            .param("id", id)
            .query((rs, i) -> new Object[] { summary(rs), rs.getString("note"), rs.getString("restock_decision"),
                rs.getString("full_name"), rs.getObject("branch_id") })
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu trả hàng"));
        Long branchId = head[4] == null ? null : ((Number) head[4]).longValue();
        if (!p.hasBranchAccess(branchId)) throw new ForbiddenException("Bạn không có quyền với phiếu trả của chi nhánh này");
        List<Item> items = jdbc.sql("""
            SELECT ri.id, ri.order_line_id, l.variant_id, l.sku_snapshot, l.name_snapshot, ri.quantity, l.line_total_vnd / l.quantity,
                   ri.restock, ri.condition_note
            FROM return_items ri JOIN order_lines l ON l.id = ri.order_line_id WHERE ri.return_request_id = ? ORDER BY ri.id""")
            .param(id)
            .query((rs, i) -> new Item(rs.getLong(1), rs.getLong(2), (Long) rs.getObject(3), rs.getString(4), rs.getString(5),
                rs.getInt(6), rs.getLong(7), rs.getBoolean(8), rs.getString(9)))
            .list();
        return new Detail((Summary) head[0], (String) head[1], (String) head[2], (String) head[3], items);
    }

    // Column list shared by list() and detail(); detail() adds a few columns before FROM.
    private static final String SUMMARY_COLS = """
        SELECT r.id, r.return_code, r.order_id, o.order_code, o.customer_name, o.customer_phone, r.status, r.reason,
               r.refund_amount_vnd, r.refunded_vnd, (SELECT COALESCE(SUM(quantity), 0) FROM return_items WHERE return_request_id = r.id) AS item_count,
               r.created_at""";
    private static final String SUMMARY_FROM = " FROM return_requests r JOIN orders o ON o.id = r.order_id LEFT JOIN staff_users s ON s.id = r.created_by";
    private static final String SUMMARY_SQL = SUMMARY_COLS + SUMMARY_FROM;

    private static Summary summary(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Summary(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getString(4), rs.getString(5), rs.getString(6),
            rs.getString(7), rs.getString(8), rs.getLong(9), rs.getLong(10), rs.getInt(11), rs.getTimestamp(12).toInstant());
    }

    private long paidFor(OrderHead h) {
        long viaPayments = jdbc.sql("SELECT COALESCE(SUM(amount_vnd), 0) FROM order_payments WHERE order_id = ?").param(h.id()).query(Long.class).single();
        if (viaPayments == 0 && Set.of("PAID", "PARTIALLY_REFUNDED", "REFUNDED").contains(h.paymentStatus())) return h.totalVnd();
        return viaPayments;
    }

    private void history(Long orderId, String field, String from, String to, String note, AuthPrincipal p) {
        jdbc.sql("INSERT INTO order_status_history (order_id, field, from_status, to_status, note, actor_type, actor_id) VALUES (?,?,?,?,?,?,?)")
            .params(orderId, field, from, to, clip(note, 500), p.actorType().name(), p.id()).update();
    }

    private static String clip(String s, int max) {
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
