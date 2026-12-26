package com.anhhuybed.modules.order;

import static org.assertj.core.api.Assertions.assertThat;

import com.anhhuybed.modules.order.application.OrderCommandServiceAccess;
import org.junit.jupiter.api.Test;

class VatPortionTest {
    @Test
    void vatIsExtractedFromInclusivePrice() {
        assertThat(OrderCommandServiceAccess.vat(11_000_000, 10)).isEqualTo(1_000_000);
        assertThat(OrderCommandServiceAccess.vat(1_080_000, 8)).isEqualTo(80_000);
        assertThat(OrderCommandServiceAccess.vat(500_000, 0)).isZero();
    }
}
