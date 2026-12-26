package com.anhhuybed.modules.promotion;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.promotion.PromotionService.Promotion;
import com.anhhuybed.modules.promotion.PromotionService.PromotionRequest;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminPromotionController {

    private final PromotionService promotions;

    public AdminPromotionController(PromotionService promotions) {
        this.promotions = promotions;
    }

    @GetMapping("/promotions")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<List<Promotion>> list() {
        return ApiResponse.ok(promotions.list());
    }

    @GetMapping("/promotions/{id}")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<Promotion> get(@PathVariable Long id) {
        return ApiResponse.ok(promotions.get(id));
    }

    @GetMapping("/promotions/{id}/labels")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<java.util.Map<String, java.util.Map<Long, String>>> labels(@PathVariable Long id) {
        return ApiResponse.ok(promotions.targetLabels(id));
    }

    public record ActiveRequest(Boolean active) {}

    @PostMapping("/promotions/{id}/active")
    @PreAuthorize("hasAuthority('PROMOTION_WRITE')")
    public ApiResponse<Promotion> setActive(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody ActiveRequest body, HttpServletRequest req) {
        return ApiResponse.ok(promotions.setActive(p, id, body != null && Boolean.TRUE.equals(body.active()), req.getRemoteAddr()));
    }

    @PostMapping("/promotions")
    @PreAuthorize("hasAuthority('PROMOTION_WRITE')")
    public ApiResponse<Promotion> create(@AuthenticationPrincipal AuthPrincipal p, @RequestBody PromotionRequest body, HttpServletRequest req) {
        return ApiResponse.ok(promotions.save(p, null, body, req.getRemoteAddr()));
    }

    @PutMapping("/promotions/{id}")
    @PreAuthorize("hasAuthority('PROMOTION_WRITE')")
    public ApiResponse<Promotion> update(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody PromotionRequest body, HttpServletRequest req) {
        return ApiResponse.ok(promotions.save(p, id, body, req.getRemoteAddr()));
    }

    @DeleteMapping("/promotions/{id}")
    @PreAuthorize("hasAuthority('PROMOTION_WRITE')")
    public ApiResponse<String> delete(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        promotions.delete(p, id, req.getRemoteAddr());
        return ApiResponse.ok("Đã xóa khuyến mại");
    }

    @GetMapping("/orders/{id}/promotions")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<List<PromotionService.OrderPromotion>> forOrder(@PathVariable Long id) {
        return ApiResponse.ok(promotions.forOrder(id));
    }
}
