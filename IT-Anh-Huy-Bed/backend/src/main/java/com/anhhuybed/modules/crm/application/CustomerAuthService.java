package com.anhhuybed.modules.crm.application;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.security.JwtService;
import com.anhhuybed.common.web.ApiExceptions.AccountLockedException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.UnauthorizedException;
import com.anhhuybed.modules.auth.domain.RefreshToken;
import com.anhhuybed.modules.auth.infrastructure.RefreshTokenRepository;
import com.anhhuybed.modules.crm.application.CustomerDtos.RegisterRequest;
import com.anhhuybed.modules.crm.domain.Customer;
import com.anhhuybed.modules.crm.infrastructure.CustomerGroupRepository;
import com.anhhuybed.modules.crm.infrastructure.CustomerRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Set;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomerAuthService {

    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final long LOCK_MINUTES = 15;
    private static final String DEFAULT_GROUP_CODE = "KHACH_MOI";

    private final CustomerRepository customerRepository;
    private final CustomerGroupRepository groupRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public CustomerAuthService(
        CustomerRepository customerRepository,
        CustomerGroupRepository groupRepository,
        RefreshTokenRepository refreshTokenRepository,
        PasswordEncoder passwordEncoder,
        JwtService jwtService
    ) {
        this.customerRepository = customerRepository;
        this.groupRepository = groupRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    public record AuthResult(String accessToken, String refreshToken, long expiresInSeconds, AuthPrincipal user) {}

    @Transactional
    public AuthResult register(RegisterRequest req) {
        String phone = req.phone().trim();
        String email = (req.email() == null || req.email().isBlank())
            ? null
            : req.email().trim().toLowerCase(Locale.ROOT);

        // Security: Do NOT silently transfer a prior guest's order/address history without phone OTP ownership proof.
        Customer existingByPhone = customerRepository.findByPhone(phone).orElse(null);
        if (existingByPhone != null) {
            if (existingByPhone.getPasswordHash() != null) {
                throw new ConflictException("Số điện thoại đã được đăng ký");
            }
            throw new ConflictException("Số điện thoại này đã có đơn mua trước đó. Vui lòng liên hệ cửa hàng để xác minh và kích hoạt tài khoản.");
        }
        if (email != null && customerRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new ConflictException("Email đã được đăng ký");
        }

        Customer customer = new Customer();
        customer.setFullName(req.fullName().trim());
        customer.setPhone(phone);
        customer.setEmail(email);
        customer.setPasswordHash(passwordEncoder.encode(req.password()));
        customer.setStatus("ACTIVE");
        customer.setMarketingConsent(Boolean.TRUE.equals(req.marketingConsent()));
        customer.setLastLoginAt(Instant.now());

        if (customer.getGroups().isEmpty()) {
            groupRepository.findByCode(DEFAULT_GROUP_CODE).ifPresent(group -> customer.getGroups().add(group));
        }

        Customer saved = customerRepository.save(customer);
        return issueTokens(saved);
    }

    @Transactional(noRollbackFor = {UnauthorizedException.class, AccountLockedException.class})
    public AuthResult login(String identifier, String rawPassword) {
        String key = identifier == null ? "" : identifier.trim();
        Customer customer = customerRepository.findByEmailIgnoreCase(key)
            .or(() -> customerRepository.findByPhone(key))
            .orElseThrow(() -> new UnauthorizedException("Thông tin đăng nhập không chính xác"));

        if (!"ACTIVE".equals(customer.getStatus())) {
            throw new UnauthorizedException("Tài khoản khách hàng đã bị khóa hoặc vô hiệu hóa");
        }

        if (customer.getLockedUntil() != null && customer.getLockedUntil().isAfter(Instant.now())) {
            throw new AccountLockedException("Tài khoản tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau.");
        }

        if (customer.getPasswordHash() == null || !passwordEncoder.matches(rawPassword, customer.getPasswordHash())) {
            int nextAttempts = customer.getFailedLoginCount() + 1;
            customer.setFailedLoginCount(nextAttempts);
            if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
                customer.setLockedUntil(Instant.now().plus(LOCK_MINUTES, ChronoUnit.MINUTES));
            }
            customer.setUpdatedAt(Instant.now());
            customerRepository.save(customer);
            throw new UnauthorizedException("Thông tin đăng nhập không chính xác");
        }

        customer.setFailedLoginCount(0);
        customer.setLockedUntil(null);
        customer.setLastLoginAt(Instant.now());
        customer.setUpdatedAt(Instant.now());
        customerRepository.save(customer);

        return issueTokens(customer);
    }

    @Transactional
    public AuthResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new UnauthorizedException("Thiếu refresh token");
        }
        String hash = jwtService.hashRefreshToken(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
            .filter(t -> ActorType.CUSTOMER.name().equals(t.getActorType()))
            .filter(t -> t.getRevokedAt() == null && t.getExpiresAt().isAfter(Instant.now()))
            .orElseThrow(() -> new UnauthorizedException("Refresh token không hợp lệ hoặc đã hết hạn"));

        Customer customer = customerRepository.findById(existing.getActorId())
            .filter(c -> "ACTIVE".equals(c.getStatus()))
            .orElseThrow(() -> new UnauthorizedException("Tài khoản không khả dụng"));

        existing.setRevokedAt(Instant.now());
        refreshTokenRepository.save(existing);

        return issueTokens(customer);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        refreshTokenRepository.findByTokenHash(jwtService.hashRefreshToken(rawRefreshToken))
            .filter(t -> ActorType.CUSTOMER.name().equals(t.getActorType()))
            .ifPresent(rt -> {
                rt.setRevokedAt(Instant.now());
                refreshTokenRepository.save(rt);
            });
    }

    private AuthResult issueTokens(Customer customer) {
        AuthPrincipal principal = buildPrincipal(customer);
        String accessToken = jwtService.createAccessToken(principal);
        String rawRefresh = jwtService.generateOpaqueRefreshToken();

        RefreshToken rt = new RefreshToken();
        rt.setActorType(ActorType.CUSTOMER.name());
        rt.setActorId(customer.getId());
        rt.setTokenHash(jwtService.hashRefreshToken(rawRefresh));
        rt.setExpiresAt(Instant.now().plusSeconds(jwtService.getRefreshTtlSeconds()));
        refreshTokenRepository.save(rt);

        return new AuthResult(accessToken, rawRefresh, jwtService.getAccessTtlSeconds(), principal);
    }

    public static AuthPrincipal buildPrincipal(Customer customer) {
        return new AuthPrincipal(
            customer.getId(),
            ActorType.CUSTOMER,
            customer.getEmail(),
            customer.getFullName(),
            Set.of("CUSTOMER"),
            Set.of(),
            Set.of()
        );
    }
}
