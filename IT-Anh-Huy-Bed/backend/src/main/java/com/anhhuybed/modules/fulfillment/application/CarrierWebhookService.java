package com.anhhuybed.modules.fulfillment.application;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.ApiExceptions.UnauthorizedException;
import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.fulfillment.domain.Shipment;
import com.anhhuybed.modules.fulfillment.domain.ShipmentStatus;
import com.anhhuybed.modules.fulfillment.domain.TrackingEvent;
import com.anhhuybed.modules.fulfillment.domain.WebhookInboxEvent;
import com.anhhuybed.modules.fulfillment.infrastructure.CarrierAdapter;
import com.anhhuybed.modules.fulfillment.infrastructure.ShipmentRepository;
import com.anhhuybed.modules.fulfillment.infrastructure.TrackingEventRepository;
import com.anhhuybed.modules.fulfillment.infrastructure.WebhookInboxEventRepository;
import com.anhhuybed.modules.notification.application.NotificationDispatcher;
import com.anhhuybed.modules.notification.domain.ShipmentStatusNotification;
import com.anhhuybed.modules.order.domain.Order;
import com.anhhuybed.modules.order.infrastructure.OrderRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CarrierWebhookService {

    private final List<CarrierAdapter> carrierAdapters;
    private final WebhookInboxEventRepository webhookInboxRepository;
    private final ShipmentRepository shipmentRepository;
    private final TrackingEventRepository trackingEventRepository;
    private final OrderRepository orderRepository;
    private final NotificationDispatcher notificationDispatcher;
    private static final ObjectMapper RAW_JSON = new ObjectMapper();
    private final ObjectMapper objectMapper;

    public CarrierWebhookService(
        List<CarrierAdapter> carrierAdapters,
        WebhookInboxEventRepository webhookInboxRepository,
        ShipmentRepository shipmentRepository,
        TrackingEventRepository trackingEventRepository,
        OrderRepository orderRepository,
        NotificationDispatcher notificationDispatcher,
        ObjectMapper objectMapper
    ) {
        this.carrierAdapters = carrierAdapters;
        this.webhookInboxRepository = webhookInboxRepository;
        this.shipmentRepository = shipmentRepository;
        this.trackingEventRepository = trackingEventRepository;
        this.orderRepository = orderRepository;
        this.notificationDispatcher = notificationDispatcher;
        this.objectMapper = objectMapper;
    }

    public record WebhookProcessResult(String provider, String eventId, String status, boolean duplicate) {}

    @Transactional
    public WebhookProcessResult handleWebhook(String provider, String rawPayload, String signatureHeader) {
        String providerCode = provider == null ? "" : provider.trim().toUpperCase(Locale.ROOT);
        CarrierAdapter adapter = carrierAdapters.stream()
            .filter(a -> a.providerCode().equalsIgnoreCase(providerCode))
            .findFirst()
            .orElseThrow(() -> new ResourceNotFoundException("Không hỗ trợ đơn vị vận chuyển: " + providerCode));

        if (!adapter.verifySignature(rawPayload, signatureHeader)) {
            throw new UnauthorizedException("Chữ ký webhook không hợp lệ");
        }

        Map<String, Object> payload = parseJson(rawPayload);
        String eventId = stringField(payload, "eventId");
        if (eventId == null || eventId.isBlank()) {
            throw new BusinessRuleException("Thiếu eventId trong webhook payload");
        }

        if (webhookInboxRepository.existsByProviderAndEventId(providerCode, eventId)) {
            return new WebhookProcessResult(providerCode, eventId, "IGNORED", true);
        }

        String eventType = stringField(payload, "eventType");
        WebhookInboxEvent inbox = new WebhookInboxEvent();
        inbox.setProvider(providerCode);
        inbox.setEventId(eventId);
        inbox.setEventType(eventType != null ? eventType : "SHIPMENT_UPDATE");
        inbox.setPayloadJson(payload);
        inbox.setStatus("RECEIVED");
        inbox = webhookInboxRepository.save(inbox);

        String trackingNumber = stringField(payload, "trackingNumber");
        String statusRaw = stringField(payload, "status");
        if (trackingNumber == null || statusRaw == null) {
            inbox.setStatus("FAILED");
            inbox.setErrorMessage("Thiếu trackingNumber hoặc status");
            inbox.setProcessedAt(Instant.now());
            webhookInboxRepository.save(inbox);
            throw new BusinessRuleException("Thiếu trackingNumber hoặc status trong webhook payload");
        }

        ShipmentStatus shipmentStatus;
        try {
            shipmentStatus = ShipmentStatus.valueOf(statusRaw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            inbox.setStatus("FAILED");
            inbox.setErrorMessage("Trạng thái vận đơn không hợp lệ: " + statusRaw);
            inbox.setProcessedAt(Instant.now());
            webhookInboxRepository.save(inbox);
            throw new BusinessRuleException("Trạng thái vận đơn không hợp lệ: " + statusRaw);
        }

        Shipment shipment = shipmentRepository.findByTrackingNumber(trackingNumber.trim())
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vận đơn: " + trackingNumber));
        if (shipment.getCarrierCode() != null && !shipment.getCarrierCode().equalsIgnoreCase(providerCode)) {
            throw new BusinessRuleException("Hãng vận chuyển trong webhook không khớp vận đơn: " + trackingNumber);
        }

        Instant occurredAt = parseInstant(stringField(payload, "occurredAt"));
        TrackingEvent event = new TrackingEvent();
        event.setShipmentId(shipment.getId());
        event.setStatus(shipmentStatus.name());
        event.setDescription(stringField(payload, "description"));
        event.setLocation(stringField(payload, "location"));
        event.setOccurredAt(occurredAt);
        event.setRawPayload(payload);
        trackingEventRepository.save(event);

        shipment.setStatus(shipmentStatus);
        shipment.setUpdatedAt(Instant.now());
        shipmentRepository.save(shipment);

        Order order = orderRepository.findById(shipment.getOrderId()).orElse(null);
        if (order != null) {
            FulfillmentStatus mapped = mapToFulfillmentStatus(shipmentStatus);
            if (mapped != null) {
                order.setFulfillmentStatus(mapped);
                order.setUpdatedAt(Instant.now());
                orderRepository.save(order);
            }
            notificationDispatcher.sendShipmentStatus(new ShipmentStatusNotification(
                order.getOrderCode(),
                shipment.getTrackingNumber(),
                shipment.getCarrierCode(),
                shipmentStatus.name(),
                order.getCustomerPhone(),
                order.getCustomerEmail(),
                occurredAt
            ));
        }

        inbox.setStatus("PROCESSED");
        inbox.setProcessedAt(Instant.now());
        webhookInboxRepository.save(inbox);

        return new WebhookProcessResult(providerCode, eventId, "PROCESSED", false);
    }

    private Map<String, Object> parseJson(String rawPayload) {
        try {
            // Payload của đơn vị vận chuyển: đọc bằng ObjectMapper thường (không qua SafeTextModule) để không mất cập nhật trạng thái.
            return RAW_JSON.readValue(rawPayload, new TypeReference<>() {});
        } catch (Exception e) {
            throw new BusinessRuleException("Webhook payload JSON không hợp lệ");
        }
    }

    private static String stringField(Map<String, Object> map, String key) {
        Object v = map.get(key);
        return v == null ? null : String.valueOf(v).trim();
    }

    private static Instant parseInstant(String raw) {
        if (raw == null || raw.isBlank()) {
            return Instant.now();
        }
        try {
            return Instant.parse(raw);
        } catch (Exception e) {
            return Instant.now();
        }
    }

    private static FulfillmentStatus mapToFulfillmentStatus(ShipmentStatus status) {
        return switch (status) {
            case IN_TRANSIT, OUT_FOR_DELIVERY -> FulfillmentStatus.IN_TRANSIT;
            case DELIVERED -> FulfillmentStatus.DELIVERED;
            case RETURNING -> FulfillmentStatus.RETURNING;
            case RETURNED -> FulfillmentStatus.RETURNED;
            default -> null;
        };
    }
}
