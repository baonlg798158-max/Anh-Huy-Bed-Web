package com.anhhuybed.modules.promotion;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.promotion.PromotionService.Promotion;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Kho voucher ở cửa hàng online: liệt kê mã khuyến mại đang chạy (Admin › Khuyến mại, hình thức "Mã") và voucher
 * khách đã lưu vào tài khoản. Chỉ để hiển thị và gợi ý; số tiền giảm vẫn do PromotionService tính khi báo giá / đặt đơn.
 */
@Service
public class VoucherService {

    static final int MAX_SAVED = 100;

    private final PromotionService promotions;
    private final JdbcClient jdbc;

    public VoucherService(PromotionService promotions, JdbcClient jdbc) {
        this.promotions = promotions;
        this.jdbc = jdbc;
    }

    /**
     * scope: ALL (mọi sản phẩm), PRODUCTS / VARIANTS / CATEGORIES (chỉ sản phẩm trong danh sách id).
     * kind: PRODUCT (giảm theo sản phẩm), ORDER (giảm cả đơn), SHIP (miễn phí vận chuyển), GIFT (mua X tặng Y).
     */
    public record Voucher(Long id, String code, String name, String promoType, String kind, long value,
        Long maxDiscountVnd, long minOrderVnd, Integer minQty, Instant endsAt, Integer remaining, boolean oncePerCustomer,
        boolean provinceLimited, String scope, List<Long> productIds, List<Long> variantIds, List<Long> categoryIds,
        Integer buyQty, Integer getQty, Integer getPercent, boolean saved) {}

    /** Voucher cho mọi khách (khách vãng lai). */
    @Transactional(readOnly = true)
    public List<Voucher> publicVouchers() {
        return promotions.activeWebCodes().stream()
            .filter(p -> "ALL".equals(scopeOf(p)))
            .map(p -> view(p, false))
            .toList();
    }

    /** Voucher khách đăng nhập được dùng (mọi khách + nhóm của khách + riêng khách), đánh dấu cái đã lưu. */
    @Transactional(readOnly = true)
    public List<Voucher> forCustomer(Long customerId) {
        Set<Long> groups = new HashSet<>(jdbc.sql("SELECT group_id FROM customer_group_members WHERE customer_id = ?")
            .param(customerId).query(Long.class).list());
        Set<Long> saved = savedIds(customerId);
        List<Voucher> out = new ArrayList<>();
        for (Promotion p : promotions.activeWebCodes()) {
            boolean ok = switch (scopeOf(p)) {
                case "GROUPS" -> p.targets("GROUP").stream().anyMatch(groups::contains);
                case "CUSTOMERS" -> p.targets("CUSTOMER").contains(customerId);
                default -> true;
            };
            if (ok) out.add(view(p, saved.contains(p.id())));
        }
        return out;
    }

    @Transactional
    public List<Voucher> save(Long customerId, Long promotionId) {
        if (promotionId == null) throw new BusinessRuleException("Thiếu voucher cần lưu");
        boolean usable = forCustomer(customerId).stream().anyMatch(v -> v.id().equals(promotionId));
        if (!usable) throw new ResourceNotFoundException("Voucher không còn hoặc không dành cho tài khoản này");
        if (savedIds(customerId).size() >= MAX_SAVED) throw new BusinessRuleException("Đã lưu tối đa " + MAX_SAVED + " voucher");
        jdbc.sql("INSERT INTO customer_saved_vouchers (customer_id, promotion_id) VALUES (?, ?) ON CONFLICT DO NOTHING")
            .params(customerId, promotionId).update();
        return forCustomer(customerId);
    }

    @Transactional
    public List<Voucher> remove(Long customerId, Long promotionId) {
        jdbc.sql("DELETE FROM customer_saved_vouchers WHERE customer_id = ? AND promotion_id = ?")
            .params(customerId, promotionId).update();
        return forCustomer(customerId);
    }

    private Set<Long> savedIds(Long customerId) {
        return new HashSet<>(jdbc.sql("SELECT promotion_id FROM customer_saved_vouchers WHERE customer_id = ?")
            .param(customerId).query(Long.class).list());
    }

    private static String scopeOf(Promotion p) {
        return p.customerScope() == null || p.customerScope().isBlank() ? "ALL" : p.customerScope();
    }

    static Voucher view(Promotion p, boolean saved) {
        String type = p.promoType();
        String kind = "BUY_X_GET_Y".equals(type) ? "GIFT" : Promotion.category(type);
        String scope = "ALL";
        List<Long> prods = List.of(), vars = List.of(), cats = List.of();
        if (type.startsWith("PRODUCT_")) {
            scope = p.productScope() == null || p.productScope().isBlank() ? "ALL" : p.productScope();
            prods = p.targets("PRODUCT");
            vars = p.targets("VARIANT");
            cats = p.targets("CATEGORY");
        } else if ("GIFT".equals(kind)) {
            prods = new ArrayList<>(p.targets("BUY_PRODUCT"));
            prods.addAll(p.targets("GET_PRODUCT"));
            vars = new ArrayList<>(p.targets("BUY_VARIANT"));
            vars.addAll(p.targets("GET_VARIANT"));
            scope = prods.isEmpty() && vars.isEmpty() ? "ALL" : (prods.isEmpty() ? "VARIANTS" : "PRODUCTS");
            if ("VARIANTS".equals(scope) || "PRODUCTS".equals(scope)) {
                // nhóm "mua" để trống = mọi sản phẩm
                if (p.targets("BUY_PRODUCT").isEmpty() && p.targets("BUY_VARIANT").isEmpty()) scope = "ALL";
            }
        }
        Integer remaining = p.usageLimit() == null ? null : Math.max(0, p.usageLimit() - p.usedCount());
        return new Voucher(p.id(), p.code(), p.name(), type, kind, p.value(), p.maxDiscountVnd(), p.minOrderVnd(),
            "MIN_QTY".equals(p.conditionType()) ? p.minQty() : null, p.endsAt(), remaining, p.oncePerCustomer(),
            p.provinces() != null && !p.provinces().isBlank(), scope, prods, vars, cats, p.buyQty(), p.getQty(),
            p.getPercent(), saved);
    }
}
