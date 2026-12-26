package com.anhhuybed.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.security.JwtService;
import java.util.Set;
import org.junit.jupiter.api.Test;

class JwtAndPrincipalTest {

    private final JwtService jwtService = new JwtService(
        "test-only-jwt-secret-key-at-least-32-bytes-long", 900, 1209600
    );

    @Test
    void roundTripStaffAccessTokenPreservesClaims() {
        AuthPrincipal staff = new AuthPrincipal(
            7L,
            ActorType.STAFF,
            "manager@anhhuy.vn",
            "Quản Lý",
            Set.of("BRANCH_MANAGER"),
            Set.of("ORDER_READ", "INVENTORY_WRITE"),
            Set.of(1L, 2L)
        );

        String token = jwtService.createAccessToken(staff);
        AuthPrincipal parsed = jwtService.parseAccessToken(token);

        assertThat(parsed.id()).isEqualTo(7L);
        assertThat(parsed.actorType()).isEqualTo(ActorType.STAFF);
        assertThat(parsed.email()).isEqualTo("manager@anhhuy.vn");
        assertThat(parsed.fullName()).isEqualTo("Quản Lý");
        assertThat(parsed.roles()).containsExactly("BRANCH_MANAGER");
        assertThat(parsed.permissions()).containsExactlyInAnyOrder("ORDER_READ", "INVENTORY_WRITE");
        assertThat(parsed.branchIds()).containsExactlyInAnyOrder(1L, 2L);
    }

    @Test
    void roundTripCustomerAccessTokenPreservesActorType() {
        AuthPrincipal customer = new AuthPrincipal(
            42L,
            ActorType.CUSTOMER,
            "khach@example.com",
            "Khách Hàng",
            Set.of("CUSTOMER"),
            Set.of(),
            Set.of()
        );

        String token = jwtService.createAccessToken(customer);
        AuthPrincipal parsed = jwtService.parseAccessToken(token);

        assertThat(parsed.id()).isEqualTo(42L);
        assertThat(parsed.actorType()).isEqualTo(ActorType.CUSTOMER);
        assertThat(parsed.roles()).containsExactly("CUSTOMER");
        assertThat(parsed.isSuperAdmin()).isFalse();
    }

    @Test
    void refreshTokenHashingIsDeterministicAndUniquePerToken() {
        String rt1 = jwtService.generateOpaqueRefreshToken();
        String rt2 = jwtService.generateOpaqueRefreshToken();

        assertThat(rt1).isNotEqualTo(rt2);
        assertThat(jwtService.hashRefreshToken(rt1)).isEqualTo(jwtService.hashRefreshToken(rt1));
        assertThat(jwtService.hashRefreshToken(rt1)).hasSize(64);
    }

    @Test
    void principalBranchAccessEnforcesSuperAdminAndScopedBranches() {
        AuthPrincipal superAdmin = new AuthPrincipal(1L, ActorType.STAFF, "sa@anhhuy.vn", "SA", Set.of("SUPER_ADMIN"), Set.of(), Set.of(1L));
        AuthPrincipal scopedStaff = new AuthPrincipal(2L, ActorType.STAFF, "s@anhhuy.vn", "Staff", Set.of("SALES"), Set.of(), Set.of(1L));

        assertThat(superAdmin.isSuperAdmin()).isTrue();
        assertThat(superAdmin.hasBranchAccess(99L)).isTrue();

        assertThat(scopedStaff.isSuperAdmin()).isFalse();
        assertThat(scopedStaff.hasBranchAccess(1L)).isTrue();
        assertThat(scopedStaff.hasBranchAccess(2L)).isFalse();
    }
}
