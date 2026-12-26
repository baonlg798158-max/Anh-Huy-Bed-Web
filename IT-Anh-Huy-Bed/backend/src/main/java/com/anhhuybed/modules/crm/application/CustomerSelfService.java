package com.anhhuybed.modules.crm.application;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.crm.application.CustomerDtos.AddressUpsertRequest;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerAddressDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerGroupDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.CustomerProfileDto;
import com.anhhuybed.modules.crm.application.CustomerDtos.UpdateProfileRequest;
import com.anhhuybed.modules.crm.domain.Customer;
import com.anhhuybed.modules.crm.domain.CustomerAddress;
import com.anhhuybed.modules.crm.infrastructure.CustomerAddressRepository;
import com.anhhuybed.modules.crm.infrastructure.CustomerRepository;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomerSelfService {

    private final CustomerRepository customerRepository;
    private final CustomerAddressRepository addressRepository;

    public CustomerSelfService(
        CustomerRepository customerRepository,
        CustomerAddressRepository addressRepository
    ) {
        this.customerRepository = customerRepository;
        this.addressRepository = addressRepository;
    }

    @Transactional(readOnly = true)
    public CustomerProfileDto getProfile(AuthPrincipal principal) {
        Long customerId = requireCustomerId(principal);
        Customer customer = customerRepository.findById(customerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản khách hàng"));
        return toProfileDto(customer);
    }

    @Transactional
    public CustomerProfileDto updateProfile(AuthPrincipal principal, UpdateProfileRequest req) {
        Long customerId = requireCustomerId(principal);
        Customer customer = customerRepository.findById(customerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản khách hàng"));

        String email = normalizeOptional(req.email());
        if (email != null) {
            email = email.toLowerCase(Locale.ROOT);
            if (customerRepository.existsByEmailIgnoreCaseAndIdNot(email, customerId)) {
                throw new ConflictException("Email đã được sử dụng bởi tài khoản khác");
            }
        }

        customer.setFullName(req.fullName().trim());
        customer.setEmail(email);
        if (req.marketingConsent() != null) {
            customer.setMarketingConsent(req.marketingConsent());
        }
        customer.setUpdatedAt(Instant.now());
        Customer saved = customerRepository.save(customer);
        return toProfileDto(saved);
    }

    @Transactional(readOnly = true)
    public List<CustomerAddressDto> listAddresses(AuthPrincipal principal) {
        Long customerId = requireCustomerId(principal);
        return addressRepository.findByCustomerIdOrderByDefaultAddressDescIdDesc(customerId).stream()
            .map(CustomerSelfService::toAddressDto)
            .toList();
    }

    @Transactional
    public CustomerAddressDto createAddress(AuthPrincipal principal, AddressUpsertRequest req) {
        Long customerId = requireCustomerId(principal);
        boolean isDefault = Boolean.TRUE.equals(req.defaultAddress());
        if (isDefault) {
            clearDefaultAddresses(customerId);
        }

        CustomerAddress addr = new CustomerAddress();
        addr.setCustomerId(customerId);
        applyAddressFields(addr, req, isDefault);
        CustomerAddress saved = addressRepository.save(addr);
        return toAddressDto(saved);
    }

    @Transactional
    public CustomerAddressDto updateAddress(AuthPrincipal principal, Long addressId, AddressUpsertRequest req) {
        Long customerId = requireCustomerId(principal);
        CustomerAddress addr = addressRepository.findByIdAndCustomerId(addressId, customerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy địa chỉ"));

        boolean isDefault = req.defaultAddress() != null ? req.defaultAddress() : addr.isDefaultAddress();
        if (isDefault && !addr.isDefaultAddress()) {
            clearDefaultAddresses(customerId);
        }

        applyAddressFields(addr, req, isDefault);
        CustomerAddress saved = addressRepository.save(addr);
        return toAddressDto(saved);
    }

    @Transactional
    public void deleteAddress(AuthPrincipal principal, Long addressId) {
        Long customerId = requireCustomerId(principal);
        CustomerAddress addr = addressRepository.findByIdAndCustomerId(addressId, customerId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy địa chỉ"));
        addressRepository.delete(addr);
    }

    private void clearDefaultAddresses(Long customerId) {
        List<CustomerAddress> existing = addressRepository.findByCustomerIdOrderByDefaultAddressDescIdDesc(customerId);
        for (CustomerAddress a : existing) {
            if (a.isDefaultAddress()) {
                a.setDefaultAddress(false);
                addressRepository.save(a);
            }
        }
    }

    private static Long requireCustomerId(AuthPrincipal principal) {
        if (principal == null || principal.actorType() != ActorType.CUSTOMER || principal.id() == null) {
            throw new ForbiddenException("Chỉ tài khoản khách hàng mới có quyền truy cập");
        }
        return principal.id();
    }

    private static void applyAddressFields(CustomerAddress addr, AddressUpsertRequest req, boolean isDefault) {
        addr.setRecipientName(req.recipientName().trim());
        addr.setPhone(req.phone().trim());
        addr.setProvince(normalizeOptional(req.province()));
        addr.setDistrict(normalizeOptional(req.district()));
        addr.setWard(normalizeOptional(req.ward()));
        addr.setStreetAddress(req.streetAddress().trim());
        addr.setDefaultAddress(isDefault);
    }

    private static CustomerProfileDto toProfileDto(Customer c) {
        List<CustomerGroupDto> groups = c.getGroups().stream()
            .map(g -> new CustomerGroupDto(g.getId(), g.getCode(), g.getName(), g.getDescription(), g.getGroupType(), g.getCreatedAt()))
            .toList();
        return new CustomerProfileDto(
            c.getId(), c.getEmail(), c.getPhone(), c.getFullName(), c.getStatus(),
            c.isMarketingConsent(), c.getLastLoginAt(), c.getCreatedAt(), groups
        );
    }

    public static CustomerAddressDto toAddressDto(CustomerAddress a) {
        return new CustomerAddressDto(
            a.getId(), a.getRecipientName(), a.getPhone(), a.getProvince(),
            a.getDistrict(), a.getWard(), a.getStreetAddress(), a.isDefaultAddress(), a.getCreatedAt()
        );
    }

    private static String normalizeOptional(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
