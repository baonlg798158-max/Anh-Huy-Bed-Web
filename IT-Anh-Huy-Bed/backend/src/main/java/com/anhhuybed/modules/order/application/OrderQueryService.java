package com.anhhuybed.modules.order.application;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.security.PiiMaskingUtil;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import com.anhhuybed.modules.order.application.OrderDtos.OrderLineDto;
import com.anhhuybed.modules.order.application.OrderDtos.OrderSummaryDto;
import com.anhhuybed.modules.order.application.OrderDtos.OrderTimelineStepDto;
import com.anhhuybed.modules.order.application.OrderDtos.PublicOrderLookupDto;
import com.anhhuybed.modules.order.domain.Order;
import com.anhhuybed.modules.order.domain.OrderLine;
import com.anhhuybed.modules.order.domain.OrderStatus;
import com.anhhuybed.modules.order.infrastructure.OrderLineRepository;
import com.anhhuybed.modules.order.infrastructure.OrderRepository;
import com.anhhuybed.modules.payment.domain.PaymentStatus;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderQueryService {

    private final OrderRepository orderRepository;
    private final OrderLineRepository orderLineRepository;
    private final OrderTimelineService timelineService;

    public OrderQueryService(OrderRepository orderRepository, OrderLineRepository orderLineRepository) {
        this(orderRepository, orderLineRepository, null);
    }

    @Autowired
    public OrderQueryService(OrderRepository orderRepository, OrderLineRepository orderLineRepository,
                             OrderTimelineService timelineService) {
        this.orderRepository = orderRepository;
        this.orderLineRepository = orderLineRepository;
        this.timelineService = timelineService;
    }

    private List<OrderTimelineStepDto> timeline(Order order) {
        return timelineService == null ? List.of() : timelineService.forOrder(order);
    }

    @Transactional(readOnly = true)
    public PageResponse<OrderSummaryDto> listAdminOrders(
        AuthPrincipal principal,
        OrderStatus orderStatus,
        PaymentStatus paymentStatus,
        FulfillmentStatus fulfillmentStatus,
        Long branchId,
        Long customerId,
        Instant fromDate,
        Instant toDate,
        String q,
        Pageable pageable
    ) {
        return listAdminOrders(principal, orderStatus, paymentStatus, fulfillmentStatus, branchId, customerId, fromDate, toDate, q, pageable, null);
    }

    /** Extra Sapo-style filters: quick tab (set of order statuses) and sales channel. */
    public record ListFilters(java.util.Set<OrderStatus> statuses, String channel) {}

    public PageResponse<OrderSummaryDto> listAdminOrders(
        AuthPrincipal principal,
        OrderStatus orderStatus,
        PaymentStatus paymentStatus,
        FulfillmentStatus fulfillmentStatus,
        Long branchId,
        Long customerId,
        Instant fromDate,
        Instant toDate,
        String q,
        Pageable pageable,
        ListFilters extra) {
        if (branchId != null && !principal.hasBranchAccess(branchId)) {
            throw new ForbiddenException("Bạn không có quyền xem đơn hàng của chi nhánh này");
        }

        Specification<Order> spec = Specification.where(null);
        if (orderStatus != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("orderStatus"), orderStatus));
        }
        if (paymentStatus != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("paymentStatus"), paymentStatus));
        }
        if (fulfillmentStatus != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("fulfillmentStatus"), fulfillmentStatus));
        }
        if (branchId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("branchId"), branchId));
        } else if (!principal.isSuperAdmin()) {
            // staff without any branch assignment sees nothing
            java.util.Set<Long> scope = principal.branchIds() == null || principal.branchIds().isEmpty()
                ? java.util.Set.of(-1L) : principal.branchIds();
            spec = spec.and((root, query, cb) -> root.get("branchId").in(scope));
        }
        if (customerId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("customerId"), customerId));
        }
        if (fromDate != null) {
            spec = spec.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("createdAt"), fromDate));
        }
        if (toDate != null) {
            spec = spec.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("createdAt"), toDate));
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            String digits = q.replaceAll("[\\s.-]", "");
            spec = spec.and((root, query, cb) -> {
                // also match the carrier tracking number of any shipment of the order
                var sq = query.subquery(Long.class);
                var sh = sq.from(com.anhhuybed.modules.fulfillment.domain.Shipment.class);
                sq.select(sh.get("orderId")).where(cb.like(cb.lower(sh.get("trackingNumber")), like));
                return cb.or(
                    cb.like(cb.lower(root.get("orderCode")), like),
                    cb.like(cb.lower(root.get("customerName")), like),
                    cb.like(cb.lower(root.get("customerPhone")), like),
                    digits.matches("\\d{3,}") ? cb.like(root.get("customerPhone"), "%" + digits + "%") : cb.disjunction(),
                    root.get("id").in(sq)
                );
            });
        }
        if (extra != null && extra.statuses() != null && !extra.statuses().isEmpty()) {
            spec = spec.and((root, query, cb) -> root.get("orderStatus").in(extra.statuses()));
        }
        if (extra != null && extra.channel() != null && !extra.channel().isBlank()) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("channel"), extra.channel().trim().toUpperCase(Locale.ROOT)));
        }

        Page<Order> page = orderRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(OrderQueryService::toSummary));
    }

    @Transactional(readOnly = true)
    public OrderDetailDto getAdminOrderDetail(AuthPrincipal principal, Long orderId) {
        Order order = orderRepository.findById(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng id=" + orderId));
        if (!principal.hasBranchAccess(order.getBranchId())) {
            throw new ForbiddenException("Bạn không có quyền xem đơn hàng của chi nhánh này");
        }
        List<OrderLineDto> lines = orderLineRepository.findByOrderIdOrderByIdAsc(order.getId()).stream()
            .map(OrderQueryService::toLineDto)
            .toList();
        return toDetail(order, lines);
    }

    @Transactional(readOnly = true)
    public PageResponse<OrderSummaryDto> listCustomerOrders(AuthPrincipal principal, Pageable pageable) {
        Long customerId = requireCustomerId(principal);
        Page<Order> page = orderRepository.findByCustomerIdOrderByCreatedAtDesc(customerId, pageable);
        return PageResponse.from(page.map(OrderQueryService::toSummary));
    }

    @Transactional(readOnly = true)
    public OrderDetailDto getCustomerOrderDetail(AuthPrincipal principal, String orderCode) {
        Long customerId = requireCustomerId(principal);
        String code = orderCode == null ? "" : orderCode.trim();
        Order order = orderRepository.findByOrderCodeAndCustomerId(code, customerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng: " + code));
        List<OrderLineDto> lines = orderLineRepository.findByOrderIdOrderByIdAsc(order.getId()).stream()
            .map(OrderQueryService::toLineDto)
            .toList();
        return toDetail(order, lines, timeline(order));
    }

    @Transactional(readOnly = true)
    public PublicOrderLookupDto lookupOrder(String orderCode, String phone) {
        String code = orderCode == null ? "" : orderCode.trim();
        String normalizedPhone = phone == null ? "" : phone.trim();
        Order order = orderRepository.findByOrderCodeAndCustomerPhone(code, normalizedPhone)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại"));
        List<OrderLineDto> lines = orderLineRepository.findByOrderIdOrderByIdAsc(order.getId()).stream()
            .map(OrderQueryService::toLineDto)
            .toList();
        return new PublicOrderLookupDto(
            order.getOrderCode(),
            order.getCustomerName(),
            PiiMaskingUtil.maskPhone(order.getCustomerPhone()),
            order.getCustomerEmail() != null ? PiiMaskingUtil.maskEmail(order.getCustomerEmail()) : null,
            PiiMaskingUtil.maskAddress(order.getShippingAddress()),
            order.getOrderStatus(),
            order.getPaymentStatus(),
            order.getFulfillmentStatus(),
            order.getSubtotalVnd(),
            order.getDiscountVnd(),
            order.getShippingFeeVnd(),
            order.getTotalVnd(),
            order.getCreatedAt(),
            order.getUpdatedAt(),
            lines,
            timeline(order)
        );
    }

    private static Long requireCustomerId(AuthPrincipal principal) {
        if (principal == null || principal.actorType() != ActorType.CUSTOMER || principal.id() == null) {
            throw new ForbiddenException("Chỉ tài khoản khách hàng mới có quyền truy cập");
        }
        return principal.id();
    }

    private static OrderSummaryDto toSummary(Order o) {
        return new OrderSummaryDto(
            o.getId(), o.getOrderCode(), o.getBranchId(), o.getCustomerId(),
            o.getCustomerName(), o.getCustomerPhone(), o.getChannel(),
            o.getOrderStatus(), o.getPaymentStatus(), o.getFulfillmentStatus(),
            o.getTotalVnd(), o.getCreatedAt(), o.getUpdatedAt()
        );
    }

    static OrderDetailDto toDetail(Order o, List<OrderLineDto> lines) {
        return toDetail(o, lines, List.of());
    }

    static OrderDetailDto toDetail(Order o, List<OrderLineDto> lines, List<OrderTimelineStepDto> statusTimeline) {
        return new OrderDetailDto(
            o.getId(), o.getOrderCode(), o.getBranchId(), o.getCustomerId(),
            o.getCustomerName(), o.getCustomerPhone(), o.getCustomerEmail(),
            o.getShippingAddress(), o.getChannel(),
            o.getOrderStatus(), o.getPaymentStatus(), o.getFulfillmentStatus(),
            o.getSubtotalVnd(), o.getDiscountVnd(), o.getShippingFeeVnd(), o.getTaxVnd(), o.getTotalVnd(),
            o.getNote(), o.getCreatedAt(), o.getUpdatedAt(), lines,
            o.getPromotionCode(), o.getCarrierCode(), o.getStockState(), o.isInvoiceRequested(),
            o.getInvoiceCompany(), o.getInvoiceTaxCode(), o.getInvoiceAddress(), o.getInvoiceEmail(), o.getCancelReason(),
            statusTimeline
        );
    }

    static OrderLineDto toLineDto(OrderLine l) {
        return new OrderLineDto(
            l.getId(), l.getVariantId(), l.getSkuSnapshot(), l.getNameSnapshot(),
            l.getSizeSnapshot(), l.getColorSnapshot(), l.getQuantity(),
            l.getUnitPriceVnd(), l.getDiscountVnd(), l.getTaxVnd(), l.getLineTotalVnd()
        );
    }
}
