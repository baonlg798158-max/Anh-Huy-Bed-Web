package com.anhhuybed.modules.notification.application;

import com.anhhuybed.common.security.PiiMaskingUtil;
import com.anhhuybed.modules.notification.domain.OrderConfirmedNotification;
import com.anhhuybed.modules.notification.domain.ShipmentStatusNotification;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class LoggingNotificationAdapter implements NotificationDispatcher {

    private static final Logger log = LoggerFactory.getLogger(LoggingNotificationAdapter.class);

    @Override
    public void sendOrderConfirmed(OrderConfirmedNotification notification) {
        // shortcut: replace with async outbox worker in Phase 5
        log.info(
            "Notification[ORDER_CONFIRMED] orderCode={} phone={} email={} totalVnd={} at={}",
            notification.orderCode(),
            PiiMaskingUtil.maskPhone(notification.customerPhone()),
            PiiMaskingUtil.maskEmail(notification.customerEmail()),
            notification.totalVnd(),
            notification.occurredAt()
        );
    }

    @Override
    public void sendShipmentStatus(ShipmentStatusNotification notification) {
        // shortcut: replace with async outbox worker in Phase 5
        log.info(
            "Notification[SHIPMENT_STATUS] orderCode={} carrier={} tracking={} status={} phone={} email={} at={}",
            notification.orderCode(),
            notification.carrierCode(),
            notification.trackingNumber(),
            notification.status(),
            PiiMaskingUtil.maskPhone(notification.customerPhone()),
            PiiMaskingUtil.maskEmail(notification.customerEmail()),
            notification.occurredAt()
        );
    }
}
