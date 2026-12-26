package com.anhhuybed.modules.pricing;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.pricing.PriceListService.GroupPrice;
import com.anhhuybed.modules.pricing.PriceListService.GroupPriceRequest;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/price-lists")
public class AdminPriceListController {

    private final PriceListService prices;

    public AdminPriceListController(PriceListService prices) {
        this.prices = prices;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<List<GroupPrice>> list(@RequestParam(required = false) Long groupId, @RequestParam(required = false) List<Long> variantIds) {
        if (groupId != null) return ApiResponse.ok(prices.forGroup(groupId));
        return ApiResponse.ok(prices.forVariants(variantIds == null ? List.of() : variantIds));
    }

    @PutMapping
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<String> save(@AuthenticationPrincipal AuthPrincipal p, @RequestBody List<GroupPriceRequest> items, HttpServletRequest req) {
        prices.save(p, items, req.getRemoteAddr());
        return ApiResponse.ok("Đã lưu bảng giá");
    }
}
