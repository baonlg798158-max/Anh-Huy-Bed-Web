package com.anhhuybed.modules.order.api;

import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.order.application.OrderDtos.PublicOrderLookupDto;
import com.anhhuybed.modules.order.application.OrderQueryService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
@RequestMapping("/api/v1/orders")
public class PublicOrderLookupController {

    private final OrderQueryService orderQueryService;

    public PublicOrderLookupController(OrderQueryService orderQueryService) {
        this.orderQueryService = orderQueryService;
    }

    @GetMapping("/lookup")
    public ApiResponse<PublicOrderLookupDto> lookup(
        @RequestParam @NotBlank String orderCode,
        @RequestParam @NotBlank String phone
    ) {
        return ApiResponse.ok(orderQueryService.lookupOrder(orderCode, phone));
    }
}
