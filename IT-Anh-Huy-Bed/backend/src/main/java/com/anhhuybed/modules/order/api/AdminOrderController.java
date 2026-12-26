package com.anhhuybed.modules.order.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import com.anhhuybed.modules.order.application.OrderDtos.OrderSummaryDto;
import com.anhhuybed.modules.order.application.OrderQueryService;
import com.anhhuybed.modules.order.domain.OrderStatus;
import com.anhhuybed.modules.payment.domain.PaymentStatus;
import java.time.Instant;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminOrderController {

    private final OrderQueryService orderQueryService;

    public AdminOrderController(OrderQueryService orderQueryService) {
        this.orderQueryService = orderQueryService;
    }

    @GetMapping("/orders")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<PageResponse<OrderSummaryDto>> listOrders(
        @AuthenticationPrincipal AuthPrincipal principal,
        @RequestParam(required = false) OrderStatus orderStatus,
        @RequestParam(required = false) PaymentStatus paymentStatus,
        @RequestParam(required = false) FulfillmentStatus fulfillmentStatus,
        @RequestParam(required = false) Long branchId,
        @RequestParam(required = false) Long customerId,
        @RequestParam(required = false) Instant fromDate,
        @RequestParam(required = false) Instant toDate,
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String tab,
        @RequestParam(required = false) String channel,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        PageRequest pageable = PageRequest.of(page, clamped, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ApiResponse.ok(orderQueryService.listAdminOrders(
            principal, orderStatus, paymentStatus, fulfillmentStatus, branchId, customerId, fromDate, toDate, q, pageable,
            new com.anhhuybed.modules.order.application.OrderQueryService.ListFilters(TABS.get(tab == null ? "" : tab), channel)
        ));
    }

    /** Sapo-style quick tabs on the order list. */
    static final java.util.Map<String, java.util.Set<OrderStatus>> TABS = java.util.Map.of(
        "DRAFT", java.util.EnumSet.of(OrderStatus.DRAFT),
        "NEW", java.util.EnumSet.of(OrderStatus.PENDING_CONFIRMATION),
        "IN_PROGRESS", java.util.EnumSet.of(OrderStatus.CONFIRMED, OrderStatus.PROCESSING),
        "COMPLETED", java.util.EnumSet.of(OrderStatus.COMPLETED),
        "CANCELLED", java.util.EnumSet.of(OrderStatus.CANCELLED));

    @GetMapping("/orders/tab-counts")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<java.util.Map<String, Long>> tabCounts(@AuthenticationPrincipal AuthPrincipal principal) {
        java.util.Map<String, Long> out = new java.util.LinkedHashMap<>();
        PageRequest one = PageRequest.of(0, 1);
        out.put("ALL", orderQueryService.listAdminOrders(principal, null, null, null, null, null, null, null, null, one, null).totalItems());
        for (var e : TABS.entrySet()) {
            out.put(e.getKey(), orderQueryService.listAdminOrders(principal, null, null, null, null, null, null, null, null, one,
                new com.anhhuybed.modules.order.application.OrderQueryService.ListFilters(e.getValue(), null)).totalItems());
        }
        return ApiResponse.ok(out);
    }

    @GetMapping("/orders/{id}")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<OrderDetailDto> getOrderDetail(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id
    ) {
        return ApiResponse.ok(orderQueryService.getAdminOrderDetail(principal, id));
    }

    @GetMapping("/customers/{customerId}/orders")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<PageResponse<OrderSummaryDto>> listCustomerOrders(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long customerId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        PageRequest pageable = PageRequest.of(page, clamped, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ApiResponse.ok(orderQueryService.listAdminOrders(
            principal, null, null, null, null, customerId, null, null, null, pageable
        ));
    }
}
