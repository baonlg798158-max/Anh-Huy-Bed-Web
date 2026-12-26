package com.anhhuybed.modules.auth.infrastructure;

import com.anhhuybed.modules.auth.domain.Role;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RoleRepository extends JpaRepository<Role, Long> {
    Optional<Role> findByCode(String code);

    @Query(value = """
        SELECT r.* FROM roles r
        JOIN staff_user_roles sur ON sur.role_id = r.id
        WHERE sur.staff_user_id = :staffId
        """, nativeQuery = true)
    List<Role> findRolesByStaffId(@Param("staffId") Long staffId);

    @Query(value = """
        SELECT DISTINCT sur.branch_id FROM staff_user_roles sur
        WHERE sur.staff_user_id = :staffId AND sur.branch_id IS NOT NULL
        """, nativeQuery = true)
    List<Long> findBranchIdsByStaffId(@Param("staffId") Long staffId);
}
