package com.anhhuybed.modules.auth.infrastructure;

import com.anhhuybed.modules.auth.domain.Permission;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PermissionRepository extends JpaRepository<Permission, Long> {
    Optional<Permission> findByCode(String code);
}
