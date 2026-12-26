package com.anhhuybed.modules.order.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import com.anhhuybed.modules.order.application.OrderDtos.OrderSummaryDto;
import com.anhhuybed.modules.order.application.OrderQueryService;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me/orders")
public class CustomerOrderController {

    private final OrderQueryService orderQueryService;

    public CustomerOrderController(OrderQueryService orderQueryService) {
        this.orderQueryService = orderQueryService;
    }

    @GetMapping
    public ApiResponse<PageResponse<OrderSummaryDto>> listMyOrders(
        @AuthenticationPrincipal AuthPrincipal principal,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        return ApiResponse.ok(orderQueryService.listCustomerOrders(principal, PageRequest.of(page, clamped)));
    }

    @GetMapping("/{orderCode}")
    public ApiResponse<OrderDetailDto> getMyOrderDetail(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable String orderCode
    ) {
        return ApiResponse.ok(orderQueryService.getCustomerOrderDetail(principal, orderCode));
    }
}
