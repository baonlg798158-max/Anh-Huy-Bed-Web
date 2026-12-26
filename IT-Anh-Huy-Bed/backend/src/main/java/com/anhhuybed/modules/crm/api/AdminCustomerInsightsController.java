package com.anhhuybed.modules.crm.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.crm.application.CustomerInsightsService;
import com.anhhuybed.modules.crm.application.CustomerInsightsService.AutoGroup;
import com.anhhuybed.modules.crm.application.CustomerInsightsService.Profile;
import com.anhhuybed.modules.crm.application.CustomerInsightsService.ProfileRequest;
import com.anhhuybed.modules.crm.application.CustomerInsightsService.RuleRequest;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminCustomerInsightsController {

    private final CustomerInsightsService insights;

    public AdminCustomerInsightsController(CustomerInsightsService insights) {
        this.insights = insights;
    }

    @GetMapping("/customer-groups/rules")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<List<AutoGroup>> groups() {
        return ApiResponse.ok(insights.groups());
    }

    @PutMapping("/customer-groups/{id}/rule")
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<List<AutoGroup>> rule(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody RuleRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(insights.setRule(p, id, b, req.getRemoteAddr()));
    }

    @PostMapping("/customer-groups/recompute")
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<List<AutoGroup>> recompute() {
        insights.recompute(null);
        return ApiResponse.ok(insights.groups());
    }

    @GetMapping("/customers/debtors")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<List<CustomerInsightsService.Debtor>> debtors() {
        return ApiResponse.ok(insights.debtors());
    }

    @GetMapping("/customers/{id}/profile")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<Profile> profile(@PathVariable Long id) {
        return ApiResponse.ok(insights.profile(id));
    }

    @PutMapping("/customers/{id}/profile")
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<Profile> updateProfile(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody ProfileRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(insights.updateProfile(p, id, b, req.getRemoteAddr()));
    }
}
