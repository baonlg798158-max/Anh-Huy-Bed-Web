package com.anhhuybed.modules.payment.domain;

public enum PaymentStatus {
    UNPAID,
    PENDING,
    PARTIALLY_PAID,
    PAID,
    PARTIALLY_REFUNDED,
    REFUNDED,
    FAILED
}
