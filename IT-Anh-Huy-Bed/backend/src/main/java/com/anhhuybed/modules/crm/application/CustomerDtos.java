package com.anhhuybed.modules.crm.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public final class CustomerDtos {
    private CustomerDtos() {}

    public record RegisterRequest(
        @NotBlank @Size(max = 150) String fullName,
        @NotBlank @Size(max = 20) String phone,
        @Email @Size(max = 160) String email,
        @NotBlank @Size(min = 6, max = 100) String password,
        Boolean marketingConsent
    ) {}

    public record LoginRequest(
        @NotBlank @JsonAlias({"identifier", "phone"}) String email,
        @NotBlank String password
    ) {}

    public record AuthTokenResponse(
        String accessToken,
        long expiresInSeconds,
        AuthPrincipal user
    ) {}

    public record CustomerGroupDto(
        Long id,
        String code,
        String name,
        String description,
        String groupType,
        Instant createdAt
    ) {}

    public record CustomerAddressDto(
        Long id,
        String recipientName,
        String phone,
        String province,
        String district,
        String ward,
        String streetAddress,
        boolean defaultAddress,
        Instant createdAt
    ) {}

    public record CustomerProfileDto(
        Long id,
        String email,
        String phone,
        String fullName,
        String status,
        boolean marketingConsent,
        Instant lastLoginAt,
        Instant createdAt,
        List<CustomerGroupDto> groups
    ) {}

    public record UpdateProfileRequest(
        @NotBlank @Size(max = 150) String fullName,
        @Email @Size(max = 160) String email,
        Boolean marketingConsent
    ) {}

    public record AddressUpsertRequest(
        @NotBlank @Size(max = 150) String recipientName,
        @NotBlank @Size(max = 20) String phone,
        @Size(max = 100) String province,
        @Size(max = 100) String district,
        @Size(max = 100) String ward,
        @NotBlank String streetAddress,
        Boolean defaultAddress
    ) {}

    public record AdminCustomerDetailDto(
        Long id,
        String email,
        String phone,
        String fullName,
        String status,
        boolean marketingConsent,
        String note,
        Instant lastLoginAt,
        Instant createdAt,
        Instant updatedAt,
        List<CustomerGroupDto> groups,
        List<CustomerAddressDto> addresses,
        boolean registered,
        long orderCount,
        long totalSpentVnd,
        Instant lastOrderAt,
        String lastAddress,
        long debtVnd,
        String tags
    ) {}

    public record AdminUpdateCustomerRequest(
        String note,
        String status,
        Set<Long> groupIds
    ) {}

    public record CustomerGroupUpsertRequest(
        @NotBlank @Size(max = 40) String code,
        @NotBlank @Size(max = 120) String name,
        String description,
        String groupType
    ) {}
}
