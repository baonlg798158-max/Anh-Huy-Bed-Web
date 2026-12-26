package com.anhhuybed.modules.crm.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.crm.application.AdminCustomerService;
import com.anhhuybed.modules.crm.application.CustomerDtos.AdminCustomerDetailDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.AdminUpdateCustomerRequest;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerGroupDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerGroupUpsertRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminCustomerController {

    private final AdminCustomerService adminCustomerService;

    public AdminCustomerController(AdminCustomerService adminCustomerService) {
        this.adminCustomerService = adminCustomerService;
    }

    @GetMapping("/customers")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<PageResponse<AdminCustomerDetailDto>> listCustomers(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) Long groupId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        PageRequest pageable = PageRequest.of(page, clamped, Sort.by(Sort.Direction.DESC, "id"));
        return ApiResponse.ok(adminCustomerService.listCustomers(q, groupId, pageable));
    }

    @GetMapping("/customers/{id}")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<AdminCustomerDetailDto> getCustomer(@PathVariable Long id) {
        return ApiResponse.ok(adminCustomerService.getCustomerDetail(id));
    }

    @PutMapping("/customers/{id}")
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<AdminCustomerDetailDto> updateCustomer(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        @Valid @RequestBody AdminUpdateCustomerRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(adminCustomerService.updateCustomer(principal, id, request, httpReq.getRemoteAddr()));
    }

    @GetMapping("/customer-groups")
    @PreAuthorize("hasAuthority('CUSTOMER_READ')")
    public ApiResponse<List<CustomerGroupDto>> listGroups() {
        return ApiResponse.ok(adminCustomerService.listGroups());
    }

    @PostMapping("/customer-groups")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<CustomerGroupDto> createGroup(
        @AuthenticationPrincipal AuthPrincipal principal,
        @Valid @RequestBody CustomerGroupUpsertRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(adminCustomerService.createGroup(principal, request, httpReq.getRemoteAddr()));
    }

    @DeleteMapping("/customer-groups/{id}")
    @PreAuthorize("hasAuthority('CUSTOMER_WRITE')")
    public ApiResponse<String> deleteGroup(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        HttpServletRequest httpReq
    ) {
        adminCustomerService.deleteGroup(principal, id, httpReq.getRemoteAddr());
        return ApiResponse.ok("Đã xóa nhóm khách hàng");
    }
}
