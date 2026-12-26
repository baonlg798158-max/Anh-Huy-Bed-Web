package com.anhhuybed.modules.crm.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style customer insights: automatic groups (by spend / completed orders), customer debt
 * (completed orders not fully paid), and the extra profile fields (tags, invoice details).
 */
@Service
public class CustomerInsightsService {

    public record AutoGroup(Long id, String code, String name, String groupType, Long minSpentVnd, Integer minOrders, long memberCount) {}
    public record RuleRequest(Long minSpentVnd, Integer minOrders) {}
    public record Profile(Long customerId, String tags, String invoiceCompany, String invoiceTaxCode, String invoiceAddress,
                          long orderCount, long totalSpentVnd, long avgOrderVnd, long debtVnd, Instant firstOrderAt, Instant lastOrderAt,
                          List<DebtOrder> debtOrders) {}
    public record DebtOrder(Long orderId, String orderCode, long totalVnd, long paidVnd, long remainingVnd, Instant createdAt) {}
    public record ProfileRequest(String tags, String invoiceCompany, String invoiceTaxCode, String invoiceAddress) {}

    /** Spend = completed orders minus refunds; used for auto groups. */
    static final String SPEND_SQL = """
        SELECT c.id,
               COALESCE((SELECT SUM(o.total_vnd) FROM orders o WHERE o.customer_id = c.id AND o.order_status = 'COMPLETED'), 0)
             - COALESCE((SELECT SUM(r.refunded_vnd) FROM return_requests r JOIN orders o ON o.id = r.order_id WHERE o.customer_id = c.id), 0) AS spent,
               (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.order_status = 'COMPLETED') AS orders
        FROM customers c""";

    private final JdbcClient jdbc;
    private final AuditLogService audit;

    public CustomerInsightsService(JdbcClient jdbc, AuditLogService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<AutoGroup> groups() {
        return jdbc.sql("""
            SELECT g.id, g.code, g.name, g.group_type, g.rule_min_spent_vnd, g.rule_min_orders,
                   (SELECT COUNT(*) FROM customer_group_members m WHERE m.group_id = g.id)
            FROM customer_groups g ORDER BY g.id""")
            .query((rs, i) -> new AutoGroup(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
                (Long) rs.getObject(5), (Integer) rs.getObject(6), rs.getLong(7)))
            .list();
    }

    /** Turn a group into an automatic one with a rule (or back to manual when both limits are empty). */
    @Transactional
    public List<AutoGroup> setRule(AuthPrincipal p, Long groupId, RuleRequest r, String ip) {
        Long spent = r == null ? null : r.minSpentVnd();
        Integer orders = r == null ? null : r.minOrders();
        if ((spent != null && spent < 0) || (orders != null && orders < 0)) throw new BusinessRuleException("Điều kiện không hợp lệ");
        boolean auto = (spent != null && spent > 0) || (orders != null && orders > 0);
        int n = jdbc.sql("UPDATE customer_groups SET group_type = ?, rule_min_spent_vnd = ?, rule_min_orders = ? WHERE id = ?")
            .params(auto ? "AUTO" : "MANUAL", auto ? spent : null, auto ? orders : null, groupId).update();
        if (n == 0) throw new ResourceNotFoundException("Không tìm thấy nhóm khách hàng");
        audit.record("STAFF", p.id(), null, "CUSTOMER_GROUP_RULE", "CUSTOMER_GROUP", String.valueOf(groupId), null,
            Map.of("minSpentVnd", String.valueOf(spent), "minOrders", String.valueOf(orders)), ip);
        if (auto) recompute(null);
        return groups();
    }

    /**
     * Re-evaluate automatic groups. A customer is in an AUTO group when they meet every limit the group sets.
     * Pass a customer id to refresh just that customer (after an order completes), or null for everyone.
     */
    @Transactional
    public int recompute(Long customerId) {
        String only = customerId == null ? "" : " WHERE c.id = :cid";
        int removed = jdbc.sql("""
            DELETE FROM customer_group_members m USING customer_groups g, (""" + SPEND_SQL + only + """
            ) s
            WHERE m.group_id = g.id AND g.group_type = 'AUTO' AND m.customer_id = s.id
              AND NOT ((g.rule_min_spent_vnd IS NULL OR s.spent >= g.rule_min_spent_vnd)
                   AND (g.rule_min_orders IS NULL OR s.orders >= g.rule_min_orders))""")
            .params(customerId == null ? Map.<String, Object>of() : Map.<String, Object>of("cid", customerId)).update();
        int added = jdbc.sql("""
            INSERT INTO customer_group_members (customer_id, group_id)
            SELECT s.id, g.id FROM (""" + SPEND_SQL + only + """
            ) s CROSS JOIN customer_groups g
            WHERE g.group_type = 'AUTO' AND (g.rule_min_spent_vnd IS NOT NULL OR g.rule_min_orders IS NOT NULL)
              AND (g.rule_min_spent_vnd IS NULL OR s.spent >= g.rule_min_spent_vnd)
              AND (g.rule_min_orders IS NULL OR s.orders >= g.rule_min_orders)
            ON CONFLICT DO NOTHING""")
            .params(customerId == null ? Map.<String, Object>of() : Map.<String, Object>of("cid", customerId)).update();
        return removed + added;
    }

    @Transactional(readOnly = true)
    public Profile profile(Long customerId) {
        var head = jdbc.sql("SELECT tags, invoice_company, invoice_tax_code, invoice_address FROM customers WHERE id = ?")
            .param(customerId)
            .query((rs, i) -> new String[] { rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4) })
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng"));
        var agg = jdbc.sql("""
            SELECT COUNT(*) FILTER (WHERE order_status = 'COMPLETED'), COALESCE(SUM(total_vnd) FILTER (WHERE order_status = 'COMPLETED'), 0),
                   MIN(created_at) FILTER (WHERE order_status NOT IN ('DRAFT','CANCELLED')), MAX(created_at) FILTER (WHERE order_status NOT IN ('DRAFT','CANCELLED'))
            FROM orders WHERE customer_id = ?""")
            .param(customerId)
            .query((rs, i) -> new Object[] { rs.getLong(1), rs.getLong(2), rs.getTimestamp(3), rs.getTimestamp(4) }).single();
        List<DebtOrder> debts = debtOrders(customerId);
        long count = (Long) agg[0];
        long spent = (Long) agg[1];
        return new Profile(customerId, head[0], head[1], head[2], head[3], count, spent, count == 0 ? 0 : spent / count,
            debts.stream().mapToLong(DebtOrder::remainingVnd).sum(),
            agg[2] == null ? null : ((java.sql.Timestamp) agg[2]).toInstant(), agg[3] == null ? null : ((java.sql.Timestamp) agg[3]).toInstant(),
            debts);
    }

    @Transactional
    public Profile updateProfile(AuthPrincipal p, Long customerId, ProfileRequest r, String ip) {
        String tax = clip(r.invoiceTaxCode(), 20);
        if (tax != null && !tax.matches("[0-9-]{10,14}")) throw new BusinessRuleException("Mã số thuế gồm 10 hoặc 13 chữ số");
        int n = jdbc.sql("UPDATE customers SET tags = ?, invoice_company = ?, invoice_tax_code = ?, invoice_address = ?, updated_at = now() WHERE id = ?")
            .params(normalizeTags(r.tags()), clip(r.invoiceCompany(), 200), tax, clip(r.invoiceAddress(), 500), customerId).update();
        if (n == 0) throw new ResourceNotFoundException("Không tìm thấy khách hàng");
        audit.record("STAFF", p.id(), null, "CUSTOMER_PROFILE_UPDATE", "CUSTOMER", String.valueOf(customerId), null,
            Map.of("tags", String.valueOf(normalizeTags(r.tags()))), ip);
        return profile(customerId);
    }

    public record Debtor(Long customerId, String fullName, String phone, long orders, long debtVnd, Instant oldestAt) {}

    /** Customers who still owe money on completed orders, biggest debt first. */
    @Transactional(readOnly = true)
    public List<Debtor> debtors() {
        return jdbc.sql("""
            SELECT c.id, c.full_name, c.phone, COUNT(*), SUM(o.total_vnd - COALESCE(p.paid, 0)), MIN(o.created_at)
            FROM orders o JOIN customers c ON c.id = o.customer_id
            LEFT JOIN (SELECT order_id, SUM(amount_vnd) AS paid FROM order_payments GROUP BY order_id) p ON p.order_id = o.id
            WHERE o.order_status = 'COMPLETED' AND o.payment_status NOT IN ('PAID','REFUNDED','PARTIALLY_REFUNDED') AND NOT EXISTS (SELECT 1 FROM shipments cs WHERE cs.order_id = o.id AND cs.status = 'DELIVERED' AND cs.cod_amount_vnd > 0 AND cs.cod_settled_at IS NULL)
              AND o.total_vnd > COALESCE(p.paid, 0)
            GROUP BY c.id, c.full_name, c.phone ORDER BY SUM(o.total_vnd - COALESCE(p.paid, 0)) DESC LIMIT 100""")
            .query((rs, i) -> new Debtor(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getLong(4), rs.getLong(5),
                rs.getTimestamp(6).toInstant()))
            .list();
    }

    /** Completed (delivered) orders still owing money: Sapo "công nợ khách hàng". */
    List<DebtOrder> debtOrders(Long customerId) {
        return jdbc.sql("""
            SELECT o.id, o.order_code, o.total_vnd, COALESCE(p.paid, 0), o.created_at FROM orders o
            LEFT JOIN (SELECT order_id, SUM(amount_vnd) AS paid FROM order_payments GROUP BY order_id) p ON p.order_id = o.id
            WHERE o.customer_id = ? AND o.order_status = 'COMPLETED' AND o.payment_status NOT IN ('PAID','REFUNDED','PARTIALLY_REFUNDED') AND NOT EXISTS (SELECT 1 FROM shipments cs WHERE cs.order_id = o.id AND cs.status = 'DELIVERED' AND cs.cod_amount_vnd > 0 AND cs.cod_settled_at IS NULL)
              AND o.total_vnd > COALESCE(p.paid, 0)
            ORDER BY o.created_at""")
            .param(customerId)
            .query((rs, i) -> new DebtOrder(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getLong(3) - rs.getLong(4),
                rs.getTimestamp(5).toInstant()))
            .list();
    }

    static String normalizeTags(String raw) {
        if (raw == null || raw.isBlank()) return null;
        return java.util.Arrays.stream(raw.split(",")).map(String::trim).filter(t -> !t.isEmpty())
            .map(t -> t.length() > 40 ? t.substring(0, 40) : t).distinct().limit(10).reduce((a, b) -> a + "," + b).orElse(null);
    }

    private static String clip(String s, int max) {
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
