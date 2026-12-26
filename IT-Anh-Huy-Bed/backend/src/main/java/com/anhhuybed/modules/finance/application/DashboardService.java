package com.anhhuybed.modules.finance.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.modules.config.ConfigService;
import com.anhhuybed.modules.finance.application.ReportService.Overview;
import com.anhhuybed.modules.finance.application.ReportService.ProductRow;
import com.anhhuybed.modules.finance.application.ReportService.Report;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Tổng quan" page: period KPIs compared with the previous period of equal length, the to-do counters Sapo shows
 * (orders waiting for confirmation / packing / payment, returns waiting, low stock, expiring lots, debts) and a feed
 * of the latest staff actions. Money figures are only returned to staff who may read finance.
 */
@Service
public class DashboardService {

    private static final ZoneId VN = CashbookService.VN;

    public record Kpi(long current, long previous) {}
    public record Kpis(Kpi ordersPlaced, Kpi ordersCompleted, Kpi netRevenueVnd, Kpi grossProfitVnd, Kpi avgOrderVnd,
                       Kpi itemsSold, Kpi newCustomers) {}
    public record Todo(long pendingConfirm, long drafts, long toPack, long shipping, long unpaid, long deliveryToday,
                       long returnsWaiting, long refundWaiting, long lowStock, int lowStockThreshold, long expiringLots,
                       long purchaseDrafts, Long supplierDebtVnd, Long customerDebtVnd, Long codPendingVnd) {}
    public record DayPoint(LocalDate day, long orders, Long revenueVnd) {}
    public record Activity(Long id, String actorName, String action, String entityType, String entityId, String label,
                           Instant at) {}
    public record Dashboard(LocalDate from, LocalDate to, LocalDate prevFrom, LocalDate prevTo, boolean showMoney,
                            Kpis kpis, Todo todo, List<DayPoint> byDay, List<ProductRow> topProducts,
                            List<Activity> activity) {}

    private final JdbcClient jdbc;
    private final ReportService reports;
    private final ConfigService config;

    public DashboardService(JdbcClient jdbc, ReportService reports, ConfigService config) {
        this.jdbc = jdbc;
        this.reports = reports;
        this.config = config;
    }

    @Transactional(readOnly = true)
    public Dashboard dashboard(AuthPrincipal p, LocalDate from, LocalDate to) {
        LocalDate t = to == null ? LocalDate.now(VN) : to;
        LocalDate f = from == null ? t.minusDays(6) : from;
        if (t.isBefore(f)) throw new BusinessRuleException("Khoảng ngày không hợp lệ");
        if (f.plusDays(370).isBefore(t)) throw new BusinessRuleException("Chọn tối đa khoảng 1 năm");
        long days = ChronoUnit.DAYS.between(f, t) + 1;
        LocalDate pt = f.minusDays(1);
        LocalDate pf = pt.minusDays(days - 1);
        boolean money = p.isSuperAdmin() || (p.permissions() != null && p.permissions().contains("FINANCE_READ"));

        Report cur = reports.report(f, t);
        Report prev = reports.report(pf, pt);
        Overview c = cur.overview();
        Overview o = prev.overview();
        Kpis kpis = new Kpis(
            new Kpi(c.ordersPlaced(), o.ordersPlaced()),
            new Kpi(c.ordersCompleted(), o.ordersCompleted()),
            money ? new Kpi(c.netRevenueVnd(), o.netRevenueVnd()) : null,
            money ? new Kpi(c.grossProfitVnd(), o.grossProfitVnd()) : null,
            money ? new Kpi(c.avgOrderVnd(), o.avgOrderVnd()) : null,
            new Kpi(itemsSold(f, t), itemsSold(pf, pt)),
            new Kpi(c.newCustomers(), o.newCustomers()));

        List<DayPoint> byDay = new ArrayList<>();
        var map = new java.util.HashMap<LocalDate, ReportService.DayRow>();
        cur.byDay().forEach(d -> map.put(d.day(), d));
        for (LocalDate d = f; !d.isAfter(t); d = d.plusDays(1)) {
            var r = map.get(d);
            byDay.add(new DayPoint(d, r == null ? 0 : r.orders(), money ? (r == null ? 0L : r.revenueVnd()) : null));
        }
        List<ProductRow> top = cur.topProducts().stream().limit(5)
            .map(r -> money ? r : new ProductRow(r.variantId(), r.sku(), r.name(), r.quantity(), 0, 0, 0)).toList();
        return new Dashboard(f, t, pf, pt, money, kpis, todo(p, money), byDay, top, activity());
    }

    private long itemsSold(LocalDate f, LocalDate t) {
        return jdbc.sql("""
            SELECT COALESCE(SUM(l.quantity), 0) FROM orders o JOIN order_lines l ON l.order_id = o.id
            WHERE o.order_status = 'COMPLETED' AND COALESCE((SELECT MAX(h.created_at) FROM order_status_history h
                  WHERE h.order_id = o.id AND h.field = 'ORDER' AND h.to_status = 'COMPLETED'), o.updated_at) >= :start
              AND COALESCE((SELECT MAX(h.created_at) FROM order_status_history h
                  WHERE h.order_id = o.id AND h.field = 'ORDER' AND h.to_status = 'COMPLETED'), o.updated_at) < :end""")
            .param("start", Timestamp.from(f.atStartOfDay(VN).toInstant()))
            .param("end", Timestamp.from(t.plusDays(1).atStartOfDay(VN).toInstant()))
            .query(Long.class).single();
    }

    private Todo todo(AuthPrincipal p, boolean money) {
        boolean all = p.isSuperAdmin();
        List<Long> branches = p.branchIds() == null || p.branchIds().isEmpty() ? List.of(-1L) : List.copyOf(p.branchIds());
        long[] o = jdbc.sql("""
            SELECT COUNT(*) FILTER (WHERE order_status = 'PENDING_CONFIRMATION'),
                   COUNT(*) FILTER (WHERE order_status = 'DRAFT'),
                   COUNT(*) FILTER (WHERE order_status IN ('CONFIRMED', 'PROCESSING') AND fulfillment_status IN ('UNFULFILLED', 'PICKING', 'PACKED')),
                   COUNT(*) FILTER (WHERE order_status IN ('CONFIRMED', 'PROCESSING') AND fulfillment_status IN ('HANDED_OVER', 'IN_TRANSIT')),
                   COUNT(*) FILTER (WHERE order_status IN ('CONFIRMED', 'PROCESSING', 'COMPLETED') AND payment_status IN ('UNPAID', 'PENDING', 'PARTIALLY_PAID', 'FAILED')),
                   COUNT(*) FILTER (WHERE order_status IN ('CONFIRMED', 'PROCESSING') AND delivery_date = :today)
            FROM orders WHERE archived_at IS NULL AND (:all OR branch_id IN (:branches))""")
            .param("today", LocalDate.now(VN)).param("all", all).param("branches", branches)
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6) })
            .single();
        long[] r = jdbc.sql("""
            SELECT COUNT(*) FILTER (WHERE r.status IN ('REQUESTED', 'APPROVED')),
                   COUNT(*) FILTER (WHERE r.status IN ('RESTOCKED', 'DISCARDED'))
            FROM return_requests r JOIN orders o ON o.id = r.order_id WHERE (:all OR o.branch_id IN (:branches))""")
            .param("all", all).param("branches", branches)
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2) }).single();
        int threshold = config.lowStockThreshold();
        long low = jdbc.sql("""
            SELECT COUNT(*) FROM (
              SELECT v.id FROM product_variants v JOIN products pr ON pr.id = v.product_id
              LEFT JOIN inventory_balances b ON b.variant_id = v.id
              WHERE v.is_active AND pr.status <> 'ARCHIVED'
              GROUP BY v.id HAVING COALESCE(SUM(b.on_hand - b.reserved), 0) <= :t) x""")
            .param("t", threshold).query(Long.class).single();
        long expiring = jdbc.sql("SELECT COUNT(*) FROM inventory_lots WHERE quantity > 0 AND expires_on IS NOT NULL AND expires_on <= :d")
            .param("d", LocalDate.now(VN).plusDays(60)).query(Long.class).single();
        long poDrafts = jdbc.sql("SELECT COUNT(*) FROM purchase_orders WHERE status = 'DRAFT'").query(Long.class).single();
        Long supplierDebt = null;
        Long customerDebt = null;
        Long codPending = null;
        if (money) {
            codPending = jdbc.sql("""
                SELECT COALESCE(SUM(s.cod_amount_vnd), 0) FROM shipments s JOIN orders o ON o.id = s.order_id
                WHERE s.status = 'DELIVERED' AND s.cod_amount_vnd > 0 AND s.cod_settled_at IS NULL AND (:all OR o.branch_id IN (:branches))""")
                .param("all", all).param("branches", branches).query(Long.class).single();
            supplierDebt = jdbc.sql("""
                SELECT COALESCE(SUM(po.total_vnd - COALESCE((SELECT SUM(sp.amount_vnd) FROM supplier_payments sp WHERE sp.purchase_order_id = po.id), 0)
                  - COALESCE((SELECT SUM(sr.total_vnd) FROM supplier_returns sr WHERE sr.purchase_order_id = po.id), 0)
                  + COALESCE((SELECT SUM(rf.amount_vnd) FROM supplier_refunds rf JOIN supplier_returns sr ON sr.id = rf.supplier_return_id
                              WHERE sr.purchase_order_id = po.id), 0)), 0)
                FROM purchase_orders po WHERE po.status = 'RECEIVED'""").query(Long.class).single();
            customerDebt = jdbc.sql("""
                SELECT COALESCE(SUM(GREATEST(o.total_vnd - COALESCE((SELECT SUM(op.amount_vnd) FROM order_payments op WHERE op.order_id = o.id), 0), 0)), 0)
                FROM orders o WHERE o.order_status = 'COMPLETED' AND o.payment_status NOT IN ('PAID', 'REFUNDED', 'PARTIALLY_REFUNDED') AND NOT EXISTS (SELECT 1 FROM shipments cs WHERE cs.order_id = o.id AND cs.status = 'DELIVERED' AND cs.cod_amount_vnd > 0 AND cs.cod_settled_at IS NULL)
                  AND (:all OR o.branch_id IN (:branches))""")
                .param("all", all).param("branches", branches).query(Long.class).single();
        }
        return new Todo(o[0], o[1], o[2], o[3], o[4], o[5], r[0], r[1], low, threshold, expiring, poDrafts, supplierDebt, customerDebt, codPending);
    }

    private List<Activity> activity() {
        return jdbc.sql("""
            SELECT a.id, COALESCE(s.full_name, CASE a.actor_type WHEN 'CUSTOMER' THEN 'Khách hàng' WHEN 'SYSTEM' THEN 'Hệ thống' ELSE a.actor_type END),
                   a.action, a.entity_type, a.entity_id,
                   CASE a.entity_type
                     WHEN 'ORDER' THEN (SELECT order_code FROM orders WHERE id::text = a.entity_id)
                     WHEN 'RETURN' THEN (SELECT return_code FROM return_requests WHERE id::text = a.entity_id)
                     WHEN 'PURCHASE_ORDER' THEN (SELECT code FROM purchase_orders WHERE id::text = a.entity_id)
                     ELSE NULL END,
                   a.created_at
            FROM audit_logs a LEFT JOIN staff_users s ON a.actor_type = 'STAFF' AND s.id = a.actor_id
            WHERE a.action NOT LIKE '%LOGIN%' AND a.action NOT LIKE '%PASSWORD%' AND a.action NOT LIKE 'INVENTORY%' AND a.action NOT LIKE 'WARRANTY_ISSUE%'
            ORDER BY a.id DESC LIMIT 40""")
            .query((rs, i) -> new Activity(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getString(6), rs.getTimestamp(7).toInstant())).list()
            .stream().collect(ArrayList<Activity>::new, (acc, a) -> {
                // Collapse runs like "confirm, process, complete" on the same order into the latest one.
                Activity last = acc.isEmpty() ? null : acc.get(acc.size() - 1);
                if (last == null || !(java.util.Objects.equals(last.actorName(), a.actorName()) && last.action().equals(a.action())
                    && java.util.Objects.equals(last.entityId(), a.entityId()))) acc.add(a);
            }, ArrayList::addAll)
            .stream().limit(10).toList();
    }
}
