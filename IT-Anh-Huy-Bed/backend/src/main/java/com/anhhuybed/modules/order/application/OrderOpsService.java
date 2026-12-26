package com.anhhuybed.modules.order.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.order.application.OrderCommandService.CreateOrderRequest;
import com.anhhuybed.modules.order.application.OrderCommandService.LineRequest;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style day-to-day order handling that sits beside the order state machine:
 * partial payments ("Nhận tiền"), assigned staff, delivery appointment, tags, copy order.
 */
@Service
public class OrderOpsService {

    public static final Set<String> METHODS = Set.of("CASH", "BANK_TRANSFER", "CARD", "COD", "EWALLET", "OTHER");

    public record PaymentRow(Long id, long amountVnd, String method, String reference, String note, Instant receivedAt, String createdByName) {}
    public record Extras(Long assignedTo, String assignedName, LocalDate deliveryDate, String tags,
                         long totalVnd, long paidVnd, long remainingVnd, List<PaymentRow> payments, Delivery delivery, String preferredPayment) {}
    /** Delivery plan entered when the order was created (Sapo "Giao hàng" block). */
    public record Delivery(String shippingMethod, Long plannedCodVnd, Integer weightG, Integer lengthCm, Integer widthCm,
                           Integer heightCm, String deliveryRequirement, String shippingNote, java.time.Instant orderedAt, long manualDiscountVnd) {}
    public record ReceiveRequest(Long amountVnd, String method, String reference, String note) {}
    public record MetaRequest(Long assignedTo, LocalDate deliveryDate, String tags) {}

    private record OrderHead(Long id, Long branchId, String orderStatus, String paymentStatus, long totalVnd) {}

    private final JdbcClient jdbc;
    private final AuditLogService audit;
    private final OrderCommandService orders;

    public OrderOpsService(JdbcClient jdbc, AuditLogService audit, OrderCommandService orders) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.orders = orders;
    }

    private OrderHead head(AuthPrincipal p, Long orderId) {
        OrderHead h = jdbc.sql("SELECT id, branch_id, order_status, payment_status, total_vnd FROM orders WHERE id = ?")
            .param(orderId)
            .query((rs, i) -> new OrderHead(rs.getLong(1), (Long) rs.getObject(2), rs.getString(3), rs.getString(4), rs.getLong(5)))
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng"));
        if (!p.isSuperAdmin() && !p.hasBranchAccess(h.branchId())) throw new ForbiddenException("Bạn không có quyền với đơn của chi nhánh này");
        return h;
    }

    @Transactional(readOnly = true)
    public Extras extras(AuthPrincipal p, Long orderId) {
        OrderHead h = head(p, orderId);
        var meta = jdbc.sql("""
            SELECT o.assigned_to, s.full_name, o.delivery_date, o.tags, o.preferred_payment FROM orders o
            LEFT JOIN staff_users s ON s.id = o.assigned_to WHERE o.id = ?""")
            .param(orderId)
            .query((rs, i) -> new Object[] { rs.getObject(1), rs.getString(2), rs.getObject(3, LocalDate.class), rs.getString(4), rs.getString(5) })
            .single();
        List<PaymentRow> rows = jdbc.sql("""
            SELECT p.id, p.amount_vnd, p.method, p.reference, p.note, p.received_at, s.full_name
            FROM order_payments p LEFT JOIN staff_users s ON s.id = p.created_by
            WHERE p.order_id = ? ORDER BY p.received_at, p.id""")
            .param(orderId)
            .query((rs, i) -> new PaymentRow(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getTimestamp(6).toInstant(), rs.getString(7)))
            .list();
        long paid = settled(h, rows.stream().mapToLong(PaymentRow::amountVnd).sum());
        Delivery delivery = jdbc.sql("""
            SELECT shipping_method, planned_cod_vnd, package_weight_g, package_length_cm, package_width_cm, package_height_cm,
                   delivery_requirement, shipping_note, coalesce(ordered_at, created_at), manual_discount_vnd FROM orders WHERE id = ?""")
            .param(orderId)
            .query((rs, i) -> new Delivery(rs.getString(1), (Long) rs.getObject(2), (Integer) rs.getObject(3), (Integer) rs.getObject(4),
                (Integer) rs.getObject(5), (Integer) rs.getObject(6), rs.getString(7), rs.getString(8), rs.getTimestamp(9).toInstant(), rs.getLong(10)))
            .single();
        return new Extras(meta[0] == null ? null : ((Number) meta[0]).longValue(), (String) meta[1], (LocalDate) meta[2],
            (String) meta[3], h.totalVnd(), paid, Math.max(0, h.totalVnd() - paid), rows, delivery, (String) meta[4]);
    }

    /** Record money received for an order; payment status follows the running total. */
    @Transactional
    public Extras receive(AuthPrincipal p, Long orderId, ReceiveRequest r, String ip) {
        OrderHead h = head(p, orderId);
        if ("CANCELLED".equals(h.orderStatus())) throw new BusinessRuleException("Đơn đã hủy, không thể nhận tiền");
        long amount = r.amountVnd() == null ? 0 : r.amountVnd();
        String method = r.method() == null ? "" : r.method().trim().toUpperCase();
        if (amount <= 0) throw new BusinessRuleException("Số tiền phải lớn hơn 0");
        if (!METHODS.contains(method)) throw new BusinessRuleException("Phương thức thanh toán không hợp lệ");
        long paid = settled(h, jdbc.sql("SELECT COALESCE(SUM(amount_vnd), 0) FROM order_payments WHERE order_id = ?").param(orderId).query(Long.class).single());
        long remaining = h.totalVnd() - paid;
        if (amount > remaining) throw new BusinessRuleException("Số tiền vượt quá số còn phải thu (" + remaining + "đ)");
        jdbc.sql("INSERT INTO order_payments (order_id, amount_vnd, method, reference, note, created_by) VALUES (?,?,?,?,?,?)")
            .params(orderId, amount, method, trim(r.reference(), 120), trim(r.note(), 500), p.id()).update();
        String next = paid + amount >= h.totalVnd() ? "PAID" : "PARTIALLY_PAID";
        if (!next.equals(h.paymentStatus())) {
            jdbc.sql("UPDATE orders SET payment_status = ?, updated_at = now() WHERE id = ?").params(next, orderId).update();
        }
        jdbc.sql("INSERT INTO order_status_history (order_id, field, from_status, to_status, note, actor_type, actor_id) VALUES (?,?,?,?,?,?,?)")
            .params(orderId, "PAYMENT", h.paymentStatus(), next, "Nhận " + amount + "đ (" + method + ")", p.actorType().name(), p.id()).update();
        audit.record("STAFF", p.id(), h.branchId(), "ORDER_PAYMENT_RECEIVED", "ORDER", String.valueOf(orderId), null,
            Map.of("amountVnd", amount, "method", method), ip);
        return extras(p, orderId);
    }

    @Transactional
    public Extras updateMeta(AuthPrincipal p, Long orderId, MetaRequest r, String ip) {
        OrderHead h = head(p, orderId);
        if (r.assignedTo() != null) {
            boolean ok = jdbc.sql("SELECT EXISTS (SELECT 1 FROM staff_users WHERE id = ? AND status = 'ACTIVE')").param(r.assignedTo()).query(Boolean.class).single();
            if (!ok) throw new BusinessRuleException("Nhân viên phụ trách không hợp lệ");
        }
        String tags = normalizeTags(r.tags());
        jdbc.sql("UPDATE orders SET assigned_to = ?, delivery_date = ?, tags = ?, updated_at = now() WHERE id = ?")
            .params(r.assignedTo(), r.deliveryDate(), tags, orderId).update();
        audit.record("STAFF", p.id(), h.branchId(), "ORDER_META_UPDATE", "ORDER", String.valueOf(orderId), null,
            Map.of("assignedTo", String.valueOf(r.assignedTo()), "deliveryDate", String.valueOf(r.deliveryDate()), "tags", String.valueOf(tags)), ip);
        return extras(p, orderId);
    }

    /** Copy = a new order with the same customer and lines, priced at today's prices, left unconfirmed. */
    @Transactional
    public OrderDetailDto copy(AuthPrincipal p, Long orderId, String ip) {
        head(p, orderId);
        var src = jdbc.sql("""
            SELECT channel, customer_id, customer_group_id, customer_name, customer_phone, customer_email, shipping_address,
                   carrier_code, note FROM orders WHERE id = ?""")
            .param(orderId)
            .query((rs, i) -> new String[] { rs.getString(1), str(rs.getObject(2)), str(rs.getObject(3)), rs.getString(4), rs.getString(5),
                rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9) })
            .single();
        List<LineRequest> lines = jdbc.sql("SELECT variant_id, quantity FROM order_lines WHERE order_id = ? ORDER BY id")
            .param(orderId).query((rs, i) -> new LineRequest(rs.getLong(1), rs.getInt(2))).list();
        CreateOrderRequest req = new CreateOrderRequest(src[0], lng(src[1]), lng(src[2]), src[3], src[4], src[5],
            src[6] == null || src[6].isBlank() ? "Nhận tại showroom" : src[6], null, lines, null, null, src[7], src[8],
            false, null, null, null, null, null, null);
        return orders.create(p, req, "copy-" + orderId + "-" + UUID.randomUUID(), ip);
    }

    /** Orders marked paid by status (gateway, or before "Nhận tiền" existed) count as fully paid. */
    private static long settled(OrderHead h, long recorded) {
        if (recorded == 0 && Set.of("PAID", "PARTIALLY_REFUNDED", "REFUNDED").contains(h.paymentStatus())) return h.totalVnd();
        return recorded;
    }

    static String normalizeTags(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String joined = java.util.Arrays.stream(raw.split(","))
            .map(String::trim).filter(t -> !t.isEmpty()).map(t -> t.length() > 40 ? t.substring(0, 40) : t)
            .distinct().limit(10).reduce((a, b) -> a + "," + b).orElse(null);
        return joined;
    }

    private static String trim(String s, int max) {
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }

    private static String str(Object o) { return o == null ? null : o.toString(); }
    private static Long lng(String s) { return s == null ? null : Long.valueOf(s); }
}
