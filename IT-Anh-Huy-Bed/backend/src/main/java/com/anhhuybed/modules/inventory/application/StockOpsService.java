package com.anhhuybed.modules.inventory.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand;
import com.anhhuybed.modules.inventory.domain.MovementType;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Kho kiểu Sapo: trả hàng nhập, chuyển kho, vị trí lưu kho, thêm / sửa kho. */
@Service
public class StockOpsService {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    static final Set<String> PAY_METHODS = Set.of("CASH", "BANK_TRANSFER", "CARD", "EWALLET", "OTHER");

    private final JdbcClient jdbc;
    private final InventoryService inventory;
    private final AuditLogService audit;

    public StockOpsService(JdbcClient jdbc, InventoryService inventory, AuditLogService audit) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.audit = audit;
    }

    // =============== kho ===============

    public record WarehouseRow(Long id, Long branchId, String branchName, String code, String name, boolean active, int locationCount) {}
    public record WarehouseRequest(Long branchId, String code, String name, Boolean active) {}

    public List<WarehouseRow> warehouses() {
        return jdbc.sql("""
            SELECT w.id, w.branch_id, b.name, w.code, w.name, w.is_active,
                   (SELECT count(*) FROM storage_locations l WHERE l.warehouse_id = w.id AND l.is_active)
            FROM warehouses w JOIN branches b ON b.id = w.branch_id ORDER BY w.is_active DESC, w.id""")
            .query((rs, i) -> new WarehouseRow(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getBoolean(6), rs.getInt(7))).list();
    }

    @Transactional
    public WarehouseRow saveWarehouse(AuthPrincipal p, Long id, WarehouseRequest r, String ip) {
        String name = clip(r.name(), 150);
        if (name == null) throw new BusinessRuleException("Nhập tên kho");
        String code = clip(r.code(), 32);
        if (code == null) code = "KHO-" + (jdbc.sql("SELECT COALESCE(MAX(id), 0) + 1 FROM warehouses").query(Long.class).single());
        code = code.toUpperCase(Locale.ROOT);
        if (!code.matches("[A-Z0-9_-]{2,32}")) throw new BusinessRuleException("Mã kho chỉ gồm chữ, số, - và _");
        Long branchId = r.branchId();
        if (branchId == null || jdbc.sql("SELECT count(*) FROM branches WHERE id = ?").param(branchId).query(Integer.class).single() == 0) {
            throw new BusinessRuleException("Chọn chi nhánh của kho");
        }
        if (!p.hasBranchAccess(branchId)) throw new ForbiddenException("Bạn không có quyền với chi nhánh này");
        boolean active = r.active() == null || r.active();
        try {
            Long wid;
            if (id == null) {
                wid = jdbc.sql("INSERT INTO warehouses (branch_id, code, name, is_active) VALUES (?,?,?,?) RETURNING id")
                    .params(branchId, code, name, active).query(Long.class).single();
            } else {
                if (!active) {
                    long stock = jdbc.sql("SELECT COALESCE(SUM(on_hand), 0) FROM inventory_balances WHERE warehouse_id = ?").param(id).query(Long.class).single();
                    if (stock > 0) throw new BusinessRuleException("Kho còn " + stock + " sản phẩm tồn, hãy chuyển hết trước khi ngừng dùng");
                }
                if (jdbc.sql("UPDATE warehouses SET branch_id=?, code=?, name=?, is_active=? WHERE id=?").params(branchId, code, name, active, id).update() == 0) {
                    throw new ResourceNotFoundException("Không tìm thấy kho");
                }
                wid = id;
            }
            audit.record("STAFF", p.id(), branchId, id == null ? "WAREHOUSE_CREATE" : "WAREHOUSE_UPDATE", "WAREHOUSE", String.valueOf(wid), null,
                Map.of("code", code, "name", name, "active", active), ip);
            return warehouses().stream().filter(w -> w.id().equals(wid)).findFirst().orElseThrow();
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Mã kho " + code + " đã tồn tại");
        }
    }

    // =============== trả hàng nhập ===============

    public record ReturnableLine(Long poLineId, Long variantId, String sku, String productName, String variantLabel, int purchased,
                                 int returned, int onHand, long unitCostVnd, String lotCode) {}
    public record ReturnSource(Long purchaseOrderId, String code, String supplierName, String warehouseName, long totalVnd, List<ReturnableLine> lines) {}
    public record ReturnLineInput(Long poLineId, Integer quantity) {}
    public record SupplierReturnRequest(Long purchaseOrderId, List<ReturnLineInput> lines, String reason, Long refundVnd, String refundMethod) {}
    public record RefundRequest(Long amountVnd, String method, String reference, String note) {}
    public record SupplierReturnSummary(Long id, String code, Long purchaseOrderId, String purchaseCode, Long supplierId, String supplierName,
                                        String warehouseName, long totalVnd, long refundedVnd, int itemCount, Instant createdAt) {}
    public record SupplierReturnLine(Long variantId, String sku, String productName, String variantLabel, int quantity, long unitCostVnd,
                                     long lineTotalVnd, String lotCode) {}
    public record SupplierRefund(Long id, long amountVnd, String method, String reference, String note, Instant receivedAt, String createdByName) {}
    public record SupplierReturnDetail(SupplierReturnSummary summary, String reason, String createdByName, List<SupplierReturnLine> lines,
                                       List<SupplierRefund> refunds) {}

    /** Phiếu nhập đã nhập kho + số lượng còn trả được từng dòng. */
    public ReturnSource returnSource(AuthPrincipal p, Long poId) {
        var head = jdbc.sql("""
            SELECT po.id, po.code, s.name, w.name, po.total_vnd, po.status, w.branch_id, po.warehouse_id
            FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id JOIN warehouses w ON w.id = po.warehouse_id WHERE po.id = ?""")
            .param(poId).query((rs, i) -> new Object[] { rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getLong(5),
                rs.getString(6), rs.getLong(7), rs.getLong(8) })
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu nhập"));
        if (!"RECEIVED".equals(head[5])) throw new BusinessRuleException("Chỉ trả hàng cho phiếu đã nhập kho");
        if (!p.hasBranchAccess((Long) head[6])) throw new ForbiddenException("Bạn không có quyền với kho này");
        Long wh = (Long) head[7];
        PurchaseDiscount disc = poDiscount(poId);
        List<ReturnableLine> lines = jdbc.sql("""
            SELECT l.id, l.variant_id, v.sku, pr.name, concat_ws(' · ', v.size_label, v.color_label, v.thickness_label, v.material_label),
                   l.quantity, COALESCE((SELECT SUM(rl.quantity) FROM supplier_return_lines rl WHERE rl.po_line_id = l.id), 0),
                   COALESCE((SELECT b.on_hand - b.reserved FROM inventory_balances b WHERE b.warehouse_id = :wh AND b.variant_id = l.variant_id), 0),
                   l.line_total_vnd, l.lot_code
            FROM purchase_order_lines l JOIN product_variants v ON v.id = l.variant_id JOIN products pr ON pr.id = v.product_id
            WHERE l.purchase_order_id = :po ORDER BY l.id""")
            .param("wh", wh).param("po", poId)
            .query((rs, i) -> {
                int qty = rs.getInt(6);
                long lineNet = rs.getLong(9) - Math.round((double) disc.discount() * rs.getLong(9) / Math.max(1, disc.subtotal()));
                return new ReturnableLine(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), qty, rs.getInt(7),
                    rs.getInt(8), Math.max(0, Math.round((double) lineNet / qty)), rs.getString(10));
            }).list();
        return new ReturnSource((Long) head[0], (String) head[1], (String) head[2], (String) head[3], (Long) head[4], lines);
    }

    record PurchaseDiscount(long subtotal, long discount) {}

    private PurchaseDiscount poDiscount(Long poId) {
        return jdbc.sql("SELECT subtotal_vnd, discount_vnd FROM purchase_orders WHERE id = ?").param(poId)
            .query((rs, i) -> new PurchaseDiscount(rs.getLong(1), rs.getLong(2))).single();
    }

    @Transactional
    public SupplierReturnDetail createReturn(AuthPrincipal p, SupplierReturnRequest r, String ip) {
        if (r == null || r.purchaseOrderId() == null) throw new BusinessRuleException("Chọn phiếu nhập cần trả");
        ReturnSource src = returnSource(p, r.purchaseOrderId());
        if (r.lines() == null || r.lines().stream().noneMatch(l -> l.quantity() != null && l.quantity() > 0)) {
            throw new BusinessRuleException("Nhập số lượng trả cho ít nhất 1 sản phẩm");
        }
        Map<Long, ReturnableLine> byId = new HashMap<>();
        src.lines().forEach(l -> byId.put(l.poLineId(), l));
        var po = jdbc.sql("SELECT supplier_id, warehouse_id FROM purchase_orders WHERE id = ?").param(r.purchaseOrderId())
            .query((rs, i) -> new long[] { rs.getLong(1), rs.getLong(2) }).single();
        long total = 0;
        Set<Long> seen = new HashSet<>();
        for (ReturnLineInput in : r.lines()) {
            if (in.quantity() == null || in.quantity() <= 0) continue;
            ReturnableLine l = byId.get(in.poLineId());
            if (l == null || !seen.add(in.poLineId())) throw new BusinessRuleException("Dòng hàng không thuộc phiếu nhập");
            int left = l.purchased() - l.returned();
            if (in.quantity() > left) throw new BusinessRuleException(l.sku() + ": chỉ còn trả được " + left);
            if (in.quantity() > l.onHand()) throw new BusinessRuleException(l.sku() + ": tồn khả dụng chỉ còn " + l.onHand());
            total += l.unitCostVnd() * in.quantity();
        }
        String reason = clip(r.reason(), 500);
        String code = nextCode("TH", "supplier_returns");
        Long id = jdbc.sql("""
            INSERT INTO supplier_returns (code, purchase_order_id, supplier_id, warehouse_id, total_vnd, reason, created_by)
            VALUES (?,?,?,?,?,?,?) RETURNING id""").params(code, r.purchaseOrderId(), po[0], po[1], total, reason, p.id()).query(Long.class).single();
        for (ReturnLineInput in : r.lines()) {
            if (in.quantity() == null || in.quantity() <= 0) continue;
            ReturnableLine l = byId.get(in.poLineId());
            jdbc.sql("""
                INSERT INTO supplier_return_lines (supplier_return_id, po_line_id, variant_id, quantity, unit_cost_vnd, line_total_vnd, lot_code)
                VALUES (?,?,?,?,?,?,?)""").params(id, l.poLineId(), l.variantId(), in.quantity(), l.unitCostVnd(), l.unitCostVnd() * in.quantity(),
                    l.lotCode()).update();
            inventory.recordMovement(p, new RecordMovementCommand(po[1], l.variantId(), MovementType.SUPPLIER_RETURN, -in.quantity(),
                "SUPPLIER_RETURN", code, "Trả hàng nhập " + code + " (phiếu " + src.code() + ")", l.lotCode(), null), ip);
        }
        audit.record("STAFF", p.id(), null, "SUPPLIER_RETURN_CREATE", "SUPPLIER_RETURN", String.valueOf(id), null,
            Map.of("code", code, "totalVnd", total, "purchaseOrder", src.code()), ip);
        if (r.refundVnd() != null && r.refundVnd() > 0) {
            refund(p, id, new RefundRequest(r.refundVnd(), r.refundMethod() == null ? "CASH" : r.refundMethod(), null, "Hoàn tiền khi trả hàng"), ip);
        }
        return returnDetail(p, id);
    }

    @Transactional
    public SupplierReturnDetail refund(AuthPrincipal p, Long id, RefundRequest r, String ip) {
        SupplierReturnDetail d = returnDetail(p, id);
        long amount = r == null || r.amountVnd() == null ? 0 : r.amountVnd();
        String method = r == null || r.method() == null ? "" : r.method().trim().toUpperCase(Locale.ROOT);
        if (amount <= 0) throw new BusinessRuleException("Số tiền phải lớn hơn 0");
        if (!PAY_METHODS.contains(method)) throw new BusinessRuleException("Hình thức nhận tiền không hợp lệ");
        long left = d.summary().totalVnd() - d.summary().refundedVnd();
        if (amount > left) throw new BusinessRuleException("Số tiền vượt giá trị hàng trả còn chưa hoàn (" + left + "đ)");
        jdbc.sql("INSERT INTO supplier_refunds (supplier_return_id, amount_vnd, method, reference, note, created_by) VALUES (?,?,?,?,?,?)")
            .params(id, amount, method, clip(r.reference(), 120), clip(r.note(), 500), p.id()).update();
        audit.record("STAFF", p.id(), null, "SUPPLIER_REFUND", "SUPPLIER_RETURN", String.valueOf(id), null, Map.of("amountVnd", amount, "method", method), ip);
        return returnDetail(p, id);
    }

    private static final String RETURN_COLS = """
        SELECT sr.id, sr.code, sr.purchase_order_id, po.code AS po_code, sr.supplier_id, s.name AS supplier_name, w.name AS wh_name, sr.total_vnd,
               COALESCE((SELECT SUM(amount_vnd) FROM supplier_refunds WHERE supplier_return_id = sr.id), 0) AS refunded,
               COALESCE((SELECT SUM(quantity) FROM supplier_return_lines WHERE supplier_return_id = sr.id), 0) AS items, sr.created_at,
               sr.reason, cb.full_name AS created_by_name, w.branch_id
        FROM supplier_returns sr JOIN purchase_orders po ON po.id = sr.purchase_order_id JOIN suppliers s ON s.id = sr.supplier_id
        JOIN warehouses w ON w.id = sr.warehouse_id LEFT JOIN staff_users cb ON cb.id = sr.created_by""";

    private static SupplierReturnSummary returnSummary(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new SupplierReturnSummary(rs.getLong("id"), rs.getString("code"), rs.getLong("purchase_order_id"), rs.getString("po_code"),
            rs.getLong("supplier_id"), rs.getString("supplier_name"), rs.getString("wh_name"), rs.getLong("total_vnd"), rs.getLong("refunded"),
            rs.getInt("items"), rs.getTimestamp("created_at").toInstant());
    }

    public PageResponse<SupplierReturnSummary> returns(AuthPrincipal p, String q, Long supplierId, int page, int size) {
        int sz = Math.min(Math.max(size, 1), 100);
        int pg = Math.max(page, 0);
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        String where = """
             WHERE (CAST(:like AS TEXT) IS NULL OR lower(sr.code) LIKE :like OR lower(po.code) LIKE :like OR lower(s.name) LIKE :like)
               AND (CAST(:sup AS BIGINT) IS NULL OR sr.supplier_id = :sup) AND (:all OR w.branch_id IN (:branches))""";
        List<Long> branches = p.branchIds() == null || p.branchIds().isEmpty() ? List.of(-1L) : List.copyOf(p.branchIds());
        long total = jdbc.sql("SELECT count(*) FROM (" + RETURN_COLS + " " + where + ") x")
            .param("like", like).param("sup", supplierId).param("all", p.isSuperAdmin()).param("branches", branches).query(Long.class).single();
        List<SupplierReturnSummary> items = jdbc.sql(RETURN_COLS + " " + where + " ORDER BY sr.id DESC LIMIT :lim OFFSET :off")
            .param("like", like).param("sup", supplierId).param("all", p.isSuperAdmin()).param("branches", branches)
            .param("lim", sz).param("off", pg * sz).query((rs, i) -> returnSummary(rs)).list();
        return new PageResponse<>(items, pg, sz, total, (int) Math.ceil((double) total / sz));
    }

    public SupplierReturnDetail returnDetail(AuthPrincipal p, Long id) {
        var head = jdbc.sql(RETURN_COLS + " WHERE sr.id = :id").param("id", id)
            .query((rs, i) -> new Object[] { returnSummary(rs), rs.getString("reason"), rs.getString("created_by_name"), rs.getLong("branch_id") })
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu trả hàng nhập"));
        if (!p.hasBranchAccess((Long) head[3])) throw new ForbiddenException("Bạn không có quyền với kho này");
        List<SupplierReturnLine> lines = jdbc.sql("""
            SELECT l.variant_id, v.sku, pr.name, concat_ws(' · ', v.size_label, v.color_label, v.thickness_label, v.material_label),
                   l.quantity, l.unit_cost_vnd, l.line_total_vnd, l.lot_code
            FROM supplier_return_lines l JOIN product_variants v ON v.id = l.variant_id JOIN products pr ON pr.id = v.product_id
            WHERE l.supplier_return_id = ? ORDER BY l.id""").param(id)
            .query((rs, i) -> new SupplierReturnLine(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5),
                rs.getLong(6), rs.getLong(7), rs.getString(8))).list();
        List<SupplierRefund> refunds = jdbc.sql("""
            SELECT rf.id, rf.amount_vnd, rf.method, rf.reference, rf.note, rf.received_at, s.full_name
            FROM supplier_refunds rf LEFT JOIN staff_users s ON s.id = rf.created_by WHERE rf.supplier_return_id = ? ORDER BY rf.id""")
            .param(id).query((rs, i) -> new SupplierRefund(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getTimestamp(6).toInstant(), rs.getString(7))).list();
        return new SupplierReturnDetail((SupplierReturnSummary) head[0], (String) head[1], (String) head[2], lines, refunds);
    }

    // =============== chuyển kho ===============

    public record TransferLineInput(Long variantId, Integer quantity) {}
    public record TransferRequest(Long fromWarehouseId, Long toWarehouseId, List<TransferLineInput> lines, String note) {}
    public record TransferSummary(Long id, String code, Long fromWarehouseId, String fromName, Long toWarehouseId, String toName, String status,
                                  int itemCount, Instant createdAt, Instant shippedAt, Instant receivedAt) {}
    public record TransferLine(Long variantId, String sku, String productName, String variantLabel, int quantity, int availableAtSource) {}
    public record TransferDetail(TransferSummary summary, String note, String createdByName, List<TransferLine> lines) {}

    private static final String TRANSFER_COLS = """
        SELECT t.id, t.code, t.from_warehouse_id, wf.name AS from_name, t.to_warehouse_id, wt.name AS to_name, t.status,
               COALESCE((SELECT SUM(quantity) FROM stock_transfer_lines WHERE transfer_id = t.id), 0) AS items,
               t.created_at, t.shipped_at, t.received_at, t.note, cb.full_name AS created_by_name, wf.branch_id AS from_branch, wt.branch_id AS to_branch
        FROM stock_transfers t JOIN warehouses wf ON wf.id = t.from_warehouse_id JOIN warehouses wt ON wt.id = t.to_warehouse_id
        LEFT JOIN staff_users cb ON cb.id = t.created_by""";

    private static TransferSummary transferSummary(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new TransferSummary(rs.getLong("id"), rs.getString("code"), rs.getLong("from_warehouse_id"), rs.getString("from_name"),
            rs.getLong("to_warehouse_id"), rs.getString("to_name"), rs.getString("status"), rs.getInt("items"),
            rs.getTimestamp("created_at").toInstant(), ts(rs.getTimestamp("shipped_at")), ts(rs.getTimestamp("received_at")));
    }

    public PageResponse<TransferSummary> transfers(AuthPrincipal p, String status, String q, int page, int size) {
        int sz = Math.min(Math.max(size, 1), 100);
        int pg = Math.max(page, 0);
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        String st = status == null || status.isBlank() ? null : status.trim().toUpperCase(Locale.ROOT);
        String where = """
             WHERE (CAST(:st AS TEXT) IS NULL OR t.status = :st) AND (CAST(:like AS TEXT) IS NULL OR lower(t.code) LIKE :like)
               AND (:all OR wf.branch_id IN (:branches) OR wt.branch_id IN (:branches))""";
        List<Long> branches = p.branchIds() == null || p.branchIds().isEmpty() ? List.of(-1L) : List.copyOf(p.branchIds());
        long total = jdbc.sql("SELECT count(*) FROM (" + TRANSFER_COLS + " " + where + ") x")
            .param("st", st).param("like", like).param("all", p.isSuperAdmin()).param("branches", branches).query(Long.class).single();
        List<TransferSummary> items = jdbc.sql(TRANSFER_COLS + " " + where + " ORDER BY t.id DESC LIMIT :lim OFFSET :off")
            .param("st", st).param("like", like).param("all", p.isSuperAdmin()).param("branches", branches)
            .param("lim", sz).param("off", pg * sz).query((rs, i) -> transferSummary(rs)).list();
        return new PageResponse<>(items, pg, sz, total, (int) Math.ceil((double) total / sz));
    }

    public TransferDetail transfer(AuthPrincipal p, Long id) {
        var head = jdbc.sql(TRANSFER_COLS + " WHERE t.id = :id").param("id", id)
            .query((rs, i) -> new Object[] { transferSummary(rs), rs.getString("note"), rs.getString("created_by_name"), rs.getLong("from_branch"),
                rs.getLong("to_branch") })
            .optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu chuyển kho"));
        if (!p.hasBranchAccess((Long) head[3]) && !p.hasBranchAccess((Long) head[4])) throw new ForbiddenException("Bạn không có quyền với phiếu này");
        TransferSummary s = (TransferSummary) head[0];
        List<TransferLine> lines = jdbc.sql("""
            SELECT l.variant_id, v.sku, pr.name, concat_ws(' · ', v.size_label, v.color_label, v.thickness_label, v.material_label), l.quantity,
                   COALESCE((SELECT b.on_hand - b.reserved FROM inventory_balances b WHERE b.warehouse_id = :wh AND b.variant_id = l.variant_id), 0)
            FROM stock_transfer_lines l JOIN product_variants v ON v.id = l.variant_id JOIN products pr ON pr.id = v.product_id
            WHERE l.transfer_id = :id ORDER BY l.id""").param("wh", s.fromWarehouseId()).param("id", id)
            .query((rs, i) -> new TransferLine(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5), rs.getInt(6))).list();
        return new TransferDetail(s, (String) head[1], (String) head[2], lines);
    }

    @Transactional
    public TransferDetail createTransfer(AuthPrincipal p, TransferRequest r, boolean shipNow, String ip) {
        validateTransfer(p, r);
        String code = nextCode("CK", "stock_transfers");
        Long id = jdbc.sql("INSERT INTO stock_transfers (code, from_warehouse_id, to_warehouse_id, note, created_by) VALUES (?,?,?,?,?) RETURNING id")
            .params(code, r.fromWarehouseId(), r.toWarehouseId(), clip(r.note(), 1000), p.id()).query(Long.class).single();
        insertTransferLines(id, r.lines());
        audit.record("STAFF", p.id(), null, "TRANSFER_CREATE", "STOCK_TRANSFER", String.valueOf(id), null, Map.of("code", code), ip);
        return shipNow ? ship(p, id, ip) : transfer(p, id);
    }

    @Transactional
    public TransferDetail updateTransfer(AuthPrincipal p, Long id, TransferRequest r, String ip) {
        TransferDetail d = transfer(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Chỉ sửa được phiếu nháp");
        validateTransfer(p, r);
        jdbc.sql("UPDATE stock_transfers SET from_warehouse_id=?, to_warehouse_id=?, note=?, updated_at=now() WHERE id=?")
            .params(r.fromWarehouseId(), r.toWarehouseId(), clip(r.note(), 1000), id).update();
        jdbc.sql("DELETE FROM stock_transfer_lines WHERE transfer_id = ?").param(id).update();
        insertTransferLines(id, r.lines());
        audit.record("STAFF", p.id(), null, "TRANSFER_UPDATE", "STOCK_TRANSFER", String.valueOf(id), null, null, ip);
        return transfer(p, id);
    }

    /** Xuất hàng khỏi kho nguồn: phiếu chuyển sang Đang chuyển. */
    @Transactional
    public TransferDetail ship(AuthPrincipal p, Long id, String ip) {
        TransferDetail d = transfer(p, id);
        if (!"DRAFT".equals(d.summary().status())) throw new BusinessRuleException("Phiếu không ở trạng thái nháp");
        for (TransferLine l : d.lines()) {
            if (l.quantity() > l.availableAtSource()) throw new BusinessRuleException(l.sku() + ": kho nguồn chỉ còn " + l.availableAtSource());
            inventory.recordMovement(p, new RecordMovementCommand(d.summary().fromWarehouseId(), l.variantId(), MovementType.TRANSFER_OUT,
                -l.quantity(), "STOCK_TRANSFER", d.summary().code(), "Chuyển kho " + d.summary().code() + " đến " + d.summary().toName()), ip);
        }
        jdbc.sql("UPDATE stock_transfers SET status='SHIPPING', shipped_at=now(), updated_at=now() WHERE id=?").param(id).update();
        audit.record("STAFF", p.id(), null, "TRANSFER_SHIP", "STOCK_TRANSFER", String.valueOf(id), null, null, ip);
        return transfer(p, id);
    }

    /** Kho đích nhận hàng. */
    @Transactional
    public TransferDetail receive(AuthPrincipal p, Long id, String ip) {
        TransferDetail d = transfer(p, id);
        if (!"SHIPPING".equals(d.summary().status())) throw new BusinessRuleException("Phiếu chưa xuất kho hoặc đã nhận");
        for (TransferLine l : d.lines()) {
            inventory.recordMovement(p, new RecordMovementCommand(d.summary().toWarehouseId(), l.variantId(), MovementType.TRANSFER_IN,
                l.quantity(), "STOCK_TRANSFER", d.summary().code(), "Nhận chuyển kho " + d.summary().code() + " từ " + d.summary().fromName()), ip);
        }
        jdbc.sql("UPDATE stock_transfers SET status='RECEIVED', received_at=now(), updated_at=now() WHERE id=?").param(id).update();
        audit.record("STAFF", p.id(), null, "TRANSFER_RECEIVE", "STOCK_TRANSFER", String.valueOf(id), null, null, ip);
        return transfer(p, id);
    }

    @Transactional
    public TransferDetail cancel(AuthPrincipal p, Long id, String ip) {
        TransferDetail d = transfer(p, id);
        String st = d.summary().status();
        if ("RECEIVED".equals(st) || "CANCELLED".equals(st)) throw new BusinessRuleException("Phiếu đã hoàn tất hoặc đã hủy");
        if ("SHIPPING".equals(st)) {
            for (TransferLine l : d.lines()) {
                inventory.recordMovement(p, new RecordMovementCommand(d.summary().fromWarehouseId(), l.variantId(), MovementType.TRANSFER_IN,
                    l.quantity(), "STOCK_TRANSFER", d.summary().code(), "Hủy chuyển kho " + d.summary().code() + ", trả hàng về kho"), ip);
            }
        }
        jdbc.sql("UPDATE stock_transfers SET status='CANCELLED', cancelled_at=now(), updated_at=now() WHERE id=?").param(id).update();
        audit.record("STAFF", p.id(), null, "TRANSFER_CANCEL", "STOCK_TRANSFER", String.valueOf(id), Map.of("status", st), null, ip);
        return transfer(p, id);
    }

    private void validateTransfer(AuthPrincipal p, TransferRequest r) {
        if (r == null || r.fromWarehouseId() == null || r.toWarehouseId() == null) throw new BusinessRuleException("Chọn kho chuyển và kho nhận");
        if (r.fromWarehouseId().equals(r.toWarehouseId())) throw new BusinessRuleException("Kho chuyển và kho nhận phải khác nhau");
        for (Long wh : List.of(r.fromWarehouseId(), r.toWarehouseId())) {
            Long branch = jdbc.sql("SELECT branch_id FROM warehouses WHERE id = ? AND is_active").param(wh).query(Long.class).optional()
                .orElseThrow(() -> new BusinessRuleException("Kho không hợp lệ hoặc đã ngừng dùng"));
            if (wh.equals(r.fromWarehouseId()) && !p.hasBranchAccess(branch)) throw new ForbiddenException("Bạn không có quyền xuất hàng từ kho này");
        }
        if (r.lines() == null || r.lines().isEmpty()) throw new BusinessRuleException("Thêm ít nhất 1 sản phẩm");
        if (r.lines().size() > 300) throw new BusinessRuleException("Tối đa 300 dòng mỗi phiếu");
        Set<Long> seen = new HashSet<>();
        for (TransferLineInput l : r.lines()) {
            if (l == null || l.variantId() == null || l.quantity() == null || l.quantity() <= 0 || l.quantity() > 100000) {
                throw new BusinessRuleException("Số lượng chuyển phải từ 1 đến 100.000");
            }
            if (!seen.add(l.variantId())) throw new BusinessRuleException("Sản phẩm bị trùng dòng");
        }
    }

    private void insertTransferLines(Long id, List<TransferLineInput> lines) {
        for (TransferLineInput l : lines) {
            jdbc.sql("INSERT INTO stock_transfer_lines (transfer_id, variant_id, quantity) VALUES (?,?,?)").params(id, l.variantId(), l.quantity()).update();
        }
    }

    // =============== vị trí lưu kho ===============

    public record LocationItem(Long variantId, String sku, String productName, String variantLabel, int onHand) {}
    public record Location(Long id, Long warehouseId, String code, String name, String note, boolean active, List<LocationItem> items) {}
    public record LocationRequest(Long warehouseId, String code, String name, String note, Boolean active) {}

    public List<Location> locations(AuthPrincipal p, Long warehouseId, String q) {
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        List<Location> base = jdbc.sql("""
            SELECT l.id, l.warehouse_id, l.code, l.name, l.note, l.is_active FROM storage_locations l
            WHERE (CAST(:wh AS BIGINT) IS NULL OR l.warehouse_id = :wh)
              AND (CAST(:like AS TEXT) IS NULL OR lower(l.code) LIKE :like OR lower(coalesce(l.name, '')) LIKE :like
                   OR EXISTS (SELECT 1 FROM storage_location_items i JOIN product_variants v ON v.id = i.variant_id JOIN products pr ON pr.id = v.product_id
                              WHERE i.location_id = l.id AND (lower(v.sku) LIKE :like OR lower(pr.name) LIKE :like OR v.barcode = :raw)))
            ORDER BY l.is_active DESC, l.code LIMIT 500""")
            .param("wh", warehouseId).param("like", like).param("raw", q == null ? "" : q.trim())
            .query((rs, i) -> new Location(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getBoolean(6), List.of()))
            .list();
        if (base.isEmpty()) return base;
        Map<Long, List<LocationItem>> items = new HashMap<>();
        jdbc.sql("""
            SELECT i.location_id, v.id, v.sku, pr.name, concat_ws(' · ', v.size_label, v.color_label, v.thickness_label, v.material_label),
                   COALESCE((SELECT b.on_hand FROM inventory_balances b WHERE b.warehouse_id = l.warehouse_id AND b.variant_id = v.id), 0)
            FROM storage_location_items i JOIN storage_locations l ON l.id = i.location_id
            JOIN product_variants v ON v.id = i.variant_id JOIN products pr ON pr.id = v.product_id
            WHERE i.location_id IN (:ids) ORDER BY pr.name, v.sku""")
            .param("ids", base.stream().map(Location::id).toList())
            .query((rs, i) -> items.computeIfAbsent(rs.getLong(1), k -> new java.util.ArrayList<>())
                .add(new LocationItem(rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getInt(6)))).list();
        return base.stream().map(l -> new Location(l.id(), l.warehouseId(), l.code(), l.name(), l.note(), l.active(), items.getOrDefault(l.id(), List.of()))).toList();
    }

    @Transactional
    public Location saveLocation(AuthPrincipal p, Long id, LocationRequest r, String ip) {
        String code = clip(r.code(), 40);
        if (code == null) throw new BusinessRuleException("Nhập mã vị trí (VD: A1-01)");
        code = code.toUpperCase(Locale.ROOT);
        Long wh = r.warehouseId();
        Long branch = wh == null ? null : jdbc.sql("SELECT branch_id FROM warehouses WHERE id = ?").param(wh).query(Long.class).optional().orElse(null);
        if (branch == null) throw new BusinessRuleException("Chọn kho");
        if (!p.hasBranchAccess(branch)) throw new ForbiddenException("Bạn không có quyền với kho này");
        try {
            Long lid;
            if (id == null) {
                lid = jdbc.sql("INSERT INTO storage_locations (warehouse_id, code, name, note, is_active) VALUES (?,?,?,?,?) RETURNING id")
                    .params(wh, code, clip(r.name(), 150), clip(r.note(), 500), r.active() == null || r.active()).query(Long.class).single();
            } else {
                if (jdbc.sql("UPDATE storage_locations SET warehouse_id=?, code=?, name=?, note=?, is_active=? WHERE id=?")
                    .params(wh, code, clip(r.name(), 150), clip(r.note(), 500), r.active() == null || r.active(), id).update() == 0) {
                    throw new ResourceNotFoundException("Không tìm thấy vị trí");
                }
                lid = id;
            }
            audit.record("STAFF", p.id(), branch, id == null ? "LOCATION_CREATE" : "LOCATION_UPDATE", "STORAGE_LOCATION", String.valueOf(lid), null,
                Map.of("code", code), ip);
            return locationById(p, lid);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Kho đã có vị trí " + code);
        }
    }

    private Location locationById(AuthPrincipal p, Long id) {
        Long wh = jdbc.sql("SELECT warehouse_id FROM storage_locations WHERE id = ?").param(id).query(Long.class).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vị trí"));
        return locations(p, wh, null).stream().filter(l -> l.id().equals(id)).findFirst().orElseThrow();
    }

    @Transactional
    public void deleteLocation(AuthPrincipal p, Long id, String ip) {
        Location l = locationById(p, id);
        jdbc.sql("DELETE FROM storage_locations WHERE id = ?").param(id).update();
        audit.record("STAFF", p.id(), null, "LOCATION_DELETE", "STORAGE_LOCATION", String.valueOf(id), Map.of("code", l.code()), null, ip);
    }

    @Transactional
    public Location setLocationItem(AuthPrincipal p, Long id, Long variantId, boolean add, String ip) {
        locationById(p, id);
        if (variantId == null || jdbc.sql("SELECT count(*) FROM product_variants WHERE id = ?").param(variantId).query(Integer.class).single() == 0) {
            throw new BusinessRuleException("Sản phẩm không tồn tại");
        }
        if (add) {
            jdbc.sql("INSERT INTO storage_location_items (location_id, variant_id) VALUES (?, ?) ON CONFLICT DO NOTHING").params(id, variantId).update();
        } else {
            jdbc.sql("DELETE FROM storage_location_items WHERE location_id = ? AND variant_id = ?").params(id, variantId).update();
        }
        return locationById(p, id);
    }

    /** variantId → các mã vị trí trong kho (để in phiếu soạn hàng / xem nhanh). */
    public Map<Long, List<String>> locationCodes(Long warehouseId, List<Long> variantIds) {
        Map<Long, List<String>> out = new HashMap<>();
        if (variantIds == null || variantIds.isEmpty()) return out;
        jdbc.sql("""
            SELECT i.variant_id, l.code FROM storage_location_items i JOIN storage_locations l ON l.id = i.location_id
            WHERE l.is_active AND (CAST(:wh AS BIGINT) IS NULL OR l.warehouse_id = :wh) AND i.variant_id IN (:ids) ORDER BY l.code""")
            .param("wh", warehouseId).param("ids", variantIds)
            .query((rs, i) -> out.computeIfAbsent(rs.getLong(1), k -> new java.util.ArrayList<>()).add(rs.getString(2))).list();
        return out;
    }

    // =============== helpers ===============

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

    private static String clip(String s, int max) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static Instant ts(java.sql.Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
