package com.anhhuybed.modules.promotion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.modules.promotion.PromotionService.CartLine;
import com.anhhuybed.modules.promotion.PromotionService.Context;
import com.anhhuybed.modules.promotion.PromotionService.Promotion;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PromotionComputeTest {

    private static Promotion promo(long id, String type, long value, Long cap, String cond, long min, Integer minQty,
        String channels, Instant ends, String mode, String productScope, boolean[] combine, Map<String, List<Long>> targets) {
        return new Promotion(id, "CODE" + id, "KM " + id, type, value, min, cap, null, 0, channels, null, ends, true, null,
            mode, cond, minQty, "ALL", productScope, "", false, combine[0], combine[1], combine[2], null, null, null, null, targets);
    }

    private static Promotion simple(String type, long value, Long cap, long min, String channels, Instant ends) {
        return promo(1, type, value, cap, min > 0 ? "MIN_ORDER" : "NONE", min, null, channels, ends, "CODE", "ALL",
            new boolean[] { false, false, false }, Map.of());
    }

    private static Context ctx(long shipping, String channel, CartLine... lines) {
        long sub = 0;
        for (CartLine l : lines) sub += l.unitPriceVnd() * l.quantity();
        return new Context(List.of(lines), sub, shipping, channel, null, null, null, 1L, "TP. Hồ Chí Minh", Instant.now());
    }

    private static final CartLine BED = new CartLine(10L, 100L, 5L, 1, 10_000_000);
    private static final CartLine PILLOW = new CartLine(20L, 200L, 6L, 2, 300_000);

    @Test
    void percentDiscountIsCapped() {
        var c = ctx(30_000, "WEB", BED);
        var a = PromotionService.compute(simple("ORDER_PERCENT", 10, 500_000L, 0, "", null), c, c.subtotalVnd());
        assertThat(a.discountVnd()).isEqualTo(500_000);
        assertThat(a.shippingDiscountVnd()).isZero();
    }

    @Test
    void freeshipWaivesWholeFeeWhenValueZero() {
        var c = ctx(45_000, "WEB", PILLOW);
        var a = PromotionService.compute(simple("FREESHIP", 0, null, 0, "", null), c, c.subtotalVnd());
        assertThat(a.shippingDiscountVnd()).isEqualTo(45_000);
    }

    @Test
    void rejectsWrongChannelMinimumAndExpired() {
        var c = ctx(0, "WEB", new CartLine(1L, 1L, 1L, 1, 1_000_000));
        assertThatThrownBy(() -> PromotionService.compute(simple("ORDER_AMOUNT", 100_000, null, 0, "SHOPEE", null), c, c.subtotalVnd()))
            .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> PromotionService.compute(simple("ORDER_AMOUNT", 100_000, null, 2_000_000, "", null), c, c.subtotalVnd()))
            .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> PromotionService.compute(simple("ORDER_AMOUNT", 100_000, null, 0, "", Instant.now().minusSeconds(5)), c, c.subtotalVnd()))
            .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void amountDiscountNeverExceedsSubtotal() {
        var c = ctx(0, "WEB", new CartLine(1L, 1L, 1L, 1, 500_000));
        var a = PromotionService.compute(simple("ORDER_AMOUNT", 900_000, null, 0, "", null), c, c.subtotalVnd());
        assertThat(a.discountVnd()).isEqualTo(500_000);
    }

    @Test
    void productPercentOnlyTouchesScopedCategory() {
        var p = promo(2, "PRODUCT_PERCENT", 20, null, "NONE", 0, null, "", null, "AUTO", "CATEGORIES",
            new boolean[] { false, false, false }, Map.of("CATEGORY", List.of(6L)));
        var c = ctx(0, "WEB", BED, PILLOW);
        var a = PromotionService.compute(p, c, c.subtotalVnd());
        assertThat(a.discountVnd()).isEqualTo(120_000);
        assertThat(a.lineDiscounts()).containsOnlyKeys(20L);
    }

    @Test
    void minQuantityCountsScopedItems() {
        var p = promo(3, "PRODUCT_AMOUNT", 50_000, null, "MIN_QTY", 0, 3, "", null, "AUTO", "PRODUCTS",
            new boolean[] { false, false, false }, Map.of("PRODUCT", List.of(200L)));
        var c = ctx(0, "WEB", BED, PILLOW);
        assertThatThrownBy(() -> PromotionService.compute(p, c, c.subtotalVnd())).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void buyBedGetPillowFree() {
        var p = new Promotion(4L, null, "Mua giường tặng gối", "BUY_X_GET_Y", 0, 0, null, null, 0, "", null, null, true, null,
            "AUTO", "NONE", null, "ALL", "ALL", "", false, false, false, false, 1, 1, 100, null,
            Map.of("BUY_PRODUCT", List.of(100L), "GET_PRODUCT", List.of(200L)));
        var c = ctx(0, "WEB", BED, PILLOW);
        var a = PromotionService.compute(p, c, c.subtotalVnd());
        assertThat(a.discountVnd()).isEqualTo(300_000);
    }

    @Test
    void buyTwoGetOneSameProductNeedsThreeUnits() {
        var p = new Promotion(5L, null, "Mua 2 tặng 1", "BUY_X_GET_Y", 0, 0, null, null, 0, "", null, null, true, null,
            "AUTO", "NONE", null, "ALL", "ALL", "", false, false, false, false, 2, 1, 100, null,
            Map.of("BUY_PRODUCT", List.of(200L), "GET_PRODUCT", List.of(200L)));
        var two = ctx(0, "WEB", PILLOW);
        assertThatThrownBy(() -> PromotionService.compute(p, two, two.subtotalVnd())).isInstanceOf(BusinessRuleException.class);
        var three = ctx(0, "WEB", new CartLine(20L, 200L, 6L, 3, 300_000));
        assertThat(PromotionService.compute(p, three, three.subtotalVnd()).discountVnd()).isEqualTo(300_000);
    }

    @Test
    void provinceMatchIgnoresPrefixAndAccents() {
        assertThat(PromotionService.normProvince("TP. Hồ Chí Minh")).isEqualTo(PromotionService.normProvince("Hồ Chí Minh"));
        assertThat(PromotionService.normProvince("Tỉnh Đồng Nai")).isEqualTo("dongnai");
    }

    @Test
    void autoProgramsCombineOnlyWhenBothAllow() {
        var product = promo(6, "PRODUCT_PERCENT", 10, null, "NONE", 0, null, "", null, "AUTO", "ALL",
            new boolean[] { true, false, false }, Map.of());
        var orderNoCombine = promo(7, "ORDER_AMOUNT", 100_000, null, "NONE", 0, null, "", null, "AUTO", "ALL",
            new boolean[] { false, false, false }, Map.of());
        var ship = promo(8, "FREESHIP", 0, null, "NONE", 0, null, "", null, "AUTO", "ALL",
            new boolean[] { false, false, false }, Map.of());
        var c = ctx(40_000, "WEB", BED);
        var ev = PromotionService.combine(null, List.of(product, orderNoCombine, ship), c);
        // product 10% (1,000,000) wins first; order discount refuses to combine with it; freeship refuses too.
        assertThat(ev.applied()).hasSize(1);
        assertThat(ev.productDiscountVnd()).isEqualTo(1_000_000);

        var orderCombines = promo(9, "ORDER_AMOUNT", 100_000, null, "NONE", 0, null, "", null, "AUTO", "ALL",
            new boolean[] { false, true, false }, Map.of());
        var ev2 = PromotionService.combine(null, List.of(product, orderCombines), c);
        assertThat(ev2.applied()).hasSize(2);
        assertThat(ev2.orderDiscountVnd()).isEqualTo(100_000);
    }

    @Test
    void typedCodeAlwaysAppliesAndBlocksIncompatibleAutos() {
        var code = simple("ORDER_AMOUNT", 200_000, null, 0, "", null);
        var auto = promo(10, "PRODUCT_PERCENT", 10, null, "NONE", 0, null, "", null, "AUTO", "ALL",
            new boolean[] { true, false, false }, Map.of());
        var ev = PromotionService.combine(code, List.of(auto), ctx(0, "WEB", BED));
        assertThat(ev.applied()).extracting(PromotionService.Applied::promotionId).containsExactly(1L);
        assertThat(ev.orderDiscountVnd()).isEqualTo(200_000);
    }
}
