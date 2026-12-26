package com.anhhuybed.modules.fulfillment.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.fulfillment.application.FulfillmentService;
import com.anhhuybed.modules.fulfillment.application.FulfillmentService.CreateFulfillmentCommand;
import com.anhhuybed.modules.fulfillment.application.FulfillmentService.FulfillmentResult;
import com.anhhuybed.modules.fulfillment.application.FulfillmentService.UpdateFulfillmentStatusCommand;
import com.anhhuybed.modules.fulfillment.domain.Fulfillment;
import com.anhhuybed.modules.fulfillment.domain.Shipment;
import com.anhhuybed.modules.fulfillment.domain.ShipmentStatus;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminFulfillmentController {

    private final FulfillmentService fulfillmentService;

    public AdminFulfillmentController(FulfillmentService fulfillmentService) {
        this.fulfillmentService = fulfillmentService;
    }

    public record CreateFulfillmentRequest(
        @NotNull Long warehouseId,
        String carrierCode,
        String trackingNumber,
        Long shippingFeeVnd,
        Long codAmountVnd,
        String note
    ) {}

    public record UpdateFulfillmentStatusRequest(
        @NotBlank String status,
        String carrierCode,
        String trackingNumber,
        String note
    ) {}

    @GetMapping("/orders/{orderId}/fulfillments")
    @PreAuthorize("hasAnyAuthority('FULFILLMENT_READ', 'ORDER_READ')")
    public ApiResponse<List<Fulfillment>> listOrderFulfillments(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long orderId
    ) {
        return ApiResponse.ok(fulfillmentService.listOrderFulfillments(principal, orderId));
    }

    @PostMapping("/orders/{orderId}/fulfillments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyAuthority('FULFILLMENT_WRITE', 'ORDER_WRITE')")
    public ApiResponse<FulfillmentResult> createFulfillment(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long orderId,
        @Valid @RequestBody CreateFulfillmentRequest request,
        HttpServletRequest httpReq
    ) {
        CreateFulfillmentCommand cmd = new CreateFulfillmentCommand(
            request.warehouseId(), request.carrierCode(), request.trackingNumber(),
            request.shippingFeeVnd(), request.codAmountVnd(), request.note()
        );
        return ApiResponse.ok(fulfillmentService.createFulfillment(principal, orderId, cmd, httpReq.getRemoteAddr()));
    }

    @PatchMapping("/fulfillments/{id}/status")
    @PreAuthorize("hasAnyAuthority('FULFILLMENT_WRITE', 'ORDER_WRITE')")
    public ApiResponse<FulfillmentResult> updateFulfillmentStatus(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        @Valid @RequestBody UpdateFulfillmentStatusRequest request,
        HttpServletRequest httpReq
    ) {
        UpdateFulfillmentStatusCommand cmd = new UpdateFulfillmentStatusCommand(
            request.status(), request.carrierCode(), request.trackingNumber(), request.note()
        );
        return ApiResponse.ok(fulfillmentService.updateFulfillmentStatus(principal, id, cmd, httpReq.getRemoteAddr()));
    }

    @GetMapping("/shipments")
    @PreAuthorize("hasAnyAuthority('FULFILLMENT_READ', 'ORDER_READ')")
    public ApiResponse<PageResponse<Shipment>> listShipments(
        @RequestParam(required = false) ShipmentStatus status,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        PageRequest pageable = PageRequest.of(page, clamped, Sort.by(Sort.Direction.DESC, "createdAt"));
        return ApiResponse.ok(fulfillmentService.listShipments(status, pageable));
    }
}
