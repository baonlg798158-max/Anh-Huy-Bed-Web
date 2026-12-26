package com.anhhuybed.modules.fulfillment.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.fulfillment.domain.Fulfillment;
import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.fulfillment.domain.Shipment;
import com.anhhuybed.modules.fulfillment.domain.ShipmentStatus;
import com.anhhuybed.modules.fulfillment.infrastructure.CarrierAdapter;
import com.anhhuybed.modules.fulfillment.infrastructure.FulfillmentRepository;
import com.anhhuybed.modules.fulfillment.infrastructure.ShipmentRepository;
import com.anhhuybed.modules.inventory.domain.Warehouse;
import com.anhhuybed.modules.inventory.infrastructure.WarehouseRepository;
import com.anhhuybed.modules.notification.application.NotificationDispatcher;
import com.anhhuybed.modules.notification.domain.ShipmentStatusNotification;
import com.anhhuybed.modules.order.domain.Order;
import com.anhhuybed.modules.order.infrastructure.OrderRepository;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FulfillmentService {

    private static final Map<String, Set<String>> ALLOWED_TRANSITIONS = Map.of(
        "PICKING", Set.of("PACKED", "CANCELLED"),
        "PACKED", Set.of("HANDED_OVER", "CANCELLED"),
        "HANDED_OVER", Set.of(),
        "CANCELLED", Set.of()
    );

    private final FulfillmentRepository fulfillmentRepository;
    private final ShipmentRepository shipmentRepository;
    private final OrderRepository orderRepository;
    private final WarehouseRepository warehouseRepository;
    private final List<CarrierAdapter> carrierAdapters;
    private final AuditLogService auditLogService;
    private final NotificationDispatcher notificationDispatcher;

    public FulfillmentService(
        FulfillmentRepository fulfillmentRepository,
        ShipmentRepository shipmentRepository,
        OrderRepository orderRepository,
        WarehouseRepository warehouseRepository,
        List<CarrierAdapter> carrierAdapters,
        AuditLogService auditLogService,
        NotificationDispatcher notificationDispatcher
    ) {
        this.fulfillmentRepository = fulfillmentRepository;
        this.shipmentRepository = shipmentRepository;
        this.orderRepository = orderRepository;
        this.warehouseRepository = warehouseRepository;
        this.carrierAdapters = carrierAdapters;
        this.auditLogService = auditLogService;
        this.notificationDispatcher = notificationDispatcher;
    }

    public record CreateFulfillmentCommand(
        Long warehouseId,
        String carrierCode,
        String trackingNumber,
        Long shippingFeeVnd,
        Long codAmountVnd,
        String note
    ) {}

    public record UpdateFulfillmentStatusCommand(
        String status,
        String carrierCode,
        String trackingNumber,
        String note
    ) {}

    public record FulfillmentResult(Fulfillment fulfillment, Shipment shipment) {}

    @Transactional(readOnly = true)
    public List<Fulfillment> listOrderFulfillments(AuthPrincipal principal, Long orderId) {
        Order order = orderRepository.findById(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng id=" + orderId));
        if (!principal.hasBranchAccess(order.getBranchId())) {
            throw new ForbiddenException("Bạn không có quyền xem đóng gói của chi nhánh này");
        }
        return fulfillmentRepository.findByOrderIdOrderByCreatedAtDesc(orderId);
    }

    @Transactional
    public FulfillmentResult createFulfillment(
        AuthPrincipal principal,
        Long orderId,
        CreateFulfillmentCommand cmd,
        String ipAddress
    ) {
        Order order = orderRepository.findById(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng id=" + orderId));
        if (!principal.hasBranchAccess(order.getBranchId())) {
            throw new ForbiddenException("Bạn không có quyền tạo phiếu đóng gói cho chi nhánh này");
        }

        Warehouse warehouse = warehouseRepository.findById(cmd.warehouseId())
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy kho id=" + cmd.warehouseId()));
        if (!principal.hasBranchAccess(warehouse.getBranchId())) {
            throw new ForbiddenException("Bạn không có quyền xuất hàng từ kho của chi nhánh này");
        }

        Fulfillment f = new Fulfillment();
        f.setOrderId(order.getId());
        f.setWarehouseId(warehouse.getId());
        f.setFulfillmentCode(generateFulfillmentCode(order.getOrderCode()));
        f.setStatus("PICKING");
        f.setNote(normalizeOptional(cmd.note()));
        Fulfillment saved = fulfillmentRepository.save(f);

        order.setFulfillmentStatus(FulfillmentStatus.PICKING);
        order.setUpdatedAt(Instant.now());
        orderRepository.save(order);

        Shipment shipment = null;
        if (cmd.carrierCode() != null && !cmd.carrierCode().isBlank()) {
            shipment = createShipmentRecord(
                order,
                saved.getId(),
                cmd.carrierCode().trim().toUpperCase(Locale.ROOT),
                normalizeOptional(cmd.trackingNumber()),
                cmd.shippingFeeVnd() != null ? cmd.shippingFeeVnd() : order.getShippingFeeVnd(),
                cmd.codAmountVnd() != null ? cmd.codAmountVnd() : 0L,
                ShipmentStatus.PENDING
            );
        }

        auditLogService.record(
            "STAFF", principal.id(), order.getBranchId(), "FULFILLMENT_CREATE", "FULFILLMENT",
            String.valueOf(saved.getId()), null,
            Map.of("orderId", order.getId(), "fulfillmentCode", saved.getFulfillmentCode(), "status", saved.getStatus()),
            ipAddress
        );

        return new FulfillmentResult(saved, shipment);
    }

    @Transactional
    public FulfillmentResult updateFulfillmentStatus(
        AuthPrincipal principal,
        Long fulfillmentId,
        UpdateFulfillmentStatusCommand cmd,
        String ipAddress
    ) {
        Fulfillment fulfillment = fulfillmentRepository.findById(fulfillmentId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu đóng gói id=" + fulfillmentId));

        Order order = orderRepository.findById(fulfillment.getOrderId())
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng id=" + fulfillment.getOrderId()));
        if (!principal.hasBranchAccess(order.getBranchId())) {
            throw new ForbiddenException("Bạn không có quyền cập nhật đóng gói của chi nhánh này");
        }

        String currentStatus = fulfillment.getStatus();
        String targetStatus = cmd.status() == null ? "" : cmd.status().trim().toUpperCase(Locale.ROOT);
        validateTransition(currentStatus, targetStatus);

        fulfillment.setStatus(targetStatus);
        if ("PACKED".equals(targetStatus)) {
            fulfillment.setPackedBy(principal.id());
        }
        if (cmd.note() != null) {
            fulfillment.setNote(normalizeOptional(cmd.note()));
        }
        fulfillment.setUpdatedAt(Instant.now());
        Fulfillment saved = fulfillmentRepository.save(fulfillment);

        Shipment shipment = null;
        if ("PACKED".equals(targetStatus)) {
            order.setFulfillmentStatus(FulfillmentStatus.PACKED);
            order.setUpdatedAt(Instant.now());
            orderRepository.save(order);
        } else if ("HANDED_OVER".equals(targetStatus)) {
            order.setFulfillmentStatus(FulfillmentStatus.HANDED_OVER);
            order.setUpdatedAt(Instant.now());
            orderRepository.save(order);

            String carrier = (cmd.carrierCode() != null && !cmd.carrierCode().isBlank())
                ? cmd.carrierCode().trim().toUpperCase(Locale.ROOT)
                : "MANUAL";
            List<Shipment> existingShipments = shipmentRepository.findByOrderIdOrderByCreatedAtDesc(order.getId());
            if (existingShipments.isEmpty()) {
                shipment = createShipmentRecord(
                    order,
                    saved.getId(),
                    carrier,
                    normalizeOptional(cmd.trackingNumber()),
                    order.getShippingFeeVnd(),
                    0L,
                    ShipmentStatus.READY_TO_SHIP
                );
            } else {
                shipment = existingShipments.get(0);
                if (cmd.trackingNumber() != null && !cmd.trackingNumber().isBlank()) {
                    shipment.setTrackingNumber(cmd.trackingNumber().trim());
                }
                shipment.setStatus(ShipmentStatus.READY_TO_SHIP);
                shipment.setUpdatedAt(Instant.now());
                shipment = shipmentRepository.save(shipment);
            }

            notificationDispatcher.sendShipmentStatus(new ShipmentStatusNotification(
                order.getOrderCode(),
                shipment.getTrackingNumber(),
                shipment.getCarrierCode(),
                shipment.getStatus().name(),
                order.getCustomerPhone(),
                order.getCustomerEmail(),
                Instant.now()
            ));
        }

        auditLogService.record(
            "STAFF", principal.id(), order.getBranchId(), "FULFILLMENT_STATUS_UPDATE", "FULFILLMENT",
            String.valueOf(saved.getId()),
            Map.of("status", currentStatus),
            Map.of("status", targetStatus),
            ipAddress
        );

        return new FulfillmentResult(saved, shipment);
    }

    @Transactional(readOnly = true)
    public PageResponse<Shipment> listShipments(ShipmentStatus status, Pageable pageable) {
        Page<Shipment> page = status != null
            ? shipmentRepository.findByStatus(status, pageable)
            : shipmentRepository.findAll(pageable);
        return PageResponse.from(page);
    }

    public static void validateTransition(String currentStatus, String targetStatus) {
        Set<String> allowed = ALLOWED_TRANSITIONS.getOrDefault(currentStatus, Set.of());
        if (!allowed.contains(targetStatus)) {
            throw new BusinessRuleException(
                "Không thể chuyển trạng thái đóng gói từ " + currentStatus + " sang " + targetStatus
            );
        }
    }

    private Shipment createShipmentRecord(
        Order order,
        Long fulfillmentId,
        String carrierCode,
        String trackingNumber,
        long shippingFeeVnd,
        long codAmountVnd,
        ShipmentStatus status
    ) {
        String resolvedTracking = trackingNumber;
        if (resolvedTracking == null) {
            resolvedTracking = carrierAdapters.stream()
                .filter(a -> a.providerCode().equalsIgnoreCase(carrierCode))
                .findFirst()
                .map(a -> a.generateTrackingNumber(order.getOrderCode()))
                .orElse("TRK-" + order.getOrderCode() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT));
        }
        Shipment s = new Shipment();
        s.setOrderId(order.getId());
        s.setFulfillmentId(fulfillmentId);
        s.setCarrierCode(carrierCode);
        s.setTrackingNumber(resolvedTracking);
        s.setStatus(status);
        s.setShippingFeeVnd(Math.max(0L, shippingFeeVnd));
        s.setCodAmountVnd(Math.max(0L, codAmountVnd));
        return shipmentRepository.save(s);
    }

    private static String generateFulfillmentCode(String orderCode) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase(Locale.ROOT);
        String code = "FF-" + orderCode + "-" + suffix;
        return code.length() > 40 ? code.substring(0, 40) : code;
    }

    private static String normalizeOptional(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
