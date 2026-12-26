package com.anhhuybed.modules.pricing;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PriceAdjustTest {

    @Test
    void adjustsAndRounds() {
        assertThat(PriceListService.adjusted(11_500_000, "DECREASE_PERCENT", 7, 1000)).isEqualTo(10_695_000);
        assertThat(PriceListService.adjusted(890_000, "INCREASE_PERCENT", 10, 10000)).isEqualTo(980_000);
        assertThat(PriceListService.adjusted(500_000, "DECREASE_AMOUNT", 600_000, 0)).isZero();
        assertThat(PriceListService.adjusted(500_000, "INCREASE_AMOUNT", 50_000, 0)).isEqualTo(550_000);
        assertThat(PriceListService.adjusted(123_456, "NONE", 0, 100)).isEqualTo(123_500);
    }
}
