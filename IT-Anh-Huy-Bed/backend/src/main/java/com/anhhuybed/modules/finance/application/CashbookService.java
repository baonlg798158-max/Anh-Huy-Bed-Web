package com.anhhuybed.modules.finance.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sổ quỹ (Sapo cashbook). Manual receipts/payments live in cash_entries; money already recorded elsewhere
 * (order payments, return refunds, supplier payments) is read live from those tables so nothing is keyed twice.
 * Fund: CASH for cash, everything else counts as BANK (transfer, card, e-wallet, COD remitted by the carrier).
 */
@Service
public class CashbookService {

    static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final List<String> IN_CATEGORIES = List.of("Thu khác", "Thu nợ khách", "Góp vốn", "Thu hoàn ứng");
    public static final List<String> OUT_CATEGORIES = List.of("Tiền thuê mặt bằng", "Lương nhân viên", "Điện nước, internet", "Vận chuyển",
        "Quảng cáo", "Mua dụng cụ", "Chi khác");

    public record EntryRequest(String direction, String fund, Long amountVnd, String category, String counterparty, String note, LocalDate occurredOn) {}
    public record Entry(String source, Long id, String code, String direction, String fund, long amountVnd, String category,
                        String counterparty, String note, Instant occurredAt, String link, boolean cancellable) {}
    public record FundTotals(long opening, long in, long out, long closing) {}
    public record Ledger(LocalDate from, LocalDate to, FundTotals cash, FundTotals bank, FundTotals all, List<Entry> entries) {}

    private final JdbcClient jdbc;
    private final AuditLogService audit;

    public CashbookService(JdbcClient jdbc, AuditLogService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    /** Every money movement as one stream. */
    static final String LEDGER_SQL = """
        SELECT * FROM (
          SELECT 'MANUAL' AS source, e.id, e.code, e.direction, e.fund, e.amount_vnd, e.category, e.counterparty, e.note, e.occurred_at,
                 NULL AS link, TRUE AS cancellable
          FROM cash_entries e WHERE e.cancelled_at IS NULL
          UNION ALL
          SELECT 'ORDER_PAYMENT', p.id, o.order_code, 'IN', CASE WHEN p.method = 'CASH' THEN 'CASH' ELSE 'BANK' END, p.amount_vnd,
                 'Thu tiền đơn hàng', o.customer_name, p.reference, p.received_at, '/orders/' || o.id, FALSE
          FROM order_payments p JOIN orders o ON o.id = p.order_id
          UNION ALL
          SELECT 'REFUND', r.id, r.return_code, 'OUT', CASE WHEN r.refund_method = 'CASH' THEN 'CASH' ELSE 'BANK' END, r.refunded_vnd,
                 'Hoàn tiền trả hàng', o.customer_name, NULL, r.refunded_at, '/returns/' || r.id, FALSE
          FROM return_requests r JOIN orders o ON o.id = r.order_id WHERE r.refunded_vnd > 0 AND r.refunded_at IS NOT NULL
          UNION ALL
          SELECT 'SUPPLIER_PAYMENT', sp.id, po.code, 'OUT', CASE WHEN sp.method = 'CASH' THEN 'CASH' ELSE 'BANK' END, sp.amount_vnd,
                 'Trả tiền nhà cung cấp', s.name, sp.reference, sp.paid_at, '/inventory/purchase-orders/' || po.id, FALSE
          FROM supplier_payments sp JOIN purchase_orders po ON po.id = sp.purchase_order_id JOIN suppliers s ON s.id = po.supplier_id
          UNION ALL
          SELECT 'SUPPLIER_REFUND', rf.id, sr.code, 'IN', CASE WHEN rf.method = 'CASH' THEN 'CASH' ELSE 'BANK' END, rf.amount_vnd,
                 'NCC hoàn tiền trả hàng', s.name, rf.reference, rf.received_at, '/inventory/supplier-returns/' || sr.id, FALSE
          FROM supplier_refunds rf JOIN supplier_returns sr ON sr.id = rf.supplier_return_id JOIN suppliers s ON s.id = sr.supplier_id
        ) x""";

    @Transactional(readOnly = true)
    public Ledger ledger(LocalDate from, LocalDate to, String fund) {
        LocalDate f = from == null ? LocalDate.now(VN).withDayOfMonth(1) : from;
        LocalDate t = to == null ? LocalDate.now(VN) : to;
        if (t.isBefore(f)) throw new BusinessRuleException("Khoảng ngày không hợp lệ");
        Instant start = f.atStartOfDay(VN).toInstant();
        Instant end = t.plusDays(1).atStartOfDay(VN).toInstant();
        String fundFilter = fund == null || fund.isBlank() ? null : fund.trim().toUpperCase();

        long openCash = setting("cash.opening_cash") + net("CASH", start);
        long openBank = setting("cash.opening_bank") + net("BANK", start);
        long[] cash = inOut("CASH", start, end);
        long[] bank = inOut("BANK", start, end);
        FundTotals c = new FundTotals(openCash, cash[0], cash[1], openCash + cash[0] - cash[1]);
        FundTotals b = new FundTotals(openBank, bank[0], bank[1], openBank + bank[0] - bank[1]);
        FundTotals all = new FundTotals(c.opening() + b.opening(), c.in() + b.in(), c.out() + b.out(), c.closing() + b.closing());

        List<Entry> entries = jdbc.sql(LEDGER_SQL + " " + """
             WHERE x.occurred_at >= :start AND x.occurred_at < :end AND (CAST(:fund AS TEXT) IS NULL OR x.fund = :fund)
             ORDER BY x.occurred_at DESC, x.id DESC LIMIT 1000""")
            .param("start", java.sql.Timestamp.from(start)).param("end", java.sql.Timestamp.from(end)).param("fund", fundFilter)
            .query((rs, i) -> new Entry(rs.getString("source"), rs.getLong("id"), rs.getString("code"), rs.getString("direction"),
                rs.getString("fund"), rs.getLong("amount_vnd"), rs.getString("category"), rs.getString("counterparty"), rs.getString("note"),
                rs.getTimestamp("occurred_at").toInstant(), rs.getString("link"), rs.getBoolean("cancellable")))
            .list();
        return new Ledger(f, t, c, b, all, entries);
    }

    @Transactional
    public Entry create(AuthPrincipal p, EntryRequest r, String ip) {
        String dir = r == null || r.direction() == null ? "" : r.direction().trim().toUpperCase();
        if (!Set.of("IN", "OUT").contains(dir)) throw new BusinessRuleException("Chọn phiếu thu hoặc phiếu chi");
        String fund = r.fund() == null ? "" : r.fund().trim().toUpperCase();
        if (!Set.of("CASH", "BANK").contains(fund)) throw new BusinessRuleException("Chọn quỹ tiền mặt hoặc ngân hàng");
        long amount = r.amountVnd() == null ? 0 : r.amountVnd();
        if (amount <= 0 || amount > 100_000_000_000L) throw new BusinessRuleException("Số tiền không hợp lệ");
        String category = clip(r.category(), 80);
        if (category == null) throw new BusinessRuleException("Chọn loại thu/chi");
        LocalDate day = r.occurredOn() == null ? LocalDate.now(VN) : r.occurredOn();
        if (day.isAfter(LocalDate.now(VN))) throw new BusinessRuleException("Ngày ghi sổ không được ở tương lai");
        Instant at = day.equals(LocalDate.now(VN)) ? Instant.now() : day.atTime(12, 0).atZone(VN).toInstant();
        String prefix = dir.equals("IN") ? "PT" : "PC";
        String base = prefix + LocalDate.now(VN).format(DateTimeFormatter.ofPattern("yyMMdd")) + "-";
        long n = jdbc.sql("SELECT COUNT(*) FROM cash_entries WHERE code LIKE ?").param(base + "%").query(Long.class).single();
        String code = base + String.format("%03d", n + 1);
        Long id = jdbc.sql("""
            INSERT INTO cash_entries (code, direction, fund, amount_vnd, category, counterparty, note, occurred_at, created_by)
            VALUES (?,?,?,?,?,?,?,?,?) RETURNING id""")
            .params(code, dir, fund, amount, category, clip(r.counterparty(), 200), clip(r.note(), 1000), java.sql.Timestamp.from(at), p.id())
            .query(Long.class).single();
        audit.record("STAFF", p.id(), null, "CASH_ENTRY_CREATE", "CASH_ENTRY", String.valueOf(id), null,
            Map.of("code", code, "direction", dir, "fund", fund, "amountVnd", amount), ip);
        return new Entry("MANUAL", id, code, dir, fund, amount, category, clip(r.counterparty(), 200), clip(r.note(), 1000), at, null, true);
    }

    @Transactional
    public void cancel(AuthPrincipal p, Long id, String ip) {
        int n = jdbc.sql("UPDATE cash_entries SET cancelled_at = now() WHERE id = ? AND cancelled_at IS NULL").param(id).update();
        if (n == 0) throw new ResourceNotFoundException("Không tìm thấy phiếu thu/chi");
        audit.record("STAFF", p.id(), null, "CASH_ENTRY_CANCEL", "CASH_ENTRY", String.valueOf(id), null, Map.of("cancelled", true), ip);
    }

    private long net(String fund, Instant before) {
        return jdbc.sql("SELECT COALESCE(SUM(CASE WHEN direction = 'IN' THEN amount_vnd ELSE -amount_vnd END), 0) FROM (" + LEDGER_SQL
                + ") y WHERE fund = :fund AND occurred_at < :before")
            .param("fund", fund).param("before", java.sql.Timestamp.from(before)).query(Long.class).single();
    }

    private long[] inOut(String fund, Instant start, Instant end) {
        return jdbc.sql("SELECT COALESCE(SUM(amount_vnd) FILTER (WHERE direction = 'IN'), 0), COALESCE(SUM(amount_vnd) FILTER (WHERE direction = 'OUT'), 0) FROM ("
                + LEDGER_SQL + ") y WHERE fund = :fund AND occurred_at >= :start AND occurred_at < :end")
            .param("fund", fund).param("start", java.sql.Timestamp.from(start)).param("end", java.sql.Timestamp.from(end))
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2) }).single();
    }

    private long setting(String key) {
        String v = jdbc.sql("SELECT value_text FROM app_settings WHERE setting_key = ?").param(key).query(String.class).optional().orElse("0");
        try {
            return Long.parseLong(v == null || v.isBlank() ? "0" : v.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    static String clip(String s, int max) {
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
