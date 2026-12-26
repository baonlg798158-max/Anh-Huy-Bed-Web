package com.anhhuybed.modules.fulfillment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.UnauthorizedException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.fulfillment.application.CarrierWebhookService;
import com.anhhuybed.modules.fulfillment.application.CarrierWebhookService.WebhookProcessResult;
import com.anhhuybed.modules.fulfillment.application.FulfillmentService;
import com.anhhuybed.modules.fulfillment.application.FulfillmentService.FulfillmentResult;
import com.anhhuybed.modules.fulfillment.application.FulfillmentService.UpdateFulfillmentStatusCommand;
import com.anhhuybed.modules.fulfillment.domain.Fulfillment;
import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.fulfillment.domain.Shipment;
import com.anhhuybed.modules.fulfillment.domain.ShipmentStatus;
import com.anhhuybed.modules.fulfillment.domain.TrackingEvent;
import com.anhhuybed.modules.fulfillment.domain.WebhookInboxEvent;
import com.anhhuybed.modules.fulfillment.infrastructure.FulfillmentRepository;
import com.anhhuybed.modules.fulfillment.infrastructure.ManualCarrierAdapter;
import com.anhhuybed.modules.fulfillment.infrastructure.ShipmentRepository;
import com.anhhuybed.modules.fulfillment.infrastructure.TrackingEventRepository;
import com.anhhuybed.modules.fulfillment.infrastructure.WebhookInboxEventRepository;
import com.anhhuybed.modules.inventory.infrastructure.WarehouseRepository;
import com.anhhuybed.modules.notification.application.NotificationDispatcher;
import com.anhhuybed.modules.order.domain.Order;
import com.anhhuybed.modules.order.infrastructure.OrderRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class FulfillmentStateMachineTest {

    @Mock private FulfillmentRepository fulfillmentRepository;
    @Mock private ShipmentRepository shipmentRepository;
    @Mock private TrackingEventRepository trackingEventRepository;
    @Mock private WebhookInboxEventRepository webhookInboxRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private AuditLogService auditLogService;
    @Mock private NotificationDispatcher notificationDispatcher;

    private ManualCarrierAdapter manualAdapter;
    private FulfillmentService fulfillmentService;
    private CarrierWebhookService webhookService;
    private AuthPrincipal staff;

    @BeforeEach
    void setUp() {
        manualAdapter = new ManualCarrierAdapter("test-webhook-secret");
        fulfillmentService = new FulfillmentService(
            fulfillmentRepository, shipmentRepository, orderRepository, warehouseRepository,
            List.of(manualAdapter), auditLogService, notificationDispatcher
        );
        webhookService = new CarrierWebhookService(
            List.of(manualAdapter), webhookInboxRepository, shipmentRepository,
            trackingEventRepository, orderRepository, notificationDispatcher, new ObjectMapper()
        );
        staff = new AuthPrincipal(1L, ActorType.STAFF, "ops@anhhuy.vn", "Ops", Set.of("SUPER_ADMIN"), Set.of("ORDER_WRITE"), Set.of());
    }

    @Test
    void validTransitionPickingToPackedToHandedOverCreatesShipmentAndNotifies() {
        Order order = new Order();
        ReflectionTestUtils.setField(order, "id", 10L);
        order.setOrderCode("AHB-100");
        order.setBranchId(1L);
        order.setCustomerPhone("0901234567");
        order.setFulfillmentStatus(FulfillmentStatus.PICKING);

        Fulfillment f = new Fulfillment();
        ReflectionTestUtils.setField(f, "id", 7L);
        f.setOrderId(10L);
        f.setWarehouseId(1L);
        f.setStatus("PICKING");

        when(fulfillmentRepository.findById(7L)).thenReturn(Optional.of(f));
        when(orderRepository.findById(10L)).thenReturn(Optional.of(order));
        when(fulfillmentRepository.save(any(Fulfillment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(shipmentRepository.findByOrderIdOrderByCreatedAtDesc(10L)).thenReturn(List.of());
        when(shipmentRepository.save(any(Shipment.class))).thenAnswer(inv -> inv.getArgument(0));

        FulfillmentResult packed = fulfillmentService.updateFulfillmentStatus(
            staff, 7L, new UpdateFulfillmentStatusCommand("PACKED", null, null, null), "127.0.0.1"
        );
        assertThat(packed.fulfillment().getStatus()).isEqualTo("PACKED");
        assertThat(order.getFulfillmentStatus()).isEqualTo(FulfillmentStatus.PACKED);

        FulfillmentResult handedOver = fulfillmentService.updateFulfillmentStatus(
            staff, 7L, new UpdateFulfillmentStatusCommand("HANDED_OVER", "MANUAL", "TRK-001", null), "127.0.0.1"
        );
        assertThat(handedOver.fulfillment().getStatus()).isEqualTo("HANDED_OVER");
        assertThat(order.getFulfillmentStatus()).isEqualTo(FulfillmentStatus.HANDED_OVER);
        assertThat(handedOver.shipment()).isNotNull();
        assertThat(handedOver.shipment().getStatus()).isEqualTo(ShipmentStatus.READY_TO_SHIP);
        verify(notificationDispatcher).sendShipmentStatus(any());
    }

    @Test
    void invalidTransitionPickingDirectlyToHandedOverIsRejected() {
        assertThatThrownBy(() -> FulfillmentService.validateTransition("PICKING", "HANDED_OVER"))
            .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> FulfillmentService.validateTransition("HANDED_OVER", "PACKED"))
            .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void carrierWebhookRejectsInvalidHmacSignature() {
        String payload = "{\"eventId\":\"evt-1\",\"trackingNumber\":\"TRK-1\",\"status\":\"IN_TRANSIT\"}";

        assertThatThrownBy(() -> webhookService.handleWebhook("MANUAL", payload, "sha256=invalid"))
            .isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void carrierWebhookDeduplicatesExistingEventIdAndProcessesNewEvent() {
        String payload = "{\"eventId\":\"evt-42\",\"trackingNumber\":\"TRK-001\",\"status\":\"DELIVERED\",\"location\":\"HCM\"}";
        String sig = "sha256=" + ManualCarrierAdapter.computeHmacSha256Hex(payload, "test-webhook-secret");

        when(webhookInboxRepository.existsByProviderAndEventId("MANUAL", "evt-42")).thenReturn(true);
        WebhookProcessResult dup = webhookService.handleWebhook("MANUAL", payload, sig);
        assertThat(dup.duplicate()).isTrue();
        verify(trackingEventRepository, never()).save(any(TrackingEvent.class));

        Shipment shipment = new Shipment();
        ReflectionTestUtils.setField(shipment, "id", 5L);
        shipment.setOrderId(10L);
        shipment.setCarrierCode("MANUAL");
        shipment.setTrackingNumber("TRK-001");

        Order order = new Order();
        ReflectionTestUtils.setField(order, "id", 10L);
        order.setOrderCode("AHB-100");
        order.setCustomerPhone("0901234567");

        when(webhookInboxRepository.existsByProviderAndEventId("MANUAL", "evt-42")).thenReturn(false);
        when(webhookInboxRepository.save(any(WebhookInboxEvent.class))).thenAnswer(inv -> inv.getArgument(0));
        when(shipmentRepository.findByTrackingNumber("TRK-001")).thenReturn(Optional.of(shipment));
        when(orderRepository.findById(10L)).thenReturn(Optional.of(order));

        WebhookProcessResult processed = webhookService.handleWebhook("MANUAL", payload, sig);
        assertThat(processed.duplicate()).isFalse();
        assertThat(processed.status()).isEqualTo("PROCESSED");
        assertThat(shipment.getStatus()).isEqualTo(ShipmentStatus.DELIVERED);
        assertThat(order.getFulfillmentStatus()).isEqualTo(FulfillmentStatus.DELIVERED);
        verify(trackingEventRepository).save(any(TrackingEvent.class));
    }
}
