package com.anhhuybed.modules.order.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.order.application.OrderCommandService;
import com.anhhuybed.modules.order.application.OrderCommandService.CreateOrderRequest;
import com.anhhuybed.modules.order.application.OrderCommandService.HistoryEntry;
import com.anhhuybed.modules.order.application.OrderCommandService.Quote;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import com.anhhuybed.modules.order.domain.OrderStatus;
import com.anhhuybed.modules.payment.domain.PaymentStatus;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class OrderCommandController {

    private final OrderCommandService orders;

    public OrderCommandController(OrderCommandService orders) {
        this.orders = orders;
    }

    public record StatusChangeRequest(@NotNull OrderStatus status, String note) {}
    public record PaymentStatusChangeRequest(@NotNull PaymentStatus status, String note) {}

    // ---- storefront ----
    @PostMapping("/quotes")
    public ApiResponse<Quote> publicQuote(@AuthenticationPrincipal AuthPrincipal p, @RequestBody CreateOrderRequest req) {
        // Public callers never choose their price group, channel or shipping fee: those are staff-only.
        AuthPrincipal customer = p != null && p.actorType() == com.anhhuybed.common.security.ActorType.CUSTOMER ? p : null;
        CreateOrderRequest safe = new CreateOrderRequest("WEB", customer == null ? null : customer.id(), null, req.customerName(), req.customerPhone(), null,
            req.shippingAddress(), req.province(), req.lines(), req.promotionCode(), null, null, null, false, null, null, null, null, null, null);
        return ApiResponse.ok(orders.quote(safe, false));
    }

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<OrderDetailDto> publicCreate(@AuthenticationPrincipal AuthPrincipal p, @RequestBody CreateOrderRequest req,
        @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @RequestParam(value = "payment", required = false) String payment, HttpServletRequest http) {
        // A logged-in customer orders as themselves; staff tokens are not accepted here.
        AuthPrincipal customer = p != null && p.actorType() == com.anhhuybed.common.security.ActorType.CUSTOMER ? p : null;
        CreateOrderRequest safe = new CreateOrderRequest("WEB", customer == null ? null : customer.id(), null,
            req.customerName(), req.customerPhone(), req.customerEmail(), req.shippingAddress(), req.province(), req.lines(),
            req.promotionCode(), null, null, req.note(), false, req.invoiceRequested(), req.invoiceCompany(),
            req.invoiceTaxCode(), req.invoiceAddress(), req.invoiceEmail(), null);
        OrderDetailDto created = orders.create(customer, safe, key, http.getRemoteAddr());
        if ("QR".equals(payment) || "COD".equals(payment) || "MOMO".equals(payment)) {
            orders.setPreferredPayment(created.id(), payment);
        }
        return ApiResponse.ok(created);
    }

    // ---- admin ----
    @GetMapping("/admin/orders/next-code")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<String> nextCode() {
        return ApiResponse.ok(orders.peekNextOrderCode());
    }

    @PostMapping("/admin/orders/quote")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Quote> adminQuote(@RequestBody CreateOrderRequest req) {
        return ApiResponse.ok(orders.quote(req, true));
    }

    @PostMapping("/admin/orders")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<OrderDetailDto> adminCreate(@AuthenticationPrincipal AuthPrincipal p, @RequestBody CreateOrderRequest req,
        @RequestHeader(value = "Idempotency-Key", required = false) String key, HttpServletRequest http) {
        return ApiResponse.ok(orders.create(p, req, key, http.getRemoteAddr()));
    }

    @PatchMapping("/admin/orders/{id}/status")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<OrderDetailDto> changeStatus(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody StatusChangeRequest req, HttpServletRequest http) {
        return ApiResponse.ok(orders.changeStatus(p, id, req.status(), req.note(), http.getRemoteAddr()));
    }

    @PatchMapping("/admin/orders/{id}/payment-status")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<OrderDetailDto> changePayment(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody PaymentStatusChangeRequest req, HttpServletRequest http) {
        return ApiResponse.ok(orders.changePaymentStatus(p, id, req.status(), req.note(), http.getRemoteAddr()));
    }

    @GetMapping("/admin/orders/{id}/history")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<List<HistoryEntry>> history(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(orders.history(p, id));
    }
}
