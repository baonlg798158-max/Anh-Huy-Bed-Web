package com.anhhuybed.modules.inventory.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.inventory.domain.Branch;
import com.anhhuybed.modules.inventory.domain.InventoryBalance;
import com.anhhuybed.modules.inventory.domain.InventoryMovement;
import com.anhhuybed.modules.inventory.domain.MovementType;
import com.anhhuybed.modules.inventory.domain.Warehouse;
import com.anhhuybed.modules.inventory.infrastructure.BranchRepository;
import com.anhhuybed.modules.inventory.infrastructure.InventoryBalanceRepository;
import com.anhhuybed.modules.inventory.infrastructure.InventoryMovementRepository;
import com.anhhuybed.modules.inventory.infrastructure.WarehouseRepository;
import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InventoryService {

    private final BranchRepository branchRepository;
    private final WarehouseRepository warehouseRepository;
    private final InventoryBalanceRepository balanceRepository;
    private final InventoryMovementRepository movementRepository;
    private final AuditLogService auditLogService;

    public InventoryService(
        BranchRepository branchRepository,
        WarehouseRepository warehouseRepository,
        InventoryBalanceRepository balanceRepository,
        InventoryMovementRepository movementRepository,
        AuditLogService auditLogService
    ) {
        this.branchRepository = branchRepository;
        this.warehouseRepository = warehouseRepository;
        this.balanceRepository = balanceRepository;
        this.movementRepository = movementRepository;
        this.auditLogService = auditLogService;
    }

    public record BalanceDto(
        Long id,
        Long warehouseId,
        String warehouseCode,
        String warehouseName,
        Long branchId,
        Long variantId,
        int onHand,
        int reserved,
        int available,
        Instant updatedAt,
        String sku,
        String productName,
        String variantLabel,
        long costVnd,
        long priceVnd
    ) {
        public BalanceDto(Long id, Long warehouseId, String warehouseCode, String warehouseName, Long branchId, Long variantId,
            int onHand, int reserved, int available, Instant updatedAt) {
            this(id, warehouseId, warehouseCode, warehouseName, branchId, variantId, onHand, reserved, available, updatedAt, null, null, null, 0, 0);
        }

        BalanceDto withVariant(VariantInfo v) {
            if (v == null) return this;
            return new BalanceDto(id, warehouseId, warehouseCode, warehouseName, branchId, variantId, onHand, reserved, available, updatedAt,
                v.sku(), v.productName(), v.label(), com.anhhuybed.common.security.CurrentStaff.canSeeCost() ? v.costVnd() : 0L, v.priceVnd());
        }
    }

    record VariantInfo(String sku, String productName, String label, long costVnd, long priceVnd) {}

    private org.springframework.jdbc.core.simple.JdbcClient jdbc;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setJdbc(org.springframework.jdbc.core.simple.JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** SKU, name and cost/price for the stock list (Sapo shows giá vốn + giá bán beside tồn kho). */
    private Map<Long, VariantInfo> variantInfo(Collection<Long> ids) {
        Map<Long, VariantInfo> out = new HashMap<>();
        if (jdbc == null || ids.isEmpty()) return out;
        jdbc.sql("""
            SELECT v.id, v.sku, p.name, concat_ws(' · ', v.size_label, v.color_label, v.thickness_label, v.material_label), v.cost_vnd, v.price_vnd
            FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id IN (:ids)""")
            .param("ids", ids)
            .query((rs, i) -> out.put(rs.getLong(1), new VariantInfo(rs.getString(2), rs.getString(3), rs.getString(4), rs.getLong(5), rs.getLong(6))))
            .list();
        return out;
    }

    public record RecordMovementCommand(
        Long warehouseId,
        Long variantId,
        MovementType movementType,
        int quantityDelta,
        String referenceType,
        String referenceId,
        String note,
        String lotCode,
        java.time.LocalDate expiresOn
    ) {
        public RecordMovementCommand(Long warehouseId, Long variantId, MovementType movementType, int quantityDelta,
            String referenceType, String referenceId, String note) {
            this(warehouseId, variantId, movementType, quantityDelta, referenceType, referenceId, note, null, null);
        }
    }

    private InventoryLotService lotService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setLotService(InventoryLotService lotService) {
        this.lotService = lotService;
    }

    @Transactional(readOnly = true)
    public List<Branch> listBranches() {
        return branchRepository.findByActiveTrueOrderByIdAsc();
    }

    @Transactional(readOnly = true)
    public List<Warehouse> listWarehouses(Long branchId) {
        if (branchId != null) {
            return warehouseRepository.findByBranchIdAndActiveTrueOrderByIdAsc(branchId);
        }
        return warehouseRepository.findByActiveTrueOrderByIdAsc();
    }

    @Transactional(readOnly = true)
    public Map<Long, Integer> getPublicAvailabilityMap(Collection<Long> variantIds) {
        if (variantIds == null || variantIds.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<Long, Integer> map = new HashMap<>();
        for (Object[] row : balanceRepository.sumAvailableByVariantIds(variantIds)) {
            Long variantId = ((Number) row[0]).longValue();
            int available = Math.max(0, ((Number) row[1]).intValue());
            map.put(variantId, available);
        }
        return map;
    }

    @Transactional(readOnly = true)
    public PageResponse<BalanceDto> listBalances(
        AuthPrincipal principal,
        Long branchId,
        Long warehouseId,
        Long variantId,
        boolean lowStockOnly,
        int threshold,
        Pageable pageable
    ) {
        if (branchId != null && !principal.hasBranchAccess(branchId)) {
            throw new ForbiddenException("Bạn không có quyền xem tồn kho của chi nhánh này");
        }
        Map<Long, Warehouse> whMap = new HashMap<>();
        warehouseRepository.findAll().forEach(w -> whMap.put(w.getId(), w));

        var page = balanceRepository.searchBalances(branchId, warehouseId, variantId, lowStockOnly, threshold, pageable)
            .map(b -> {
                Warehouse w = whMap.get(b.getWarehouseId());
                return new BalanceDto(
                    b.getId(),
                    b.getWarehouseId(),
                    w != null ? w.getCode() : "",
                    w != null ? w.getName() : "",
                    w != null ? w.getBranchId() : null,
                    b.getVariantId(),
                    b.getOnHand(),
                    b.getReserved(),
                    b.getAvailable(),
                    b.getUpdatedAt()
                );
            });
        Map<Long, VariantInfo> info = variantInfo(page.getContent().stream().map(BalanceDto::variantId).distinct().toList());
        return PageResponse.from(page.map(b -> b.withVariant(info.get(b.variantId()))));
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryMovement> listMovements(
        Long warehouseId,
        Long variantId,
        MovementType movementType,
        Pageable pageable
    ) {
        return PageResponse.from(movementRepository.searchMovements(warehouseId, variantId, movementType, pageable));
    }

    @Transactional
    public BalanceDto recordMovement(AuthPrincipal principal, RecordMovementCommand cmd, String ipAddress) {
        if (cmd.quantityDelta() == 0) {
            throw new BusinessRuleException("Số lượng biến động kho phải khác 0");
        }

        Warehouse warehouse = warehouseRepository.findById(cmd.warehouseId())
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy kho với id=" + cmd.warehouseId()));

        if (!principal.hasBranchAccess(warehouse.getBranchId())) {
            throw new ForbiddenException("Bạn không có quyền điều chỉnh tồn kho của chi nhánh này");
        }

        InventoryBalance balance = balanceRepository.findForUpdate(cmd.warehouseId(), cmd.variantId())
            .orElseGet(() -> {
                InventoryBalance nb = new InventoryBalance();
                nb.setWarehouseId(cmd.warehouseId());
                nb.setVariantId(cmd.variantId());
                return nb;
            });

        int prevOnHand = balance.getOnHand();
        int prevReserved = balance.getReserved();
        int nextOnHand = prevOnHand;
        int nextReserved = prevReserved;

        switch (cmd.movementType()) {
            case RESERVE -> {
                if (cmd.quantityDelta() < 0) {
                    throw new BusinessRuleException("RESERVE yêu cầu số lượng dương");
                }
                nextReserved = prevReserved + cmd.quantityDelta();
            }
            case RELEASE_RESERVE -> {
                int release = Math.abs(cmd.quantityDelta());
                nextReserved = Math.max(0, prevReserved - release);
            }
            case FULFILL_OUT -> {
                int out = Math.abs(cmd.quantityDelta());
                nextOnHand = prevOnHand - out;
                nextReserved = Math.max(0, prevReserved - out);
            }
            case PURCHASE_IN, TRANSFER_IN, RETURN_RESTOCK -> {
                if (cmd.quantityDelta() < 0) {
                    throw new BusinessRuleException(cmd.movementType() + " yêu cầu số lượng dương");
                }
                nextOnHand = prevOnHand + cmd.quantityDelta();
            }
            case TRANSFER_OUT, SUPPLIER_RETURN -> {
                nextOnHand = prevOnHand - Math.abs(cmd.quantityDelta());
            }
            case STOCKTAKE_ADJUST -> {
                nextOnHand = prevOnHand + cmd.quantityDelta();
            }
        }

        if (nextOnHand < 0) {
            throw new BusinessRuleException("Không thể giảm tồn kho xuống số âm (hiện có: " + prevOnHand + ")");
        }
        if (nextOnHand < nextReserved) {
            throw new BusinessRuleException("Tồn thực tế (" + nextOnHand + ") không được nhỏ hơn số đang giữ chỗ (" + nextReserved + ")");
        }

        balance.setOnHand(nextOnHand);
        balance.setReserved(nextReserved);
        balance.setUpdatedAt(Instant.now());
        InventoryBalance saved = balanceRepository.save(balance);

        InventoryMovement movement = new InventoryMovement();
        movement.setWarehouseId(cmd.warehouseId());
        movement.setVariantId(cmd.variantId());
        movement.setMovementType(cmd.movementType());
        movement.setQuantityDelta(cmd.quantityDelta());
        movement.setReferenceType(cmd.referenceType());
        movement.setReferenceId(cmd.referenceId());
        movement.setNote(cmd.note());
        movement.setActorId(principal.id());
        movement.setLotCode(cmd.lotCode() == null || cmd.lotCode().isBlank() ? null : cmd.lotCode().trim());
        movementRepository.save(movement);
        if (lotService != null) {
            lotService.apply(cmd.warehouseId(), cmd.variantId(), cmd.movementType(), cmd.quantityDelta(), cmd.lotCode(), cmd.expiresOn());
        }

        auditLogService.record(
            "STAFF",
            principal.id(),
            warehouse.getBranchId(),
            "INVENTORY_" + cmd.movementType().name(),
            "INVENTORY_BALANCE",
            saved.getWarehouseId() + ":" + saved.getVariantId(),
            Map.of("onHand", prevOnHand, "reserved", prevReserved),
            Map.of("onHand", nextOnHand, "reserved", nextReserved, "delta", cmd.quantityDelta()),
            ipAddress
        );

        return new BalanceDto(
            saved.getId(),
            saved.getWarehouseId(),
            warehouse.getCode(),
            warehouse.getName(),
            warehouse.getBranchId(),
            saved.getVariantId(),
            saved.getOnHand(),
            saved.getReserved(),
            saved.getAvailable(),
            saved.getUpdatedAt()
        );
    }
}
