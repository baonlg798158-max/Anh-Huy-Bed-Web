package com.anhhuybed.modules.inventory.infrastructure;

import com.anhhuybed.modules.inventory.domain.Warehouse;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WarehouseRepository extends JpaRepository<Warehouse, Long> {
    List<Warehouse> findByActiveTrueOrderByIdAsc();
    List<Warehouse> findByBranchIdAndActiveTrueOrderByIdAsc(Long branchId);
}
