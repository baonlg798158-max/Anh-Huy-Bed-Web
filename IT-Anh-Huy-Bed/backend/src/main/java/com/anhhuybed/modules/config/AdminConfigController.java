package com.anhhuybed.modules.config;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.config.ConfigService.AttributeValue;
import com.anhhuybed.modules.config.ConfigService.AttributeValueRequest;
import com.anhhuybed.modules.config.ConfigService.Carrier;
import com.anhhuybed.modules.config.ConfigService.CarrierRequest;
import com.anhhuybed.modules.config.ConfigService.ShippingRate;
import com.anhhuybed.modules.config.ConfigService.ShippingRateRequest;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminConfigController {

    private final ConfigService config;

    public AdminConfigController(ConfigService config) {
        this.config = config;
    }

    @GetMapping("/settings")
    @PreAuthorize("hasAuthority('ORDER_READ') or hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<Map<String, String>> settings() {
        return ApiResponse.ok(config.settings());
    }

    @PutMapping("/settings")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<Map<String, String>> updateSettings(@AuthenticationPrincipal AuthPrincipal p,
        @RequestBody Map<String, String> body, HttpServletRequest req) {
        return ApiResponse.ok(config.updateSettings(p, body, req.getRemoteAddr()));
    }

    @GetMapping("/attributes")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<List<AttributeValue>> attributes(@RequestParam(required = false) String type) {
        return ApiResponse.ok(config.attributes(type == null || type.isBlank() ? null : type.trim().toUpperCase()));
    }

    @PostMapping("/attributes")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<AttributeValue> createAttribute(@AuthenticationPrincipal AuthPrincipal p,
        @RequestBody AttributeValueRequest body, HttpServletRequest req) {
        return ApiResponse.ok(config.saveAttribute(p, null, body, req.getRemoteAddr()));
    }

    @PutMapping("/attributes/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<AttributeValue> updateAttribute(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody AttributeValueRequest body, HttpServletRequest req) {
        return ApiResponse.ok(config.saveAttribute(p, id, body, req.getRemoteAddr()));
    }

    @DeleteMapping("/attributes/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<String> deleteAttribute(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        config.deleteAttribute(p, id, req.getRemoteAddr());
        return ApiResponse.ok("Đã xóa thuộc tính");
    }

    @GetMapping("/shipping/carriers")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<List<Carrier>> carriers() {
        return ApiResponse.ok(config.carriers());
    }

    @PostMapping("/shipping/carriers")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<Carrier> createCarrier(@AuthenticationPrincipal AuthPrincipal p, @RequestBody CarrierRequest body, HttpServletRequest req) {
        return ApiResponse.ok(config.saveCarrier(p, null, body, req.getRemoteAddr()));
    }

    @PutMapping("/shipping/carriers/{id}")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<Carrier> updateCarrier(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody CarrierRequest body, HttpServletRequest req) {
        return ApiResponse.ok(config.saveCarrier(p, id, body, req.getRemoteAddr()));
    }

    @GetMapping("/shipping/rates")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<List<ShippingRate>> rates() {
        return ApiResponse.ok(config.shippingRates());
    }

    @GetMapping("/shipping/suggest")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<Long> suggest(@RequestParam(required = false) String province, @RequestParam long subtotalVnd) {
        return ApiResponse.ok(config.suggestShippingFee(province, subtotalVnd));
    }

    @PostMapping("/shipping/rates")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<ShippingRate> createRate(@AuthenticationPrincipal AuthPrincipal p, @RequestBody ShippingRateRequest body, HttpServletRequest req) {
        return ApiResponse.ok(config.saveShippingRate(p, null, body, req.getRemoteAddr()));
    }

    @PutMapping("/shipping/rates/{id}")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<ShippingRate> updateRate(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody ShippingRateRequest body, HttpServletRequest req) {
        return ApiResponse.ok(config.saveShippingRate(p, id, body, req.getRemoteAddr()));
    }

    @DeleteMapping("/shipping/rates/{id}")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<String> deleteRate(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        config.deleteShippingRate(p, id, req.getRemoteAddr());
        return ApiResponse.ok("Đã xóa biểu phí");
    }
}
