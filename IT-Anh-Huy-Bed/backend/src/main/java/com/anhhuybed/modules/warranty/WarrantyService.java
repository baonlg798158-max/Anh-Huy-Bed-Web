package com.anhhuybed.modules.warranty;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.security.PiiMaskingUtil;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import java.sql.Date;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WarrantyService {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> CLAIM_STATUSES = Set.of("OPEN", "IN_PROGRESS", "RESOLVED", "REJECTED");

    private final JdbcClient jdbc;
    private final AuditLogService audit;

    public WarrantyService(JdbcClient jdbc, AuditLogService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    public record Warranty(Long id, String warrantyCode, Long orderId, String orderCode, String productName, String sku,
        String customerName, String customerPhone, LocalDate startsOn, LocalDate endsOn, String status, String note,
        boolean expired, List<Claim> claims) {}
    public record Claim(Long id, Long warrantyId, String issue, String resolution, String status, Instant createdAt, Instant updatedAt) {}
    public record ClaimRequest(String issue, String resolution, String status) {}
    public record PublicWarranty(String warrantyCode, String orderCode, String productName, String sku, String customerName,
        String maskedPhone, LocalDate startsOn, LocalDate endsOn, String status, boolean expired, long daysLeft, List<Claim> claims) {}

    private static final String SELECT = """
        SELECT w.id, w.warranty_code, w.order_id, o.order_code, w.product_name, w.sku, w.customer_name, w.customer_phone,
               w.starts_on, w.ends_on, w.status, w.note
        FROM warranties w LEFT JOIN orders o ON o.id = w.order_id
        """;

    private List<Warranty> query(String where, Map<String, ?> params) {
        LocalDate today = LocalDate.now(VN);
        List<Warranty> base = jdbc.sql(SELECT + where).params(params).query((rs, i) -> new Warranty(
            rs.getLong(1), rs.getString(2), (Long) rs.getObject(3), rs.getString(4), rs.getString(5), rs.getString(6),
            rs.getString(7), rs.getString(8), rs.getDate(9).toLocalDate(), rs.getDate(10).toLocalDate(), rs.getString(11),
            rs.getString(12), rs.getDate(10).toLocalDate().isBefore(today), List.of())).list();
        return base.stream().map(w -> new Warranty(w.id(), w.warrantyCode(), w.orderId(), w.orderCode(), w.productName(), w.sku(),
            w.customerName(), w.customerPhone(), w.startsOn(), w.endsOn(), w.status(), w.note(), w.expired(), claims(w.id()))).toList();
    }

    private List<Claim> claims(Long warrantyId) {
        return jdbc.sql("SELECT id, warranty_id, issue, resolution, status, created_at, updated_at FROM warranty_claims WHERE warranty_id = ? ORDER BY id DESC")
            .param(warrantyId).query((rs, i) -> new Claim(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                rs.getString(5), rs.getTimestamp(6).toInstant(), rs.getTimestamp(7).toInstant())).list();
    }

    public List<Warranty> search(String q) {
        if (q == null || q.isBlank()) return query("ORDER BY w.id DESC LIMIT 200", Map.of());
        String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        return query("""
            WHERE lower(w.warranty_code) LIKE :q OR w.customer_phone LIKE :q OR lower(coalesce(o.order_code,'')) LIKE :q
               OR lower(w.product_name) LIKE :q OR lower(w.customer_name) LIKE :q
            ORDER BY w.id DESC LIMIT 200""", Map.of("q", like));
    }

    /** Public lookup needs BOTH the phone and an order/warranty code, so nobody can enumerate other customers by phone. */
    public List<PublicWarranty> lookup(String phone, String code) {
        if (phone == null || code == null || phone.isBlank() || code.isBlank()) {
            throw new BusinessRuleException("Vui lòng nhập số điện thoại và mã đơn hoặc mã bảo hành");
        }
        String c = code.trim().toUpperCase(Locale.ROOT);
        List<Warranty> found = query("WHERE w.customer_phone = :p AND (upper(w.warranty_code) = :c OR upper(coalesce(o.order_code,'')) = :c) ORDER BY w.id",
            Map.of("p", phone.trim(), "c", c));
        if (found.isEmpty()) throw new ResourceNotFoundException("Không tìm thấy thông tin bảo hành phù hợp");
        LocalDate today = LocalDate.now(VN);
        return found.stream().map(w -> new PublicWarranty(w.warrantyCode(), w.orderCode(), w.productName(), w.sku(),
            w.customerName(), PiiMaskingUtil.maskPhone(w.customerPhone()), w.startsOn(), w.endsOn(), w.status(), w.expired(),
            Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(today, w.endsOn())), w.claims())).toList();
    }

    /** Called when an order is completed: one warranty per order line whose product has warranty months > 0. Idempotent per line. */
    @Transactional
    public int issueForOrder(Long orderId) {
        return jdbc.sql("""
            INSERT INTO warranties (warranty_code, order_id, order_line_id, variant_id, product_name, sku, customer_name, customer_phone, starts_on, ends_on)
            SELECT left('BH-' || left(o.order_code, 25) || '-' || ol.id, 40), o.id, ol.id, ol.variant_id, ol.name_snapshot, ol.sku_snapshot,
                   o.customer_name, o.customer_phone, CAST(:today AS DATE),
                   CAST(:today AS DATE) + make_interval(months => p.warranty_months)
            FROM orders o
            JOIN order_lines ol ON ol.order_id = o.id
            JOIN product_variants v ON v.id = ol.variant_id
            JOIN products p ON p.id = v.product_id
            WHERE o.id = :orderId AND p.warranty_months > 0
              AND NOT EXISTS (SELECT 1 FROM warranties w WHERE w.order_line_id = ol.id)
            """).param("today", Date.valueOf(LocalDate.now(VN))).param("orderId", orderId).update();
    }

    @Transactional
    public Claim addClaim(AuthPrincipal p, Long warrantyId, ClaimRequest r, String ip) {
        if (r.issue() == null || r.issue().isBlank()) throw new BusinessRuleException("Cần mô tả tình trạng bảo hành");
        query("WHERE w.id = :id", Map.of("id", warrantyId)).stream().findFirst()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu bảo hành id=" + warrantyId));
        Long id = jdbc.sql("INSERT INTO warranty_claims (warranty_id, issue, created_by) VALUES (?,?,?) RETURNING id")
            .params(warrantyId, r.issue().trim(), p.id()).query(Long.class).single();
        audit.record("STAFF", p.id(), null, "WARRANTY_CLAIM_CREATE", "WARRANTY", String.valueOf(warrantyId), null, Map.of("claimId", id), ip);
        return claims(warrantyId).stream().filter(c -> c.id().equals(id)).findFirst().orElseThrow();
    }

    @Transactional
    public void updateClaim(AuthPrincipal p, Long claimId, ClaimRequest r, String ip) {
        String status = r.status() == null ? "" : r.status().trim().toUpperCase(Locale.ROOT);
        if (!CLAIM_STATUSES.contains(status)) throw new BusinessRuleException("Trạng thái xử lý bảo hành không hợp lệ");
        int n = jdbc.sql("UPDATE warranty_claims SET status = ?, resolution = ?, updated_at = now() WHERE id = ?")
            .params(status, r.resolution() == null ? null : r.resolution().trim(), claimId).update();
        if (n == 0) throw new ResourceNotFoundException("Không tìm thấy yêu cầu bảo hành id=" + claimId);
        audit.record("STAFF", p.id(), null, "WARRANTY_CLAIM_UPDATE", "WARRANTY_CLAIM", String.valueOf(claimId), null, Map.of("status", status), ip);
    }
}
