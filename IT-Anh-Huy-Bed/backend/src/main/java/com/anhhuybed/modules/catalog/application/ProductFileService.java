package com.anhhuybed.modules.catalog.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.xlsx.SimpleXlsx;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.catalog.application.CatalogDtos.CategoryUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.ProductUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.VariantUpsertRequest;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sapo-style product file: export every variant to Excel, import new/changed products from the same layout.
 * Rows are matched by SKU (update) — rows with an unknown or empty SKU create a variant, under the product with the same
 * name (created when missing). Stock is never imported: use purchase orders or stocktakes for quantities.
 * Import is checked first (preview) and applied all-or-nothing.
 */
@Service
public class ProductFileService {

    public static final List<String> HEADERS = List.of(
        "Tên sản phẩm", "Danh mục", "Thương hiệu", "Trạng thái", "Bảo hành (tháng)", "SKU", "Mã vạch",
        "Kích thước", "Màu", "Độ dày", "Chất liệu", "Giá bán", "Giá so sánh", "Giá vốn", "Khối lượng (g)", "Đang bán", "Tồn kho");
    private static final int[] WIDTHS = {34, 18, 14, 12, 10, 24, 16, 12, 12, 10, 16, 14, 14, 14, 12, 10, 10};
    private static final Map<String, String> STATUS_IN = Map.of(
        "đang bán", "ACTIVE", "dang ban", "ACTIVE", "active", "ACTIVE", "nháp", "DRAFT", "nhap", "DRAFT", "draft", "DRAFT",
        "ngừng bán", "ARCHIVED", "ngung ban", "ARCHIVED", "archived", "ARCHIVED");
    private static final Map<String, String> STATUS_OUT = Map.of("ACTIVE", "Đang bán", "DRAFT", "Nháp", "ARCHIVED", "Ngừng bán");

    public record FileDto(String fileName, String base64) {}
    public record RowResult(int row, String action, String sku, String name, String message) {}
    public record ImportResult(boolean applied, int total, int createProducts, int createVariants, int updates, int unchanged,
                               int errors, List<RowResult> rows) {}
    public record LabelItem(Long variantId, String productName, String sku, String barcode, String sizeLabel, String colorLabel,
                            String thicknessLabel, long priceVnd) {}

    private final JdbcClient jdbc;
    private final CatalogService catalog;
    private final AuditLogService audit;

    public ProductFileService(JdbcClient jdbc, CatalogService catalog, AuditLogService audit) {
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.audit = audit;
    }

    // ------------------------------------------------------------------ export

    @Transactional(readOnly = true)
    public FileDto export(boolean includeArchived) {
        List<List<Object>> rows = new ArrayList<>();
        rows.add(new ArrayList<>(HEADERS));
        final boolean showCost = com.anhhuybed.common.security.CurrentStaff.canSeeCost();
        jdbc.sql("""
            SELECT p.name, c.name, p.brand, p.status, p.warranty_months, v.sku, v.barcode, v.size_label, v.color_label,
                   v.thickness_label, v.material_label, v.price_vnd, v.compare_at_vnd, v.cost_vnd, v.weight_grams, v.is_active,
                   COALESCE((SELECT SUM(b.on_hand) FROM inventory_balances b WHERE b.variant_id = v.id), 0)
            FROM product_variants v JOIN products p ON p.id = v.product_id JOIN categories c ON c.id = p.category_id
            WHERE (:all OR p.status <> 'ARCHIVED') ORDER BY p.name, v.id""")
            .param("all", includeArchived)
            .query((rs, i) -> rows.add(new ArrayList<>(java.util.Arrays.asList(
                rs.getString(1), rs.getString(2), rs.getString(3), STATUS_OUT.getOrDefault(rs.getString(4), rs.getString(4)),
                rs.getInt(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9), rs.getString(10), rs.getString(11),
                rs.getLong(12), rs.getObject(13) == null ? null : rs.getLong(13), showCost ? rs.getLong(14) : null,
                rs.getObject(15) == null ? null : rs.getInt(15), rs.getBoolean(16) ? "Có" : "Không", rs.getLong(17)))))
            .list();
        String name = "san-pham_" + LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")) + ".xlsx";
        return new FileDto(name, Base64.getEncoder().encodeToString(SimpleXlsx.write("San pham", rows, WIDTHS)));
    }

    public FileDto template() {
        List<List<Object>> rows = new ArrayList<>();
        rows.add(new ArrayList<>(HEADERS));
        rows.add(new ArrayList<>(java.util.Arrays.asList("Nệm foam mẫu (xóa dòng này)", "Nệm", "Ánh Huy", "Đang bán", 120, "", "",
            "1m6x2m", "Xám nhạt", "15cm", "Cao su", 11000000L, 12500000L, 6500000L, 25000, "Có", null)));
        rows.add(new ArrayList<>(java.util.Arrays.asList("Nệm foam mẫu (xóa dòng này)", "Nệm", "Ánh Huy", "Đang bán", 120, "", "",
            "1m8x2m", "Xám nhạt", "15cm", "Cao su", 12500000L, null, 7400000L, 28000, "Có", null)));
        rows.add(new ArrayList<>(java.util.Arrays.asList("Gối cao su mẫu (xóa dòng này)", "Gối", "", "Đang bán", 12, "", "",
            "", "Trắng", "", "Cao su", 450000L, null, 200000L, 1200, "Có", null)));
        return new FileDto("mau-nhap-san-pham.xlsx", Base64.getEncoder().encodeToString(SimpleXlsx.write("San pham", rows, WIDTHS)));
    }

    // ------------------------------------------------------------------ import

    private record Row(int line, String name, String category, String brand, String status, Integer warranty, String sku,
                       String barcode, String size, String color, String thickness, String material, Long price, Long compareAt,
                       Long cost, Integer weight, Boolean active) {}

    private record Existing(Long variantId, Long productId, String productName, Long categoryId, String brand, String status,
                            int warranty, String barcode, String size, String color, String thickness, String material,
                            long price, Long compareAt, long cost, Integer weight, boolean active) {}

    @Transactional
    public ImportResult importFile(AuthPrincipal p, byte[] data, String fileName, boolean apply, String ip) {
        if (data == null || data.length == 0) throw new BusinessRuleException("Chọn file Excel (.xlsx) hoặc CSV");
        List<List<String>> raw;
        try {
            raw = SimpleXlsx.read(data, fileName);
        } catch (IllegalArgumentException e) {
            throw new BusinessRuleException(e.getMessage());
        }
        if (raw.isEmpty()) throw new BusinessRuleException("File trống");
        Map<String, Integer> col = headerIndex(raw.get(0));
        for (String required : List.of("tên sản phẩm", "giá bán")) {
            if (!col.containsKey(required)) throw new BusinessRuleException("Thiếu cột “" + required + "”. Hãy dùng file mẫu.");
        }
        if (raw.size() > 5001) throw new BusinessRuleException("Tối đa 5.000 dòng mỗi lần nhập");

        List<RowResult> results = new ArrayList<>();
        List<Row> rows = new ArrayList<>();
        for (int i = 1; i < raw.size(); i++) {
            List<String> r = raw.get(i);
            if (r.stream().allMatch(s -> s == null || s.isBlank())) continue;
            try {
                rows.add(parse(i + 1, r, col));
            } catch (BusinessRuleException e) {
                results.add(new RowResult(i + 1, "ERROR", cell(r, col, "sku"), cell(r, col, "tên sản phẩm"), e.getMessage()));
            }
        }

        Map<String, Long> categories = new HashMap<>();
        jdbc.sql("SELECT id, name FROM categories").query((rs, i) -> categories.put(norm(rs.getString(2)), rs.getLong(1))).list();
        Map<String, Long> products = new HashMap<>();
        jdbc.sql("SELECT id, name FROM products WHERE status <> 'ARCHIVED' ORDER BY id DESC")
            .query((rs, i) -> products.putIfAbsent(norm(rs.getString(2)), rs.getLong(1))).list();
        Set<String> seenSku = new HashSet<>();
        Set<String> seenBarcode = new HashSet<>();
        Set<String> newProducts = new HashSet<>();
        int cp = 0, cv = 0, up = 0, same = 0;
        List<Runnable> work = new ArrayList<>();

        for (Row r : rows) {
            try {
                if (r.sku() != null && !seenSku.add(r.sku())) throw new BusinessRuleException("SKU bị trùng trong file");
                if (r.barcode() != null && !seenBarcode.add(r.barcode())) throw new BusinessRuleException("Mã vạch bị trùng trong file");
                Existing ex = r.sku() == null ? null : existing(r.sku());
                if (r.barcode() != null) {
                    Long owner = jdbc.sql("SELECT id FROM product_variants WHERE barcode = ?").param(r.barcode()).query(Long.class).optional().orElse(null);
                    if (owner != null && (ex == null || !owner.equals(ex.variantId()))) throw new BusinessRuleException("Mã vạch " + r.barcode() + " đã thuộc sản phẩm khác");
                }
                Long categoryId = r.category() == null ? null : categories.get(norm(r.category()));
                boolean newCategory = r.category() != null && categoryId == null;
                if (ex != null) {
                    Map<String, Object[]> diff = diff(r, ex, categoryId, newCategory);
                    if (diff.isEmpty()) { same++; results.add(new RowResult(r.line(), "UNCHANGED", r.sku(), r.name(), "Không đổi")); continue; }
                    up++;
                    results.add(new RowResult(r.line(), "UPDATE", r.sku(), r.name(), "Cập nhật: " + String.join(", ", diff.keySet())));
                    work.add(() -> applyUpdate(p, r, ex, ip));
                } else {
                    if (r.price() == null) throw new BusinessRuleException("Sản phẩm mới cần Giá bán");
                    String key = norm(r.name());
                    boolean createProduct = !products.containsKey(key) && newProducts.add(key);
                    boolean productPending = !products.containsKey(key);
                    if (createProduct && r.category() == null) throw new BusinessRuleException("Sản phẩm mới cần cột Danh mục");
                    if (createProduct) cp++;
                    cv++;
                    results.add(new RowResult(r.line(), createProduct ? "CREATE_PRODUCT" : "CREATE_VARIANT", r.sku(), r.name(),
                        (createProduct ? "Tạo sản phẩm mới" : productPending ? "Thêm phiên bản (sản phẩm mới ở dòng trên)" : "Thêm phiên bản")
                            + (newCategory ? " · tạo danh mục “" + r.category() + "”" : "")
                            + (r.sku() == null ? " · SKU tự sinh" : "") + (r.barcode() == null ? " · mã vạch tự sinh" : "")));
                    work.add(() -> applyCreate(p, r, ip));
                }
            } catch (BusinessRuleException e) {
                results.add(new RowResult(r.line(), "ERROR", r.sku(), r.name(), e.getMessage()));
            }
        }
        results.sort(java.util.Comparator.comparingInt(RowResult::row));
        int errors = (int) results.stream().filter(x -> x.action().equals("ERROR")).count();
        boolean doApply = apply && errors == 0;
        if (apply && errors > 0) throw new BusinessRuleException("File còn " + errors + " dòng lỗi, hãy sửa rồi nhập lại");
        if (doApply) {
            work.forEach(Runnable::run);
            audit.record("STAFF", p.id(), null, "PRODUCT_IMPORT", "PRODUCT", null, null,
                Map.of("file", fileName == null ? "" : fileName, "createProducts", cp, "createVariants", cv, "updates", up), ip);
        }
        return new ImportResult(doApply, rows.size() + (int) results.stream().filter(x -> x.action().equals("ERROR") && rows.stream().noneMatch(r -> r.line() == x.row())).count(),
            cp, cv, up, same, errors, results);
    }

    private void applyCreate(AuthPrincipal p, Row r, String ip) {
        Long categoryId = categoryFor(p, r.category(), ip);
        Long productId = jdbc.sql("SELECT id FROM products WHERE lower(name) = lower(?) AND status <> 'ARCHIVED' ORDER BY id DESC LIMIT 1")
            .param(r.name()).query(Long.class).optional().orElse(null);
        if (productId == null) {
            String slug = uniqueSlug("products", slugify(r.name()));
            productId = catalog.createProduct(p, new ProductUpsertRequest(categoryId, r.name(), slug, r.brand(), null, null, Map.of(), List.of(),
                r.status() == null ? "ACTIVE" : r.status(), 10, r.warranty() == null ? 0 : r.warranty()), ip).id();
        }
        catalog.createVariant(p, productId, new VariantUpsertRequest(r.sku(), r.barcode(), r.size(), r.color(), r.price(), r.compareAt(),
            r.cost() == null ? 0 : r.cost(), null, r.weight(), r.active() == null ? Boolean.TRUE : r.active(), r.thickness(), r.material()), ip);
    }

    private void applyUpdate(AuthPrincipal p, Row r, Existing ex, String ip) {
        Long categoryId = r.category() == null ? ex.categoryId() : categoryFor(p, r.category(), ip);
        jdbc.sql("""
            UPDATE products SET name = ?, category_id = ?, brand = ?, status = ?, warranty_months = ?, updated_at = now() WHERE id = ?""")
            .params(r.name(), categoryId, r.brand() == null ? ex.brand() : r.brand(), r.status() == null ? ex.status() : r.status(),
                r.warranty() == null ? ex.warranty() : r.warranty(), ex.productId()).update();
        jdbc.sql("""
            UPDATE product_variants SET barcode = ?, size_label = ?, color_label = ?, thickness_label = ?, material_label = ?,
                   price_vnd = ?, compare_at_vnd = ?, cost_vnd = ?, weight_grams = ?, is_active = ?, version = version + 1, updated_at = now()
            WHERE id = ?""")
            .params(r.barcode() == null ? ex.barcode() : r.barcode(), r.size() == null ? ex.size() : r.size(),
                r.color() == null ? ex.color() : r.color(), r.thickness() == null ? ex.thickness() : r.thickness(),
                r.material() == null ? ex.material() : r.material(), r.price() == null ? ex.price() : r.price(),
                r.compareAt() == null ? ex.compareAt() : (r.compareAt() == 0 ? null : r.compareAt()),
                r.cost() == null ? ex.cost() : r.cost(), r.weight() == null ? ex.weight() : r.weight(),
                r.active() == null ? ex.active() : r.active(), ex.variantId()).update();
        audit.record("STAFF", p.id(), null, "VARIANT_UPDATE", "PRODUCT_VARIANT", String.valueOf(ex.variantId()), null,
            Map.of("source", "import", "sku", r.sku()), ip);
    }

    private Map<String, Object[]> diff(Row r, Existing ex, Long categoryId, boolean newCategory) {
        Map<String, Object[]> d = new LinkedHashMap<>();
        if (!r.name().equals(ex.productName())) d.put("tên", null);
        if (newCategory || (categoryId != null && !categoryId.equals(ex.categoryId()))) d.put("danh mục", null);
        cmp(d, "thương hiệu", r.brand(), ex.brand());
        cmp(d, "trạng thái", r.status(), ex.status());
        cmp(d, "bảo hành", r.warranty(), ex.warranty());
        cmp(d, "mã vạch", r.barcode(), ex.barcode());
        cmp(d, "kích thước", r.size(), ex.size());
        cmp(d, "màu", r.color(), ex.color());
        cmp(d, "độ dày", r.thickness(), ex.thickness());
        cmp(d, "chất liệu", r.material(), ex.material());
        cmp(d, "giá bán", r.price(), ex.price());
        if (r.compareAt() != null && !(r.compareAt() == 0 ? ex.compareAt() == null : r.compareAt().equals(ex.compareAt()))) d.put("giá so sánh", null);
        cmp(d, "giá vốn", r.cost(), ex.cost());
        cmp(d, "khối lượng", r.weight(), ex.weight());
        cmp(d, "đang bán", r.active(), ex.active());
        return d;
    }

    private static void cmp(Map<String, Object[]> d, String label, Object v, Object old) {
        if (v != null && !v.equals(old)) d.put(label, null);
    }

    private Existing existing(String sku) {
        return jdbc.sql("""
            SELECT v.id, p.id, p.name, p.category_id, p.brand, p.status, p.warranty_months, v.barcode, v.size_label, v.color_label,
                   v.thickness_label, v.material_label, v.price_vnd, v.compare_at_vnd, v.cost_vnd, v.weight_grams, v.is_active
            FROM product_variants v JOIN products p ON p.id = v.product_id WHERE upper(v.sku) = upper(?)""")
            .param(sku)
            .query((rs, i) -> new Existing(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getLong(4), rs.getString(5), rs.getString(6),
                rs.getInt(7), rs.getString(8), rs.getString(9), rs.getString(10), rs.getString(11), rs.getString(12), rs.getLong(13),
                (Long) rs.getObject(14), rs.getLong(15), (Integer) rs.getObject(16), rs.getBoolean(17)))
            .optional().orElse(null);
    }

    private Long categoryFor(AuthPrincipal p, String name, String ip) {
        Long id = jdbc.sql("SELECT id FROM categories WHERE lower(name) = lower(?) ORDER BY id LIMIT 1").param(name).query(Long.class).optional().orElse(null);
        if (id != null) return id;
        return catalog.createCategory(p, new CategoryUpsertRequest(null, name, uniqueSlug("categories", slugify(name)), 0, true, null, null), ip).getId();
    }

    private Row parse(int line, List<String> r, Map<String, Integer> col) {
        String name = cell(r, col, "tên sản phẩm");
        if (name == null) throw new BusinessRuleException("Thiếu tên sản phẩm");
        if (name.length() > 200) throw new BusinessRuleException("Tên sản phẩm quá dài (tối đa 200 ký tự)");
        String status = cell(r, col, "trạng thái");
        String st = null;
        if (status != null) {
            st = STATUS_IN.get(status.toLowerCase(Locale.ROOT));
            if (st == null) throw new BusinessRuleException("Trạng thái “" + status + "” không hợp lệ (Đang bán / Nháp / Ngừng bán)");
        }
        String sku = cell(r, col, "sku");
        if (sku != null) {
            sku = sku.toUpperCase(Locale.ROOT);
            if (sku.length() > 64 || !sku.matches("[A-Z0-9._/-]+")) throw new BusinessRuleException("SKU chỉ gồm chữ không dấu, số, - _ . /");
        }
        String barcode = cell(r, col, "mã vạch");
        if (barcode != null && (barcode.length() > 64 || !barcode.matches("[A-Za-z0-9-]+"))) throw new BusinessRuleException("Mã vạch không hợp lệ");
        Integer warranty = intCell(r, col, "bảo hành (tháng)", 0, 600);
        Long price = money(r, col, "giá bán");
        Long compare = money(r, col, "giá so sánh");
        Long cost = money(r, col, "giá vốn");
        Integer weight = intCell(r, col, "khối lượng (g)", 0, 1_000_000);
        String activeRaw = cell(r, col, "đang bán");
        Boolean active = null;
        if (activeRaw != null) {
            String a = activeRaw.toLowerCase(Locale.ROOT);
            if (Set.of("có", "co", "x", "1", "true", "yes").contains(a)) active = true;
            else if (Set.of("không", "khong", "0", "false", "no").contains(a)) active = false;
            else throw new BusinessRuleException("Cột Đang bán chỉ nhận Có / Không");
        }
        return new Row(line, name, limit(cell(r, col, "danh mục"), 120), limit(cell(r, col, "thương hiệu"), 100), st, warranty, sku, barcode,
            limit(cell(r, col, "kích thước"), 40), limit(cell(r, col, "màu"), 40), limit(cell(r, col, "độ dày"), 40),
            limit(cell(r, col, "chất liệu"), 80), price, compare, cost, weight, active);
    }

    private static Map<String, Integer> headerIndex(List<String> header) {
        Map<String, Integer> m = new HashMap<>();
        for (int i = 0; i < header.size(); i++) {
            String h = header.get(i) == null ? "" : header.get(i).trim().toLowerCase(Locale.ROOT).replace('*', ' ').trim();
            if (!h.isEmpty()) m.putIfAbsent(h, i);
        }
        return m;
    }

    private static String cell(List<String> r, Map<String, Integer> col, String key) {
        Integer i = col.get(key);
        if (i == null || i >= r.size()) return null;
        String v = r.get(i);
        return v == null || v.isBlank() ? null : v.trim();
    }

    private static Long money(List<String> r, Map<String, Integer> col, String key) {
        String v = cell(r, col, key);
        if (v == null) return null;
        String d = v.replaceAll("[.,\\s₫đ]|vnd|VND", "");
        if (!d.matches("\\d{1,13}")) throw new BusinessRuleException("“" + v + "” ở cột " + key + " không phải số tiền");
        return Long.parseLong(d);
    }

    private static Integer intCell(List<String> r, Map<String, Integer> col, String key, int min, int max) {
        String v = cell(r, col, key);
        if (v == null) return null;
        String d = v.replaceAll("[.,\\s]", "");
        if (!d.matches("\\d{1,9}")) throw new BusinessRuleException("“" + v + "” ở cột " + key + " không phải số");
        int n = Integer.parseInt(d);
        if (n < min || n > max) throw new BusinessRuleException("Cột " + key + " ngoài khoảng cho phép");
        return n;
    }

    private static String limit(String s, int max) {
        return s == null ? null : (s.length() > max ? s.substring(0, max) : s);
    }

    private static String norm(String s) {
        return s == null ? "" : s.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    static String slugify(String s) {
        String a = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").replace('đ', 'd').replace('Đ', 'D');
        String slug = a.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        if (slug.isEmpty()) slug = "san-pham";
        return slug.length() > 120 ? slug.substring(0, 120) : slug;
    }

    private String uniqueSlug(String table, String base) {
        String candidate = base;
        for (int i = 2; jdbc.sql("SELECT EXISTS (SELECT 1 FROM " + table + " WHERE slug = ?)").param(candidate).query(Boolean.class).single(); i++) {
            candidate = base + "-" + i;
        }
        return candidate;
    }

    // ------------------------------------------------------------------ labels

    @Transactional(readOnly = true)
    public List<LabelItem> labels(List<Long> variantIds) {
        if (variantIds == null || variantIds.isEmpty()) return List.of();
        if (variantIds.size() > 500) throw new BusinessRuleException("Tối đa 500 phiên bản mỗi lần in");
        return jdbc.sql("""
            SELECT v.id, p.name, v.sku, v.barcode, v.size_label, v.color_label, v.thickness_label, v.price_vnd
            FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id IN (:ids)""")
            .param("ids", variantIds)
            .query((rs, i) -> new LabelItem(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getString(6), rs.getString(7), rs.getLong(8))).list();
    }
}
