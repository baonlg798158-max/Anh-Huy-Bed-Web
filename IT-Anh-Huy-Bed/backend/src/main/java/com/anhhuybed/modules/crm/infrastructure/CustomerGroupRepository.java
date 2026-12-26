package com.anhhuybed.modules.crm.infrastructure;

import com.anhhuybed.modules.crm.domain.CustomerGroup;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CustomerGroupRepository extends JpaRepository<CustomerGroup, Long> {
    Optional<CustomerGroup> findByCode(String code);
    boolean existsByCode(String code);
    List<CustomerGroup> findAllByOrderByIdAsc();
}
