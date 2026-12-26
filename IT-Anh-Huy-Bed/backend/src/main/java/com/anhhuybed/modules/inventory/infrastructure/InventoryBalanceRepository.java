package com.anhhuybed.modules.inventory.infrastructure;

import com.anhhuybed.modules.inventory.domain.InventoryBalance;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InventoryBalanceRepository extends JpaRepository<InventoryBalance, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM InventoryBalance b WHERE b.warehouseId = :warehouseId AND b.variantId = :variantId")
    Optional<InventoryBalance> findForUpdate(@Param("warehouseId") Long warehouseId, @Param("variantId") Long variantId);

    @Query("""
        SELECT b.variantId, COALESCE(SUM(b.onHand - b.reserved), 0)
        FROM InventoryBalance b
        JOIN Warehouse w ON w.id = b.warehouseId
        WHERE w.active = true AND b.variantId IN :variantIds
        GROUP BY b.variantId
        """)
    List<Object[]> sumAvailableByVariantIds(@Param("variantIds") Collection<Long> variantIds);

    @Query("""
        SELECT b FROM InventoryBalance b
        JOIN Warehouse w ON w.id = b.warehouseId
        WHERE (:branchId IS NULL OR w.branchId = :branchId)
          AND (:warehouseId IS NULL OR b.warehouseId = :warehouseId)
          AND (:variantId IS NULL OR b.variantId = :variantId)
          AND (:lowStockOnly = false OR (b.onHand - b.reserved) <= :threshold)
        ORDER BY b.updatedAt DESC
        """)
    Page<InventoryBalance> searchBalances(
        @Param("branchId") Long branchId,
        @Param("warehouseId") Long warehouseId,
        @Param("variantId") Long variantId,
        @Param("lowStockOnly") boolean lowStockOnly,
        @Param("threshold") int threshold,
        Pageable pageable
    );
}
