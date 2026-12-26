package com.anhhuybed.modules.crm.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.crm.application.CustomerDtos.AddressUpsertRequest;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerAddressDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerProfileDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.UpdateProfileRequest;
import com.anhhuybed.modules.crm.application.CustomerSelfService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
public class CustomerMeController {

    private final CustomerSelfService selfService;

    public CustomerMeController(CustomerSelfService selfService) {
        this.selfService = selfService;
    }

    @GetMapping("/profile")
    public ApiResponse<CustomerProfileDto> getProfile(@AuthenticationPrincipal AuthPrincipal principal) {
        return ApiResponse.ok(selfService.getProfile(principal));
    }

    @PutMapping("/profile")
    public ApiResponse<CustomerProfileDto> updateProfile(
        @AuthenticationPrincipal AuthPrincipal principal,
        @Valid @RequestBody UpdateProfileRequest request
    ) {
        return ApiResponse.ok(selfService.updateProfile(principal, request));
    }

    @GetMapping("/addresses")
    public ApiResponse<List<CustomerAddressDto>> listAddresses(@AuthenticationPrincipal AuthPrincipal principal) {
        return ApiResponse.ok(selfService.listAddresses(principal));
    }

    @PostMapping("/addresses")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CustomerAddressDto> createAddress(
        @AuthenticationPrincipal AuthPrincipal principal,
        @Valid @RequestBody AddressUpsertRequest request
    ) {
        return ApiResponse.ok(selfService.createAddress(principal, request));
    }

    @PutMapping("/addresses/{id}")
    public ApiResponse<CustomerAddressDto> updateAddress(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        @Valid @RequestBody AddressUpsertRequest request
    ) {
        return ApiResponse.ok(selfService.updateAddress(principal, id, request));
    }

    @DeleteMapping("/addresses/{id}")
    public ApiResponse<String> deleteAddress(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id
    ) {
        selfService.deleteAddress(principal, id);
        return ApiResponse.ok("Đã xóa địa chỉ");
    }
}
