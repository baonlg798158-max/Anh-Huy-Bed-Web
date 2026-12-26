package com.anhhuybed.modules.finance.application;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style reports. Revenue is recognised when an order is COMPLETED (stock has left the warehouse), on the
 * day it completed. Net revenue = goods value (order total minus shipping fee) minus refunds paid in the period.
 * Cost of goods uses the cost captured on each order line; restocked returns give their cost back.
 * Prices include VAT, so revenue and profit here include VAT too.
 */
@Service
public class ReportService {

    private static final ZoneId VN = CashbookService.VN;

    public record Overview(long ordersPlaced, long ordersCompleted, long ordersCancelled, long grossSalesVnd, long refundsVnd,
                           long netRevenueVnd, long cogsVnd, long grossProfitVnd, long avgOrderVnd, long stockValueVnd,
                           long newCustomers) {}
    public record DayRow(LocalDate day, long orders, long revenueVnd, long profitVnd) {}
    public record ChannelRow(String channel, long orders, long revenueVnd, long profitVnd) {}
    public record ProductRow(Long variantId, String sku, String name, long quantity, long revenueVnd, long costVnd, long profitVnd) {}
    public record Report(LocalDate from, LocalDate to, Overview overview, List<DayRow> byDay, List<ChannelRow> byChannel,
                         List<ProductRow> topProducts) {}

    private final JdbcClient jdbc;

    public ReportService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Completed orders with their completion time and goods value (total minus shipping). */
    private static final String DONE_CTE = """
        WITH done AS (
          SELECT o.id, o.channel, o.total_vnd - o.shipping_fee_vnd AS goods_vnd,
                 COALESCE((SELECT MAX(h.created_at) FROM order_status_history h
                           WHERE h.order_id = o.id AND h.field = 'ORDER' AND h.to_status = 'COMPLETED'), o.updated_at) AS done_at,
                 (SELECT COALESCE(SUM(l.quantity * l.cost_vnd), 0) FROM order_lines l WHERE l.order_id = o.id) AS cogs_vnd
          FROM orders o WHERE o.order_status = 'COMPLETED'
        ), period AS (SELECT * FROM done WHERE done_at >= :start AND done_at < :end)
        """;

    @Transactional(readOnly = true)
    public Report report(LocalDate from, LocalDate to) {
        LocalDate f = from == null ? LocalDate.now(VN).withDayOfMonth(1) : from;
        LocalDate t = to == null ? LocalDate.now(VN) : to;
        if (t.isBefore(f)) throw new BusinessRuleException("Khoảng ngày không hợp lệ");
        if (f.plusDays(370).isBefore(t)) throw new BusinessRuleException("Chọn tối đa khoảng 1 năm");
        Timestamp start = Timestamp.from(f.atStartOfDay(VN).toInstant());
        Timestamp end = Timestamp.from(t.plusDays(1).atStartOfDay(VN).toInstant());

        long[] sales = jdbc.sql(DONE_CTE + " SELECT COUNT(*), COALESCE(SUM(goods_vnd), 0), COALESCE(SUM(cogs_vnd), 0) FROM period")
            .param("start", start).param("end", end)
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2), rs.getLong(3) }).single();
        long[] refunds = jdbc.sql("""
            SELECT COALESCE(SUM(r.refunded_vnd), 0),
                   COALESCE(SUM((SELECT COALESCE(SUM(ri.quantity * l.cost_vnd), 0) FROM return_items ri JOIN order_lines l ON l.id = ri.order_line_id
                                 WHERE ri.return_request_id = r.id AND ri.restock)), 0)
            FROM return_requests r WHERE r.refunded_at >= :start AND r.refunded_at < :end""")
            .param("start", start).param("end", end)
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2) }).single();
        long[] placed = jdbc.sql("""
            SELECT COUNT(*) FILTER (WHERE order_status NOT IN ('DRAFT', 'CANCELLED')), COUNT(*) FILTER (WHERE order_status = 'CANCELLED')
            FROM orders WHERE created_at >= :start AND created_at < :end""")
            .param("start", start).param("end", end)
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2) }).single();
        long stockValue = jdbc.sql("SELECT COALESCE(SUM(b.on_hand * v.cost_vnd), 0) FROM inventory_balances b JOIN product_variants v ON v.id = b.variant_id")
            .query(Long.class).single();
        long newCustomers = jdbc.sql("SELECT COUNT(*) FROM customers WHERE created_at >= :start AND created_at < :end")
            .param("start", start).param("end", end).query(Long.class).single();

        long net = sales[1] - refunds[0];
        long cogs = sales[2] - refunds[1];
        Overview ov = new Overview(placed[0], sales[0], placed[1], sales[1], refunds[0], net, cogs, net - cogs,
            sales[0] == 0 ? 0 : sales[1] / sales[0], stockValue, newCustomers);

        List<DayRow> byDay = jdbc.sql(DONE_CTE + """
             SELECT (done_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, COUNT(*), SUM(goods_vnd), SUM(goods_vnd - cogs_vnd)
             FROM period GROUP BY d ORDER BY d""")
            .param("start", start).param("end", end)
            .query((rs, i) -> new DayRow(rs.getObject(1, LocalDate.class), rs.getLong(2), rs.getLong(3), rs.getLong(4))).list();
        List<ChannelRow> byChannel = jdbc.sql(DONE_CTE + """
             SELECT channel, COUNT(*), SUM(goods_vnd), SUM(goods_vnd - cogs_vnd) FROM period GROUP BY channel ORDER BY SUM(goods_vnd) DESC""")
            .param("start", start).param("end", end)
            .query((rs, i) -> new ChannelRow(rs.getString(1), rs.getLong(2), rs.getLong(3), rs.getLong(4))).list();
        List<ProductRow> top = jdbc.sql(DONE_CTE + """
             SELECT l.variant_id, l.sku_snapshot, l.name_snapshot || COALESCE(' · ' || l.size_snapshot, ''), SUM(l.quantity),
                    SUM(l.line_total_vnd), SUM(l.quantity * l.cost_vnd)
             FROM period p JOIN order_lines l ON l.order_id = p.id
             GROUP BY l.variant_id, l.sku_snapshot, l.name_snapshot, l.size_snapshot
             ORDER BY SUM(l.line_total_vnd) DESC LIMIT 20""")
            .param("start", start).param("end", end)
            .query((rs, i) -> new ProductRow((Long) rs.getObject(1), rs.getString(2), rs.getString(3), rs.getLong(4), rs.getLong(5),
                rs.getLong(6), rs.getLong(5) - rs.getLong(6))).list();
        return new Report(f, t, ov, byDay, byChannel, top);
    }

}
