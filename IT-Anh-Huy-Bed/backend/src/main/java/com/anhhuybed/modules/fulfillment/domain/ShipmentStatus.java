package com.anhhuybed.modules.fulfillment.domain;

public enum ShipmentStatus {
    PENDING,
    READY_TO_SHIP,
    IN_TRANSIT,
    OUT_FOR_DELIVERY,
    DELIVERED,
    FAILED_DELIVERY,
    RETURNING,
    RETURNED,
    CANCELLED
}
