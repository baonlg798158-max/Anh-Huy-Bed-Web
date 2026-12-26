package com.anhhuybed.modules.notification.application;

import com.anhhuybed.modules.notification.domain.OrderConfirmedNotification;
import com.anhhuybed.modules.notification.domain.ShipmentStatusNotification;

public interface NotificationDispatcher {
    void sendOrderConfirmed(OrderConfirmedNotification notification);
    void sendShipmentStatus(ShipmentStatusNotification notification);
}
