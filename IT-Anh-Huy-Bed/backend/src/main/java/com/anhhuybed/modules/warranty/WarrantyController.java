package com.anhhuybed.modules.warranty;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.warranty.WarrantyService.Claim;
import com.anhhuybed.modules.warranty.WarrantyService.ClaimRequest;
import com.anhhuybed.modules.warranty.WarrantyService.PublicWarranty;
import com.anhhuybed.modules.warranty.WarrantyService.Warranty;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class WarrantyController {

    private final WarrantyService warranties;

    public WarrantyController(WarrantyService warranties) {
        this.warranties = warranties;
    }

    @GetMapping("/warranties/lookup")
    public ApiResponse<List<PublicWarranty>> lookup(@RequestParam String phone, @RequestParam String code) {
        return ApiResponse.ok(warranties.lookup(phone, code));
    }

    @GetMapping("/admin/warranties")
    @PreAuthorize("hasAuthority('ORDER_READ')")
    public ApiResponse<List<Warranty>> search(@RequestParam(required = false) String q) {
        return ApiResponse.ok(warranties.search(q));
    }

    @PostMapping("/admin/warranties/{id}/claims")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<Claim> addClaim(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody ClaimRequest body, HttpServletRequest req) {
        return ApiResponse.ok(warranties.addClaim(p, id, body, req.getRemoteAddr()));
    }

    @PutMapping("/admin/warranty-claims/{claimId}")
    @PreAuthorize("hasAuthority('ORDER_WRITE')")
    public ApiResponse<String> updateClaim(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long claimId,
        @RequestBody ClaimRequest body, HttpServletRequest req) {
        warranties.updateClaim(p, claimId, body, req.getRemoteAddr());
        return ApiResponse.ok("Đã cập nhật yêu cầu bảo hành");
    }
}
