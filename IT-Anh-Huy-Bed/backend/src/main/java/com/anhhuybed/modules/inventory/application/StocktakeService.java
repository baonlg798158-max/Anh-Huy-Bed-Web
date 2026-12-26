package com.anhhuybed.modules.inventory.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand;
import com.anhhuybed.modules.inventory.domain.MovementType;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style stocktake ("phiếu kiểm kho"): snapshot system stock, staff enter counted quantities,
 * then "Cân bằng kho" books STOCKTAKE_ADJUST for each difference against the stock at that moment.
 */
@Service
public class StocktakeService {

    public record CreateRequest(Long warehouseId, List<Long> variantIds, Boolean allProducts, String note) {}
    public record CountInput(Long variantId, Integer countedQty, String reason) {}
    public record CountRequest(List<CountInput> lines, List<Long> addVariantIds, String note) {}

    public record Line(Long id, Long variantId, String sku, String productName, String variantLabel, int systemQty,
                       Integer countedQty, Integer diff, String reason) {}
    public record Summary(Long id, String code, Long warehouseId, String warehouseName, String status, int lineCount,
                          int countedCount, int diffCount, Instant balancedAt, Instant createdAt, String createdByName) {}
    public record Detail(Summary summary, String note, List<Line> lines) {}

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    private final JdbcClient jdbc;
    private final InventoryService inventory;
    private final AuditLogService audit;

    public StocktakeService(JdbcClient jdbc, InventoryService inventory, AuditLogService audit) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<Summary> list(AuthPrincipal p, String status) {
        return jdbc.sql(SUMMARY_SQL + " " + """
             WHERE (CAST(:st AS TEXT) IS NULL OR st.status = :st)
             ORDER BY st.created_at DESC LIMIT 200""")
            .param("st", status == null || status.isBlank() ? null : status.trim().toUpperCase())
            .query((rs, i) -> new Object[] { summary(rs), rs.getLong("branch_id") }).list().stream()
            .filter(o -> p.hasBranchAccess((Long) o[1])).map(o -> (Summary) o[0]).toList();
    }

    @Transactional(readOnly = true)
    public Detail detail(AuthPrincipal p, Long id) {
        var head = jdbc.sql(SUMMARY_SQL + " WHERE st.id = :id").param("id", id)
            .query((rs, i) -> new Object[] { summary(rs), rs.getLong("branch_id"), rs.getString("note") })
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu kiểm kho"));
        if (!p.hasBranchAccess((Long) head[1])) throw new ForbiddenException("Bạn không có quyền với kho này");
        List<Line> lines = jdbc.sql("""
            SELECT l.id, l.variant_id, v.sku, pr.name, concat_ws(' · ', v.size_label, v.color_label, v.thickness_label, v.material_label),
                   l.system_qty, l.counted_qty, l.reason
            FROM stocktake_lines l JOIN product_variants v ON v.id = l.variant_id JOIN products pr ON pr.id = v.product_id
            WHERE l.stocktake_id = ? ORDER BY pr.name, v.sku""")
            .param(id)
            .query((rs, i) -> {
                Integer counted = (Integer) rs.getObject(7);
                int sys = rs.getInt(6);
                return new Line(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), sys, counted,
                    counted == null ? null : counted - sys, rs.getString(8));
            }).list();
        return new Detail((Summary) head[0], (String) head[2], lines);
    }

    @Transactional
    public Detail create(AuthPrincipal p, CreateRequest r, String ip) {
        if (r == null || r.warehouseId() == null) throw new BusinessRuleException("Chọn kho cần kiểm");
        Long branch = jdbc.sql("SELECT branch_id FROM warehouses WHERE id = ? AND is_active").param(r.warehouseId()).query(Long.class).optional()
            .orElseThrow(() -> new BusinessRuleException("Kho không hợp lệ"));
        if (!p.hasBranchAccess(branch)) throw new ForbiddenException("Bạn không có quyền kiểm kho này");
        boolean all = Boolean.TRUE.equals(r.allProducts());
        String day = LocalDate.now(VN).format(DateTimeFormatter.ofPattern("yyMMdd"));
        long n = jdbc.sql("SELECT COUNT(*) FROM stocktakes WHERE code LIKE ?").param("KK" + day + "-%").query(Long.class).single();
        String code = "KK" + day + "-" + String.format("%03d", n + 1);
        Long id = jdbc.sql("INSERT INTO stocktakes (code, warehouse_id, note, created_by) VALUES (?,?,?,?) RETURNING id")
            .params(code, r.warehouseId(), clip(r.note(), 1000), p.id()).query(Long.class).single();
        if (all) {
            jdbc.sql("""
                INSERT INTO stocktake_lines (stocktake_id, variant_id, system_qty)
                SELECT ?, v.id, COALESCE(b.on_hand, 0) FROM product_variants v
                LEFT JOIN inventory_balances b ON b.variant_id = v.id AND b.warehouse_id = ?
                WHERE v.is_active OR COALESCE(b.on_hand, 0) <> 0""")
                .params(id, r.warehouseId()).update();
        } else if (r.variantIds() != null && !r.variantIds().isEmpty()) {
            // Otherwise start empty: staff scan products into the sheet while counting.
            addLines(id, r.warehouseId(), r.variantIds());
        }
        audit.record("STAFF", p.id(), branch, "STOCKTAKE_CREATE", "STOCKTAKE", String.valueOf(id), null, Map.of("code", code), ip);
        return detail(p, id);
    }

    @Transactional
    public Detail saveCounts(AuthPrincipal p, Long id, CountRequest r, String ip) {
        Detail d = detail(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Phiếu đã cân bằng hoặc đã hủy");
        if (r != null && r.addVariantIds() != null && !r.addVariantIds().isEmpty()) addLines(id, d.summary().warehouseId(), r.addVariantIds());
        if (r != null && r.lines() != null) {
            for (CountInput c : r.lines()) {
                if (c == null || c.variantId() == null) continue;
                if (c.countedQty() != null && (c.countedQty() < 0 || c.countedQty() > 1_000_000)) throw new BusinessRuleException("Số đếm không hợp lệ");
                jdbc.sql("UPDATE stocktake_lines SET counted_qty = ?, reason = ? WHERE stocktake_id = ? AND variant_id = ?")
                    .params(c.countedQty(), clip(c.reason(), 200), id, c.variantId()).update();
            }
        }
        if (r != null && r.note() != null) {
            jdbc.sql("UPDATE stocktakes SET note = ?, updated_at = now() WHERE id = ?").params(clip(r.note(), 1000), id).update();
        }
        return detail(p, id);
    }

    /** Apply counted - current on-hand for every counted line. Uncounted lines are left alone. */
    @Transactional
    public Detail balance(AuthPrincipal p, Long id, String ip) {
        Detail d = detail(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Phiếu đã cân bằng hoặc đã hủy");
        Long wh = d.summary().warehouseId();
        int counted = 0;
        int adjusted = 0;
        for (Line l : d.lines()) {
            if (l.countedQty() == null) continue;
            counted++;
            int now = jdbc.sql("SELECT COALESCE((SELECT on_hand FROM inventory_balances WHERE warehouse_id = ? AND variant_id = ?), 0)")
                .params(wh, l.variantId()).query(Integer.class).single();
            int delta = l.countedQty() - now;
            if (delta == 0) continue;
            inventory.recordMovement(p, new RecordMovementCommand(wh, l.variantId(), MovementType.STOCKTAKE_ADJUST, delta, "STOCKTAKE",
                d.summary().code(), "Kiểm kho " + d.summary().code() + (l.reason() == null ? "" : ": " + l.reason())), ip);
            adjusted++;
        }
        if (counted == 0) throw new BusinessRuleException("Chưa nhập số đếm thực tế cho sản phẩm nào");
        jdbc.sql("UPDATE stocktakes SET status = 'BALANCED', balanced_at = now(), updated_at = now() WHERE id = ?").param(id).update();
        audit.record("STAFF", p.id(), null, "STOCKTAKE_BALANCE", "STOCKTAKE", String.valueOf(id), null,
            Map.of("counted", counted, "adjusted", adjusted), ip);
        return detail(p, id);
    }

    @Transactional
    public Detail cancel(AuthPrincipal p, Long id, String ip) {
        Detail d = detail(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Chỉ hủy được phiếu chưa cân bằng");
        jdbc.sql("UPDATE stocktakes SET status = 'CANCELLED', updated_at = now() WHERE id = ?").param(id).update();
        audit.record("STAFF", p.id(), null, "STOCKTAKE_CANCEL", "STOCKTAKE", String.valueOf(id), null, Map.of("status", "CANCELLED"), ip);
        return detail(p, id);
    }

    private void addLines(Long stocktakeId, Long warehouseId, List<Long> variantIds) {
        if (variantIds.size() > 2000) throw new BusinessRuleException("Tối đa 2000 sản phẩm mỗi phiếu");
        for (Long v : variantIds) {
            if (v == null) continue;
            boolean ok = jdbc.sql("SELECT EXISTS (SELECT 1 FROM product_variants WHERE id = ?)").param(v).query(Boolean.class).single();
            if (!ok) throw new BusinessRuleException("Sản phẩm id=" + v + " không tồn tại");
            jdbc.sql("""
                INSERT INTO stocktake_lines (stocktake_id, variant_id, system_qty)
                VALUES (?, ?, COALESCE((SELECT on_hand FROM inventory_balances WHERE warehouse_id = ? AND variant_id = ?), 0))
                ON CONFLICT (stocktake_id, variant_id) DO NOTHING""")
                .params(stocktakeId, v, warehouseId, v).update();
        }
    }

    private static final String SUMMARY_SQL = """
        SELECT st.id, st.code, st.warehouse_id, w.name AS wname, st.status,
               (SELECT COUNT(*) FROM stocktake_lines WHERE stocktake_id = st.id) AS lines,
               (SELECT COUNT(*) FROM stocktake_lines WHERE stocktake_id = st.id AND counted_qty IS NOT NULL) AS counted,
               (SELECT COUNT(*) FROM stocktake_lines WHERE stocktake_id = st.id AND counted_qty IS NOT NULL AND counted_qty <> system_qty) AS diffs,
               st.balanced_at, st.created_at, s.full_name, w.branch_id, st.note
        FROM stocktakes st JOIN warehouses w ON w.id = st.warehouse_id LEFT JOIN staff_users s ON s.id = st.created_by""";

    private static Summary summary(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Summary(rs.getLong("id"), rs.getString("code"), rs.getLong("warehouse_id"), rs.getString("wname"), rs.getString("status"),
            rs.getInt("lines"), rs.getInt("counted"), rs.getInt("diffs"),
            rs.getTimestamp("balanced_at") == null ? null : rs.getTimestamp("balanced_at").toInstant(),
            rs.getTimestamp("created_at").toInstant(), rs.getString("full_name"));
    }

    private static String clip(String s, int max) {
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
}
