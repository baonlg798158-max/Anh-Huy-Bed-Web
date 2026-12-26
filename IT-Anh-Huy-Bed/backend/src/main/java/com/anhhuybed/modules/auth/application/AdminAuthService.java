package com.anhhuybed.modules.auth.application;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.security.JwtService;
import com.anhhuybed.common.web.ApiExceptions.AccountLockedException;
import com.anhhuybed.common.web.ApiExceptions.UnauthorizedException;
import com.anhhuybed.modules.auth.domain.Permission;
import com.anhhuybed.modules.auth.domain.RefreshToken;
import com.anhhuybed.modules.auth.domain.Role;
import com.anhhuybed.modules.auth.domain.StaffUser;
import com.anhhuybed.modules.auth.infrastructure.RefreshTokenRepository;
import com.anhhuybed.modules.auth.infrastructure.RoleRepository;
import com.anhhuybed.modules.auth.infrastructure.StaffUserRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminAuthService {

    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final long LOCK_MINUTES = 15;

    private final StaffUserRepository staffUserRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditLogService auditLogService;

    public AdminAuthService(
        StaffUserRepository staffUserRepository,
        RoleRepository roleRepository,
        RefreshTokenRepository refreshTokenRepository,
        PasswordEncoder passwordEncoder,
        JwtService jwtService,
        AuditLogService auditLogService
    ) {
        this.staffUserRepository = staffUserRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.auditLogService = auditLogService;
    }

    public record AuthResult(String accessToken, String refreshToken, long expiresInSeconds, AuthPrincipal user) {}

    @Transactional(noRollbackFor = {UnauthorizedException.class, AccountLockedException.class})
    public AuthResult login(String email, String rawPassword, String ipAddress) {
        String id = email.trim();
        StaffUser staff = (id.contains("@") ? staffUserRepository.findByEmailIgnoreCase(id)
                : staffUserRepository.findByStaffCode(id.toUpperCase(java.util.Locale.ROOT)))
            .orElseThrow(() -> new UnauthorizedException("Email/mã nhân viên hoặc mật khẩu không đúng"));

        if (!"ACTIVE".equals(staff.getStatus())) {
            throw new UnauthorizedException("Tài khoản nhân viên đã bị khóa hoặc vô hiệu hóa");
        }

        if (staff.getLockedUntil() != null && staff.getLockedUntil().isAfter(Instant.now())) {
            throw new AccountLockedException("Tài khoản tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau.");
        }

        if (!passwordEncoder.matches(rawPassword, staff.getPasswordHash())) {
            int nextAttempts = staff.getFailedLoginCount() + 1;
            staff.setFailedLoginCount(nextAttempts);
            if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
                staff.setLockedUntil(Instant.now().plus(LOCK_MINUTES, ChronoUnit.MINUTES));
            }
            staff.setUpdatedAt(Instant.now());
            staffUserRepository.save(staff);
            throw new UnauthorizedException("Email/mã nhân viên hoặc mật khẩu không đúng");
        }

        staff.setFailedLoginCount(0);
        staff.setLockedUntil(null);
        staff.setLastLoginAt(Instant.now());
        staff.setUpdatedAt(Instant.now());
        staffUserRepository.save(staff);

        AuthPrincipal principal = buildPrincipal(staff);
        String accessToken = jwtService.createAccessToken(principal);
        String rawRefresh = jwtService.generateOpaqueRefreshToken();

        RefreshToken rt = new RefreshToken();
        rt.setActorType(ActorType.STAFF.name());
        rt.setActorId(staff.getId());
        rt.setTokenHash(jwtService.hashRefreshToken(rawRefresh));
        rt.setExpiresAt(Instant.now().plusSeconds(jwtService.getRefreshTtlSeconds()));
        refreshTokenRepository.save(rt);

        auditLogService.record("STAFF", staff.getId(), null, "ADMIN_LOGIN", "STAFF_USER",
            String.valueOf(staff.getId()), null, Map.of("email", staff.getEmail()), ipAddress);

        return new AuthResult(accessToken, rawRefresh, jwtService.getAccessTtlSeconds(), principal);
    }

    @Transactional
    public AuthResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new UnauthorizedException("Thiếu refresh token");
        }
        String hash = jwtService.hashRefreshToken(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
            .filter(t -> ActorType.STAFF.name().equals(t.getActorType()))
            .filter(t -> t.getRevokedAt() == null && t.getExpiresAt().isAfter(Instant.now()))
            .orElseThrow(() -> new UnauthorizedException("Refresh token không hợp lệ hoặc đã hết hạn"));

        StaffUser staff = staffUserRepository.findById(existing.getActorId())
            .filter(s -> "ACTIVE".equals(s.getStatus()))
            .orElseThrow(() -> new UnauthorizedException("Tài khoản không khả dụng"));

        existing.setRevokedAt(Instant.now());
        refreshTokenRepository.save(existing);

        AuthPrincipal principal = buildPrincipal(staff);
        String newAccess = jwtService.createAccessToken(principal);
        String newRawRefresh = jwtService.generateOpaqueRefreshToken();

        RefreshToken next = new RefreshToken();
        next.setActorType(ActorType.STAFF.name());
        next.setActorId(staff.getId());
        next.setTokenHash(jwtService.hashRefreshToken(newRawRefresh));
        next.setExpiresAt(Instant.now().plusSeconds(jwtService.getRefreshTtlSeconds()));
        refreshTokenRepository.save(next);

        return new AuthResult(newAccess, newRawRefresh, jwtService.getAccessTtlSeconds(), principal);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        refreshTokenRepository.findByTokenHash(jwtService.hashRefreshToken(rawRefreshToken))
            .ifPresent(rt -> {
                rt.setRevokedAt(Instant.now());
                refreshTokenRepository.save(rt);
            });
    }

    @Transactional(readOnly = true)
    public AuthPrincipal buildPrincipal(StaffUser staff) {
        List<Role> roles = roleRepository.findRolesByStaffId(staff.getId());
        Set<String> roleCodes = roles.stream().map(Role::getCode).collect(Collectors.toSet());
        Set<String> permissions = new HashSet<>();
        for (Role r : roles) {
            for (Permission p : r.getPermissions()) {
                permissions.add(p.getCode());
            }
        }
        Set<Long> branchIds = new HashSet<>(roleRepository.findBranchIdsByStaffId(staff.getId()));
        return new AuthPrincipal(
            staff.getId(),
            ActorType.STAFF,
            staff.getEmail(),
            staff.getFullName(),
            roleCodes,
            permissions,
            branchIds
        );
    }
}
