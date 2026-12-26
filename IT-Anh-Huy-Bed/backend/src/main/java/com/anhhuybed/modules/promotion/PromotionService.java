package com.anhhuybed.modules.promotion;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import java.sql.Timestamp;
import java.text.Normalizer;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Khuyến mại kiểu Sapo. Bốn loại: giảm giá đơn hàng (ORDER_PERCENT / ORDER_AMOUNT), giảm giá sản phẩm
 * (PRODUCT_PERCENT / PRODUCT_AMOUNT / PRODUCT_FIXED = đồng giá), mua X tặng Y (BUY_X_GET_Y) và miễn phí vận chuyển (FREESHIP).
 * apply_mode CODE = khách / nhân viên nhập mã; AUTO = chương trình tự áp dụng khi đủ điều kiện.
 * The backend is the only place a discount is computed.
 */
@Service
public class PromotionService {

    public static final Set<String> TYPES = Set.of("ORDER_PERCENT", "ORDER_AMOUNT", "PRODUCT_PERCENT", "PRODUCT_AMOUNT",
        "PRODUCT_FIXED", "BUY_X_GET_Y", "FREESHIP");
    static final Set<String> ROLES = Set.of("GROUP", "CUSTOMER", "BRANCH", "PRODUCT", "VARIANT", "CATEGORY",
        "BUY_PRODUCT", "BUY_VARIANT", "GET_PRODUCT", "GET_VARIANT");

    private final JdbcClient jdbc;
    private final AuditLogService audit;

    public PromotionService(JdbcClient jdbc, AuditLogService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    public record Promotion(Long id, String code, String name, String promoType, long value, long minOrderVnd,
        Long maxDiscountVnd, Integer usageLimit, int usedCount, String channels, Instant startsAt, Instant endsAt,
        boolean active, String note, String applyMode, String conditionType, Integer minQty, String customerScope,
        String productScope, String provinces, boolean oncePerCustomer, boolean combineOrder, boolean combineProduct,
        boolean combineShip, Integer buyQty, Integer getQty, Integer getPercent, Integer maxApplyPerOrder,
        Map<String, List<Long>> targets) {

        List<Long> targets(String role) {
            return targets == null ? List.of() : targets.getOrDefault(role, List.of());
        }

        String category() {
            return category(promoType);
        }

        static String category(String type) {
            if (type.startsWith("ORDER_")) return "ORDER";
            if ("FREESHIP".equals(type)) return "SHIP";
            return "PRODUCT";
        }

        boolean combinesWith(String cat) {
            return switch (cat) {
                case "ORDER" -> combineOrder;
                case "PRODUCT" -> combineProduct;
                default -> combineShip;
            };
        }
    }

    public record PromotionRequest(String code, String name, String promoType, Long value, Long minOrderVnd,
        Long maxDiscountVnd, Integer usageLimit, String channels, Instant startsAt, Instant endsAt, Boolean active,
        String note, String applyMode, String conditionType, Integer minQty, String customerScope, String productScope,
        String provinces, Boolean oncePerCustomer, Boolean combineOrder, Boolean combineProduct, Boolean combineShip,
        Integer buyQty, Integer getQty, Integer getPercent, Integer maxApplyPerOrder, Map<String, List<Long>> targets) {}

    /** One cart line as the promotion engine sees it (lines are merged per variant). */
    public record CartLine(Long variantId, Long productId, Long categoryId, int quantity, long unitPriceVnd) {
        long total() {
            return unitPriceVnd * quantity;
        }
    }

    public record Context(List<CartLine> lines, long subtotalVnd, long shippingFeeVnd, String channel, Long groupId,
        Long customerId, String phone, Long branchId, String province, Instant now) {}

    /** One applied promotion. lineDiscounts: variantId → discount for product-type promotions. */
    public record Applied(Long promotionId, String code, String name, String promoType, long discountVnd,
        long shippingDiscountVnd, Map<Long, Long> lineDiscounts) {
        long worth() {
            return discountVnd + shippingDiscountVnd;
        }
    }

    public record Evaluation(List<Applied> applied, long productDiscountVnd, long orderDiscountVnd, long shippingDiscountVnd,
        Map<Long, Long> lineDiscounts, String code, Long codePromotionId) {}

    private static final String COLS = """
        id, code, name, promo_type, value, min_order_vnd, max_discount_vnd, usage_limit, used_count, channels,
        starts_at, ends_at, is_active, note, apply_mode, condition_type, min_qty, customer_scope, product_scope, provinces,
        once_per_customer, combine_order, combine_product, combine_ship, buy_qty, get_qty, get_percent, max_apply_per_order""";

    private List<Promotion> query(String where, Object... params) {
        List<Promotion> raw = jdbc.sql("SELECT " + COLS + " FROM promotions " + where).params(params).query((rs, i) -> new Promotion(
            rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getLong(5), rs.getLong(6),
            (Long) rs.getObject(7), (Integer) rs.getObject(8), rs.getInt(9), rs.getString(10),
            toInstant(rs.getTimestamp(11)), toInstant(rs.getTimestamp(12)), rs.getBoolean(13), rs.getString(14),
            rs.getString(15), rs.getString(16), (Integer) rs.getObject(17), rs.getString(18), rs.getString(19), rs.getString(20),
            rs.getBoolean(21), rs.getBoolean(22), rs.getBoolean(23), rs.getBoolean(24), (Integer) rs.getObject(25),
            (Integer) rs.getObject(26), (Integer) rs.getObject(27), (Integer) rs.getObject(28), Map.of())).list();
        if (raw.isEmpty()) return raw;
        List<Long> ids = raw.stream().map(Promotion::id).toList();
        Map<Long, Map<String, List<Long>>> targets = new HashMap<>();
        jdbc.sql("SELECT promotion_id, role, target_id FROM promotion_targets WHERE promotion_id IN (:ids) ORDER BY role, target_id")
            .param("ids", ids).query((rs, i) -> {
                targets.computeIfAbsent(rs.getLong(1), k -> new LinkedHashMap<>())
                    .computeIfAbsent(rs.getString(2), k -> new ArrayList<>()).add(rs.getLong(3));
                return null;
            }).list();
        return raw.stream().map(p -> withTargets(p, targets.getOrDefault(p.id(), Map.of()))).toList();
    }

    private static Promotion withTargets(Promotion p, Map<String, List<Long>> t) {
        return new Promotion(p.id(), p.code(), p.name(), p.promoType(), p.value(), p.minOrderVnd(), p.maxDiscountVnd(),
            p.usageLimit(), p.usedCount(), p.channels(), p.startsAt(), p.endsAt(), p.active(), p.note(), p.applyMode(),
            p.conditionType(), p.minQty(), p.customerScope(), p.productScope(), p.provinces(), p.oncePerCustomer(),
            p.combineOrder(), p.combineProduct(), p.combineShip(), p.buyQty(), p.getQty(), p.getPercent(),
            p.maxApplyPerOrder(), t);
    }

    /** Mã (CODE) đang chạy, còn lượt, dùng được trên web, không giới hạn chi nhánh: dùng cho kho voucher ở cửa hàng online. */
    public List<Promotion> activeWebCodes() {
        return query("""
            WHERE apply_mode = 'CODE' AND code IS NOT NULL AND is_active
              AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now())
              AND (usage_limit IS NULL OR used_count < usage_limit)
            ORDER BY coalesce(ends_at, 'infinity'::timestamptz), id DESC""").stream()
            .filter(p -> p.channels() == null || p.channels().isBlank()
                || Arrays.stream(p.channels().split(",")).map(String::trim).anyMatch("WEB"::equalsIgnoreCase))
            .filter(p -> p.targets("BRANCH").isEmpty())
            .toList();
    }

    public List<Promotion> list() {
        return query("ORDER BY id DESC");
    }

    public Promotion get(Long id) {
        return query("WHERE id = ?", id).stream().findFirst()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khuyến mại id=" + id));
    }

    /** Tên hiển thị cho các đối tượng đã chọn (role → id → nhãn), để màn sửa khuyến mại hiện lại đúng. */
    public Map<String, Map<Long, String>> targetLabels(Long id) {
        Promotion pr = get(id);
        Map<String, Map<Long, String>> out = new LinkedHashMap<>();
        for (var e : pr.targets().entrySet()) {
            String sql = switch (e.getKey()) {
                case "GROUP" -> "SELECT id, name FROM customer_groups WHERE id IN (:ids)";
                case "CUSTOMER" -> "SELECT id, full_name || ' · ' || phone FROM customers WHERE id IN (:ids)";
                case "BRANCH" -> "SELECT id, name FROM branches WHERE id IN (:ids)";
                case "CATEGORY" -> "SELECT id, name FROM categories WHERE id IN (:ids)";
                case "PRODUCT", "BUY_PRODUCT", "GET_PRODUCT" -> "SELECT id, name FROM products WHERE id IN (:ids)";
                default -> """
                    SELECT v.id, p.name || coalesce(' · ' || v.size_label, '') || coalesce(' · ' || v.color_label, '') || ' (' || v.sku || ')'
                    FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id IN (:ids)""";
            };
            Map<Long, String> m = new LinkedHashMap<>();
            jdbc.sql(sql).param("ids", e.getValue()).query((rs, i) -> m.put(rs.getLong(1), rs.getString(2))).list();
            out.put(e.getKey(), m);
        }
        return out;
    }

    // ---------------- admin save ----------------

    @Transactional
    public Promotion save(AuthPrincipal p, Long id, PromotionRequest r, String ip) {
        String type = upper(r.promoType());
        if (!TYPES.contains(type)) throw new BusinessRuleException("Loại khuyến mại không hợp lệ");
        String name = r.name() == null ? "" : r.name().trim();
        if (name.isEmpty()) throw new BusinessRuleException("Cần tên chương trình");
        if (name.length() > 150) throw new BusinessRuleException("Tên chương trình tối đa 150 ký tự");
        String mode = r.applyMode() == null || r.applyMode().isBlank() ? "CODE" : upper(r.applyMode());
        if (!Set.of("CODE", "AUTO").contains(mode)) throw new BusinessRuleException("Hình thức áp dụng không hợp lệ");
        String code = r.code() == null || r.code().isBlank() ? null : r.code().trim().toUpperCase(Locale.ROOT);
        if ("CODE".equals(mode) && code == null) throw new BusinessRuleException("Cần nhập mã khuyến mại");
        if ("AUTO".equals(mode)) code = null;
        if (code != null && !code.matches("[A-Z0-9_-]{3,40}")) throw new BusinessRuleException("Mã chỉ gồm chữ, số, - hoặc _, dài 3–40 ký tự");

        long value = r.value() == null ? 0 : r.value();
        if (value < 0) throw new BusinessRuleException("Giá trị khuyến mại không hợp lệ");
        if (type.endsWith("_PERCENT") && (value < 1 || value > 100)) throw new BusinessRuleException("Phần trăm giảm phải từ 1 đến 100");
        if (Set.of("ORDER_AMOUNT", "PRODUCT_AMOUNT").contains(type) && value < 1) throw new BusinessRuleException("Cần nhập số tiền giảm");
        Integer buyQty = null, getQty = null, getPercent = null, maxApply = null;
        if ("BUY_X_GET_Y".equals(type)) {
            buyQty = r.buyQty();
            getQty = r.getQty();
            getPercent = r.getPercent() == null ? 100 : r.getPercent();
            maxApply = r.maxApplyPerOrder();
            if (buyQty == null || buyQty < 1 || buyQty > 999) throw new BusinessRuleException("Số lượng mua phải từ 1 đến 999");
            if (getQty == null || getQty < 1 || getQty > 999) throw new BusinessRuleException("Số lượng tặng phải từ 1 đến 999");
            if (getPercent < 1 || getPercent > 100) throw new BusinessRuleException("Mức giảm hàng tặng phải từ 1 đến 100%");
            if (maxApply != null && maxApply < 1) maxApply = null;
            value = 0;
        }
        Long maxDiscount = r.maxDiscountVnd() == null || r.maxDiscountVnd() <= 0 ? null : r.maxDiscountVnd();

        String cond = r.conditionType() == null || r.conditionType().isBlank() ? "NONE" : upper(r.conditionType());
        if (!Set.of("NONE", "MIN_ORDER", "MIN_QTY").contains(cond)) throw new BusinessRuleException("Điều kiện áp dụng không hợp lệ");
        long minOrder = "MIN_ORDER".equals(cond) ? (r.minOrderVnd() == null ? 0 : r.minOrderVnd()) : 0;
        Integer minQty = "MIN_QTY".equals(cond) ? r.minQty() : null;
        if ("MIN_ORDER".equals(cond) && minOrder <= 0) throw new BusinessRuleException("Cần nhập tổng giá trị đơn tối thiểu");
        if ("MIN_QTY".equals(cond) && (minQty == null || minQty < 1)) throw new BusinessRuleException("Cần nhập số lượng sản phẩm tối thiểu");

        String custScope = r.customerScope() == null || r.customerScope().isBlank() ? "ALL" : upper(r.customerScope());
        if (!Set.of("ALL", "GROUPS", "CUSTOMERS").contains(custScope)) throw new BusinessRuleException("Đối tượng khách không hợp lệ");
        String prodScope = r.productScope() == null || r.productScope().isBlank() ? "ALL" : upper(r.productScope());
        if (!Set.of("ALL", "PRODUCTS", "VARIANTS", "CATEGORIES").contains(prodScope)) throw new BusinessRuleException("Phạm vi sản phẩm không hợp lệ");
        if (!type.startsWith("PRODUCT_")) prodScope = "ALL";

        Map<String, List<Long>> targets = cleanTargets(r.targets());
        if (!"GROUPS".equals(custScope)) targets.remove("GROUP");
        if (!"CUSTOMERS".equals(custScope)) targets.remove("CUSTOMER");
        String keepRole = scopeRole(prodScope);
        targets.keySet().removeIf(k -> Set.of("PRODUCT", "VARIANT", "CATEGORY").contains(k) && !k.equals(keepRole));
        if (!"BUY_X_GET_Y".equals(type)) targets.keySet().removeIf(k -> k.startsWith("BUY_") || k.startsWith("GET_"));
        if ("GROUPS".equals(custScope) && targets.getOrDefault("GROUP", List.of()).isEmpty()) throw new BusinessRuleException("Chọn ít nhất 1 nhóm khách hàng");
        if ("CUSTOMERS".equals(custScope) && targets.getOrDefault("CUSTOMER", List.of()).isEmpty()) throw new BusinessRuleException("Chọn ít nhất 1 khách hàng");
        if (!"ALL".equals(prodScope) && targets.getOrDefault(scopeRole(prodScope), List.of()).isEmpty()) {
            throw new BusinessRuleException("Chọn ít nhất 1 sản phẩm / danh mục được giảm");
        }
        if ("BUY_X_GET_Y".equals(type) && targets.getOrDefault("GET_PRODUCT", List.of()).isEmpty()
            && targets.getOrDefault("GET_VARIANT", List.of()).isEmpty()) {
            throw new BusinessRuleException("Chọn sản phẩm được tặng");
        }

        if (r.startsAt() != null && r.endsAt() != null && !r.endsAt().isAfter(r.startsAt())) {
            throw new BusinessRuleException("Ngày kết thúc phải sau ngày bắt đầu");
        }
        if (r.usageLimit() != null && r.usageLimit() < 1) throw new BusinessRuleException("Giới hạn lượt dùng phải lớn hơn 0");
        String channels = r.channels() == null ? "" : r.channels().trim().toUpperCase(Locale.ROOT);
        String provinces = r.provinces() == null ? "" : Arrays.stream(r.provinces().split(","))
            .map(String::trim).filter(s -> !s.isEmpty()).distinct().collect(Collectors.joining(","));
        if (provinces.length() > 2000) throw new BusinessRuleException("Danh sách tỉnh quá dài");
        Long legacyGroup = "GROUPS".equals(custScope) && targets.get("GROUP").size() == 1 ? targets.get("GROUP").get(0) : null;

        Object[] vals = { code, name, type, value, minOrder, maxDiscount, r.usageLimit(), legacyGroup, channels,
            ts(r.startsAt()), ts(r.endsAt()), r.active() == null || r.active(), r.note() == null || r.note().isBlank() ? null : r.note().trim(),
            mode, cond, minQty, custScope, prodScope, provinces, Boolean.TRUE.equals(r.oncePerCustomer()),
            Boolean.TRUE.equals(r.combineOrder()), Boolean.TRUE.equals(r.combineProduct()), Boolean.TRUE.equals(r.combineShip()),
            buyQty, getQty, getPercent, maxApply };
        try {
            Long savedId;
            if (id == null) {
                savedId = jdbc.sql("""
                    INSERT INTO promotions (code, name, promo_type, value, min_order_vnd, max_discount_vnd, usage_limit,
                      customer_group_id, channels, starts_at, ends_at, is_active, note, apply_mode, condition_type, min_qty,
                      customer_scope, product_scope, provinces, once_per_customer, combine_order, combine_product, combine_ship,
                      buy_qty, get_qty, get_percent, max_apply_per_order)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id""").params(vals).query(Long.class).single();
            } else {
                Object[] withId = Arrays.copyOf(vals, vals.length + 1);
                withId[vals.length] = id;
                int n = jdbc.sql("""
                    UPDATE promotions SET code=?, name=?, promo_type=?, value=?, min_order_vnd=?, max_discount_vnd=?, usage_limit=?,
                      customer_group_id=?, channels=?, starts_at=?, ends_at=?, is_active=?, note=?, apply_mode=?, condition_type=?,
                      min_qty=?, customer_scope=?, product_scope=?, provinces=?, once_per_customer=?, combine_order=?,
                      combine_product=?, combine_ship=?, buy_qty=?, get_qty=?, get_percent=?, max_apply_per_order=?, updated_at=now()
                    WHERE id=?""").params(withId).update();
                if (n == 0) throw new ResourceNotFoundException("Không tìm thấy khuyến mại id=" + id);
                savedId = id;
                jdbc.sql("DELETE FROM promotion_targets WHERE promotion_id = ?").param(id).update();
            }
            for (var e : targets.entrySet()) {
                for (Long t : e.getValue()) {
                    jdbc.sql("INSERT INTO promotion_targets (promotion_id, role, target_id) VALUES (?,?,?)")
                        .params(savedId, e.getKey(), t).update();
                }
            }
            audit.record("STAFF", p.id(), null, id == null ? "PROMOTION_CREATE" : "PROMOTION_UPDATE", "PROMOTION",
                String.valueOf(savedId), null, Map.of("name", name, "type", type, "value", value, "mode", mode), ip);
            return get(savedId);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Mã khuyến mại đã tồn tại: " + code);
        }
    }

    @Transactional
    public Promotion setActive(AuthPrincipal p, Long id, boolean active, String ip) {
        if (jdbc.sql("UPDATE promotions SET is_active = ?, updated_at = now() WHERE id = ?").params(active, id).update() == 0) {
            throw new ResourceNotFoundException("Không tìm thấy khuyến mại id=" + id);
        }
        audit.record("STAFF", p.id(), null, active ? "PROMOTION_RESUME" : "PROMOTION_PAUSE", "PROMOTION", String.valueOf(id), null, null, ip);
        return get(id);
    }

    @Transactional
    public void delete(AuthPrincipal p, Long id, String ip) {
        if (jdbc.sql("DELETE FROM promotions WHERE id = ?").param(id).update() == 0) {
            throw new ResourceNotFoundException("Không tìm thấy khuyến mại id=" + id);
        }
        audit.record("STAFF", p.id(), null, "PROMOTION_DELETE", "PROMOTION", String.valueOf(id), null, null, ip);
    }

    private static String scopeRole(String productScope) {
        return switch (productScope) {
            case "PRODUCTS" -> "PRODUCT";
            case "VARIANTS" -> "VARIANT";
            case "CATEGORIES" -> "CATEGORY";
            default -> "";
        };
    }

    private static Map<String, List<Long>> cleanTargets(Map<String, List<Long>> in) {
        Map<String, List<Long>> out = new LinkedHashMap<>();
        if (in == null) return out;
        for (var e : in.entrySet()) {
            String role = upper(e.getKey());
            if (!ROLES.contains(role) || e.getValue() == null) continue;
            List<Long> ids = new ArrayList<>(new LinkedHashSet<>(e.getValue().stream().filter(x -> x != null && x > 0).toList()));
            if (ids.size() > 2000) throw new BusinessRuleException("Quá nhiều đối tượng áp dụng");
            if (!ids.isEmpty()) out.put(role, ids);
        }
        return out;
    }

    // ---------------- evaluation ----------------

    /**
     * Applies the typed code (if any; throws with a clear reason when it cannot apply) plus the best automatic programs,
     * at most one per category (sản phẩm / đơn hàng / vận chuyển), only when every pair allows combining.
     */
    @Transactional(readOnly = true)
    public Evaluation evaluate(String rawCode, Context ctx) {
        Context c = withCustomer(ctx);
        Promotion codePromo = null;
        if (rawCode != null && !rawCode.isBlank()) {
            String code = rawCode.trim().toUpperCase(Locale.ROOT);
            codePromo = query("WHERE code = ?", code).stream().findFirst()
                .orElseThrow(() -> new BusinessRuleException("Mã khuyến mại không tồn tại: " + code));
            checkOncePerCustomer(codePromo, c);
        }
        List<Promotion> autos = query("""
            WHERE apply_mode = 'AUTO' AND is_active AND (starts_at IS NULL OR starts_at <= now())
              AND (ends_at IS NULL OR ends_at > now()) AND (usage_limit IS NULL OR used_count < usage_limit)
            ORDER BY id""");
        List<Promotion> usableAutos = new ArrayList<>();
        for (Promotion a : autos) {
            if (codePromo != null && a.id().equals(codePromo.id())) continue;
            try {
                checkOncePerCustomer(a, c);
                usableAutos.add(a);
            } catch (BusinessRuleException ignored) {
                // already used by this customer
            }
        }
        return combine(codePromo, usableAutos, c);
    }

    static Evaluation combine(Promotion codePromo, List<Promotion> autos, Context c) {
        List<Promotion> chosen = new ArrayList<>();
        if (codePromo != null) chosen.add(codePromo);
        List<Applied> applied = new ArrayList<>();
        Map<Long, Long> lineDisc = new LinkedHashMap<>();
        long productDisc = 0, orderDisc = 0, shipDisc = 0;
        for (String cat : List.of("PRODUCT", "ORDER", "SHIP")) {
            long base = c.subtotalVnd() - productDisc;
            Applied pick = null;
            if (codePromo != null && codePromo.category().equals(cat)) {
                pick = compute(codePromo, c, base);
            } else {
                Promotion best = null;
                for (Promotion a : autos) {
                    if (!a.category().equals(cat) || !compatible(a, chosen)) continue;
                    try {
                        Applied x = compute(a, c, base);
                        if (x.worth() > 0 && (pick == null || x.worth() > pick.worth())) {
                            pick = x;
                            best = a;
                        }
                    } catch (BusinessRuleException ignored) {
                        // not eligible for this cart
                    }
                }
                if (best != null) chosen.add(best);
            }
            if (pick == null) continue;
            applied.add(pick);
            switch (cat) {
                case "PRODUCT" -> {
                    productDisc += pick.discountVnd();
                    pick.lineDiscounts().forEach((k, v) -> lineDisc.merge(k, v, Long::sum));
                }
                case "ORDER" -> orderDisc += pick.discountVnd();
                default -> shipDisc += pick.shippingDiscountVnd();
            }
        }
        return new Evaluation(applied, productDisc, orderDisc, shipDisc, lineDisc,
            codePromo == null ? null : codePromo.code(), codePromo == null ? null : codePromo.id());
    }

    static boolean compatible(Promotion candidate, List<Promotion> chosen) {
        for (Promotion other : chosen) {
            if (other.category().equals(candidate.category())) return false;
            if (!other.combinesWith(candidate.category()) || !candidate.combinesWith(other.category())) return false;
        }
        return true;
    }

    /** Eligibility + amount for one promotion. orderBase = subtotal after product discounts (for order-level types). */
    static Applied compute(Promotion pr, Context c, long orderBase) {
        Instant now = c.now() == null ? Instant.now() : c.now();
        if (!pr.active()) throw new BusinessRuleException("Mã khuyến mại đang tạm ngừng");
        if (pr.startsAt() != null && now.isBefore(pr.startsAt())) throw new BusinessRuleException("Khuyến mại chưa bắt đầu");
        if (pr.endsAt() != null && !now.isBefore(pr.endsAt())) throw new BusinessRuleException("Khuyến mại đã hết hạn");
        if (pr.usageLimit() != null && pr.usedCount() >= pr.usageLimit()) throw new BusinessRuleException("Khuyến mại đã hết lượt dùng");
        if (pr.channels() != null && !pr.channels().isBlank() && c.channel() != null
            && Arrays.stream(pr.channels().split(",")).map(String::trim).noneMatch(c.channel()::equalsIgnoreCase)) {
            throw new BusinessRuleException("Khuyến mại không áp dụng cho kênh bán này");
        }
        switch (pr.customerScope() == null ? "ALL" : pr.customerScope()) {
            case "GROUPS" -> {
                if (c.groupId() == null || !pr.targets("GROUP").contains(c.groupId())) {
                    throw new BusinessRuleException("Khuyến mại chỉ áp dụng cho nhóm khách được chỉ định");
                }
            }
            case "CUSTOMERS" -> {
                if (c.customerId() == null || !pr.targets("CUSTOMER").contains(c.customerId())) {
                    throw new BusinessRuleException("Khuyến mại chỉ áp dụng cho khách hàng được chỉ định");
                }
            }
            default -> { }
        }
        if (!pr.targets("BRANCH").isEmpty() && (c.branchId() == null || !pr.targets("BRANCH").contains(c.branchId()))) {
            throw new BusinessRuleException("Khuyến mại không áp dụng cho chi nhánh này");
        }
        if (pr.provinces() != null && !pr.provinces().isBlank()) {
            String want = normProvince(c.province());
            if (want.isEmpty() || Arrays.stream(pr.provinces().split(",")).map(PromotionService::normProvince).noneMatch(want::equals)) {
                throw new BusinessRuleException("Khuyến mại không áp dụng cho tỉnh / thành này");
            }
        }

        String type = pr.promoType();
        List<CartLine> scoped = type.startsWith("PRODUCT_") ? c.lines().stream().filter(l -> inScope(pr, l)).toList() : c.lines();
        if ("MIN_ORDER".equals(pr.conditionType()) && c.subtotalVnd() < pr.minOrderVnd()) {
            throw new BusinessRuleException("Đơn chưa đạt giá trị tối thiểu để dùng khuyến mại");
        }
        if (!"MIN_ORDER".equals(pr.conditionType()) && pr.minOrderVnd() > 0 && c.subtotalVnd() < pr.minOrderVnd()) {
            throw new BusinessRuleException("Đơn chưa đạt giá trị tối thiểu để dùng khuyến mại");
        }
        if ("MIN_QTY".equals(pr.conditionType()) && pr.minQty() != null
            && scoped.stream().mapToInt(CartLine::quantity).sum() < pr.minQty()) {
            throw new BusinessRuleException("Chưa đủ số lượng sản phẩm tối thiểu để dùng khuyến mại");
        }

        long goods = 0, ship = 0;
        Map<Long, Long> perLine = new LinkedHashMap<>();
        switch (type) {
            case "ORDER_PERCENT" -> goods = Math.max(0, orderBase) * pr.value() / 100;
            case "ORDER_AMOUNT" -> goods = pr.value();
            case "FREESHIP" -> ship = pr.value() == 0 ? c.shippingFeeVnd() : Math.min(pr.value(), c.shippingFeeVnd());
            case "PRODUCT_PERCENT", "PRODUCT_AMOUNT", "PRODUCT_FIXED" -> {
                if (scoped.isEmpty()) throw new BusinessRuleException("Đơn chưa có sản phẩm được giảm giá");
                for (CartLine l : scoped) {
                    long d = switch (type) {
                        case "PRODUCT_PERCENT" -> l.total() * pr.value() / 100;
                        case "PRODUCT_AMOUNT" -> Math.min(pr.value(), l.unitPriceVnd()) * l.quantity();
                        default -> Math.max(0, l.unitPriceVnd() - pr.value()) * l.quantity();
                    };
                    if (d > 0) perLine.merge(l.variantId(), d, Long::sum);
                }
            }
            case "BUY_X_GET_Y" -> perLine = buyXGetY(pr, c.lines());
            default -> { }
        }
        if (!perLine.isEmpty()) {
            if (pr.maxDiscountVnd() != null) {
                long left = pr.maxDiscountVnd();
                for (var e : perLine.entrySet()) {
                    long d = Math.min(e.getValue(), left);
                    e.setValue(d);
                    left -= d;
                }
                perLine.values().removeIf(v -> v == 0);
            }
            goods = perLine.values().stream().mapToLong(Long::longValue).sum();
        } else if (pr.maxDiscountVnd() != null) {
            goods = Math.min(goods, pr.maxDiscountVnd());
        }
        goods = Math.min(goods, Math.max(0, orderBase));
        return new Applied(pr.id(), pr.code(), pr.name(), type, goods, ship, perLine);
    }

    private static boolean inScope(Promotion pr, CartLine l) {
        return switch (pr.productScope() == null ? "ALL" : pr.productScope()) {
            case "PRODUCTS" -> pr.targets("PRODUCT").contains(l.productId());
            case "VARIANTS" -> pr.targets("VARIANT").contains(l.variantId());
            case "CATEGORIES" -> pr.targets("CATEGORY").contains(l.categoryId());
            default -> true;
        };
    }

    private static boolean matches(Promotion pr, CartLine l, String prefix) {
        List<Long> prods = pr.targets(prefix + "_PRODUCT");
        List<Long> vars = pr.targets(prefix + "_VARIANT");
        if (prods.isEmpty() && vars.isEmpty()) return "BUY".equals(prefix);
        return prods.contains(l.productId()) || vars.contains(l.variantId());
    }

    /** Mua đủ buy_qty sản phẩm (nhóm mua) thì giảm get_percent% cho get_qty sản phẩm rẻ nhất trong nhóm tặng đã có trong đơn. */
    static Map<Long, Long> buyXGetY(Promotion pr, List<CartLine> lines) {
        int buy = pr.buyQty() == null ? 1 : pr.buyQty();
        int get = pr.getQty() == null ? 1 : pr.getQty();
        int pct = pr.getPercent() == null ? 100 : pr.getPercent();
        int buyUnits = lines.stream().filter(l -> matches(pr, l, "BUY")).mapToInt(CartLine::quantity).sum();
        boolean overlap = lines.stream().anyMatch(l -> matches(pr, l, "BUY") && matches(pr, l, "GET"));
        int times = buyUnits / (overlap ? buy + get : buy);
        if (pr.maxApplyPerOrder() != null) times = Math.min(times, pr.maxApplyPerOrder());
        if (times <= 0) throw new BusinessRuleException("Chưa mua đủ " + buy + " sản phẩm để được tặng");
        List<CartLine> gifts = lines.stream().filter(l -> matches(pr, l, "GET"))
            .sorted(Comparator.comparingLong(CartLine::unitPriceVnd)).toList();
        if (gifts.isEmpty()) throw new BusinessRuleException("Hãy thêm sản phẩm được tặng vào đơn");
        int free = times * get;
        Map<Long, Long> out = new LinkedHashMap<>();
        for (CartLine g : gifts) {
            if (free <= 0) break;
            int n = Math.min(free, g.quantity());
            out.merge(g.variantId(), g.unitPriceVnd() * n * pct / 100, Long::sum);
            free -= n;
        }
        return out;
    }

    static String normProvince(String s) {
        if (s == null) return "";
        String t = Normalizer.normalize(s.trim().toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "").replace('đ', 'd');
        t = t.replaceAll("^(thanh pho|tp\\.?|tinh)\\s*", "").replaceAll("[^a-z0-9]", "");
        return t;
    }

    private Context withCustomer(Context c) {
        if (c.customerId() != null || c.phone() == null || c.phone().isBlank()) return c;
        Long id = jdbc.sql("SELECT id FROM customers WHERE phone = ? ORDER BY id LIMIT 1").param(c.phone())
            .query(Long.class).optional().orElse(null);
        return new Context(c.lines(), c.subtotalVnd(), c.shippingFeeVnd(), c.channel(), c.groupId(), id, c.phone(),
            c.branchId(), c.province(), c.now());
    }

    private void checkOncePerCustomer(Promotion pr, Context c) {
        if (!pr.oncePerCustomer()) return;
        boolean hasId = c.customerId() != null;
        boolean hasPhone = c.phone() != null && !c.phone().isBlank();
        if (!hasId && !hasPhone) return;
        Integer used = jdbc.sql("""
            SELECT count(*) FROM order_promotions WHERE promotion_id = :p AND NOT released
              AND ((:hasId AND customer_id = :cid) OR (:hasPhone AND customer_phone = :phone))""")
            .param("p", pr.id()).param("hasId", hasId).param("cid", hasId ? c.customerId() : -1L)
            .param("hasPhone", hasPhone).param("phone", hasPhone ? c.phone() : "")
            .query(Integer.class).single();
        if (used > 0) throw new BusinessRuleException("Mỗi khách chỉ được dùng khuyến mại \"" + pr.name() + "\" một lần");
    }

    // ---------------- usage ----------------

    /** Atomic usage increment + record per order; fails if a code ran out between quote and order creation. */
    @Transactional
    public void record(Long orderId, Evaluation ev, Long customerId, String phone) {
        if (ev == null) return;
        for (Applied a : ev.applied()) {
            int n = jdbc.sql("UPDATE promotions SET used_count = used_count + 1 WHERE id = ? AND (usage_limit IS NULL OR used_count < usage_limit)")
                .param(a.promotionId()).update();
            if (n == 0) throw new BusinessRuleException("Khuyến mại \"" + a.name() + "\" đã hết lượt dùng");
            jdbc.sql("""
                INSERT INTO order_promotions (order_id, promotion_id, code, name, promo_type, discount_vnd, shipping_discount_vnd,
                  customer_id, customer_phone) VALUES (?,?,?,?,?,?,?,?,?)""")
                .params(orderId, a.promotionId(), a.code(), a.name(), a.promoType(), a.discountVnd(), a.shippingDiscountVnd(),
                    customerId, phone).update();
        }
    }

    /** Gives the usage back when an order is cancelled. Old orders (before V15) only carry the code. */
    @Transactional
    public void releaseOrder(Long orderId, String legacyCode) {
        List<Long> promos = jdbc.sql("SELECT promotion_id FROM order_promotions WHERE order_id = ? AND NOT released AND promotion_id IS NOT NULL")
            .param(orderId).query(Long.class).list();
        int rows = jdbc.sql("UPDATE order_promotions SET released = TRUE WHERE order_id = ? AND NOT released").param(orderId).update();
        if (rows == 0) {
            if (legacyCode != null && jdbc.sql("SELECT count(*) FROM order_promotions WHERE order_id = ?").param(orderId).query(Integer.class).single() == 0) {
                jdbc.sql("UPDATE promotions SET used_count = GREATEST(used_count - 1, 0) WHERE code = ?").param(legacyCode).update();
            }
            return;
        }
        for (Long pid : promos) {
            jdbc.sql("UPDATE promotions SET used_count = GREATEST(used_count - 1, 0) WHERE id = ?").param(pid).update();
        }
    }

    public record OrderPromotion(Long promotionId, String code, String name, String promoType, long discountVnd,
        long shippingDiscountVnd, boolean released) {}

    public List<OrderPromotion> forOrder(Long orderId) {
        return jdbc.sql("""
            SELECT promotion_id, code, name, promo_type, discount_vnd, shipping_discount_vnd, released
            FROM order_promotions WHERE order_id = ? ORDER BY id""").param(orderId)
            .query((rs, i) -> new OrderPromotion((Long) rs.getObject(1), rs.getString(2), rs.getString(3), rs.getString(4),
                rs.getLong(5), rs.getLong(6), rs.getBoolean(7))).list();
    }

    private static String upper(String s) {
        return s == null ? "" : s.trim().toUpperCase(Locale.ROOT);
    }

    private static Timestamp ts(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }

    private static Instant toInstant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
