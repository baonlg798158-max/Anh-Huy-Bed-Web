package com.anhhuybed.modules.order.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.order.application.OrderDtos.OrderDetailDto;
import com.anhhuybed.modules.order.application.OrderOpsService;
import com.anhhuybed.modules.order.application.OrderOpsService.Extras;
import com.anhhuybed.modules.order.application.OrderOpsService.MetaRequest;
import com.anhhuybed.modules.order.application.OrderOpsService.ReceiveRequest;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/orders/{id}")
public class AdminOrderOpsController {

    private final OrderOpsService ops;

    public AdminOrderOpsController(OrderOpsService ops) {
        this.ops = ops;
    }

    @GetMapping("/extras")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<Extras> extras(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(ops.extras(p, id));
    }

    @PostMapping("/payments")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Extras> receive(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody ReceiveRequest body, HttpServletRequest req) {
        return ApiResponse.ok(ops.receive(p, id, body, req.getRemoteAddr()));
    }

    @PutMapping("/meta")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Extras> meta(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody MetaRequest body, HttpServletRequest req) {
        return ApiResponse.ok(ops.updateMeta(p, id, body, req.getRemoteAddr()));
    }

    @PostMapping("/copy")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<OrderDetailDto> copy(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(ops.copy(p, id, req.getRemoteAddr()));
    }
}
