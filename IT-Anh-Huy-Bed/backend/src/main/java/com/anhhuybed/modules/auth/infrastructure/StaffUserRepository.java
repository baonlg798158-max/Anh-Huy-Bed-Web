package com.anhhuybed.modules.auth.infrastructure;

import com.anhhuybed.modules.auth.domain.StaffUser;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StaffUserRepository extends JpaRepository<StaffUser, Long> {
    Optional<StaffUser> findByEmailIgnoreCase(String email);
    Optional<StaffUser> findByStaffCode(String staffCode);

    @Modifying
    @Query(value = """
        INSERT INTO staff_user_roles (staff_user_id, role_id, branch_id)
        VALUES (:staffId, :roleId, :branchId)
        ON CONFLICT DO NOTHING
        """, nativeQuery = true)
    void assignRole(@Param("staffId") Long staffId, @Param("roleId") Long roleId, @Param("branchId") Long branchId);
}
