package com.anhhuybed.modules.order.application;

/** Test-only bridge to package-private pricing helpers. */
public final class OrderCommandServiceAccess {
    private OrderCommandServiceAccess() {}

    public static long vat(long gross, int rate) {
        return OrderCommandService.vatPortion(gross, rate);
    }
}
