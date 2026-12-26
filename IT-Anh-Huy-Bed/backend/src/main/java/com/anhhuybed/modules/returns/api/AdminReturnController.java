package com.anhhuybed.modules.returns.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.returns.application.ReturnService;
import com.anhhuybed.modules.returns.application.ReturnService.ActionRequest;
import com.anhhuybed.modules.returns.application.ReturnService.CreateRequest;
import com.anhhuybed.modules.returns.application.ReturnService.Detail;
import com.anhhuybed.modules.returns.application.ReturnService.RefundRequest;
import com.anhhuybed.modules.returns.application.ReturnService.ReturnableLine;
import com.anhhuybed.modules.returns.application.ReturnService.Summary;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminReturnController {

    private final ReturnService returns;

    public AdminReturnController(ReturnService returns) {
        this.returns = returns;
    }

    @GetMapping("/returns")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<PageResponse<Summary>> list(@AuthenticationPrincipal AuthPrincipal p,
        @RequestParam(required = false) String status, @RequestParam(required = false) Long orderId,
        @RequestParam(required = false) String q,
        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(returns.list(p, status, orderId, q, page, size));
    }

    @GetMapping("/returns/{id}")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<Detail> get(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(returns.detail(p, id));
    }

    @GetMapping("/orders/{orderId}/returnable")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<List<ReturnableLine>> returnable(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long orderId) {
        return ApiResponse.ok(returns.returnable(p, orderId));
    }

    @PostMapping("/returns")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Detail> create(@AuthenticationPrincipal AuthPrincipal p, @RequestBody CreateRequest body, HttpServletRequest req) {
        return ApiResponse.ok(returns.create(p, body, req.getRemoteAddr()));
    }

    @PostMapping("/returns/{id}/receive")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Detail> receive(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(returns.receive(p, id, req.getRemoteAddr()));
    }

    @PostMapping("/returns/{id}/refund")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Detail> refund(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody RefundRequest body, HttpServletRequest req) {
        return ApiResponse.ok(returns.refund(p, id, body, req.getRemoteAddr()));
    }

    @PostMapping("/returns/{id}/reject")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Detail> reject(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody(required = false) ActionRequest body, HttpServletRequest req) {
        return ApiResponse.ok(returns.reject(p, id, body, req.getRemoteAddr()));
    }

    @PostMapping("/returns/{id}/close")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Detail> close(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(returns.close(p, id, req.getRemoteAddr()));
    }
}
