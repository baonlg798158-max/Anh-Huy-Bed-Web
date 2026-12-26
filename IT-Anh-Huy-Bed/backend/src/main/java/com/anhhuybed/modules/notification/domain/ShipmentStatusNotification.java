package com.anhhuybed.modules.notification.domain;

import java.time.Instant;

public record ShipmentStatusNotification(
    String orderCode,
    String trackingNumber,
    String carrierCode,
    String status,
    String customerPhone,
    String customerEmail,
    Instant occurredAt
) {}
