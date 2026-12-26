package com.anhhuybed.common.security;

import java.util.Set;

public record AuthPrincipal(
    Long id,
    ActorType actorType,
    String email,
    String fullName,
    Set<String> roles,
    Set<String> permissions,
    Set<Long> branchIds
) {
    public boolean isSuperAdmin() {
        return roles != null && roles.contains("SUPER_ADMIN");
    }

    public boolean hasBranchAccess(Long branchId) {
        if (branchId == null || isSuperAdmin()) {
            return true;
        }
        return branchIds != null && branchIds.contains(branchId);
    }
}
