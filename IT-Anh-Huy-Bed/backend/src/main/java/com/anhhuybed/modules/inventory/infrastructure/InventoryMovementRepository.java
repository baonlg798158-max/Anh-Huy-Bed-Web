package com.anhhuybed.modules.inventory.infrastructure;

import com.anhhuybed.modules.inventory.domain.InventoryMovement;
import com.anhhuybed.modules.inventory.domain.MovementType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InventoryMovementRepository extends JpaRepository<InventoryMovement, Long> {

    @Query("""
        SELECT m FROM InventoryMovement m
        WHERE (:warehouseId IS NULL OR m.warehouseId = :warehouseId)
          AND (:variantId IS NULL OR m.variantId = :variantId)
          AND (:movementType IS NULL OR m.movementType = :movementType)
        ORDER BY m.createdAt DESC
        """)
    Page<InventoryMovement> searchMovements(
        @Param("warehouseId") Long warehouseId,
        @Param("variantId") Long variantId,
        @Param("movementType") MovementType movementType,
        Pageable pageable
    );
}
