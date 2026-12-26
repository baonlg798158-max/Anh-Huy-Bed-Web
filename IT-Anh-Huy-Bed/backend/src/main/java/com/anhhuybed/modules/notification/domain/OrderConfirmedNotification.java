package com.anhhuybed.modules.notification.domain;

import java.time.Instant;

public record OrderConfirmedNotification(
    String orderCode,
    String customerName,
    String customerPhone,
    String customerEmail,
    long totalVnd,
    Instant occurredAt
) {}
