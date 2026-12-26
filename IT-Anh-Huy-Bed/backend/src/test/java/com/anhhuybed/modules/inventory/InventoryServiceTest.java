package com.anhhuybed.modules.inventory;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.inventory.application.InventoryService;
import com.anhhuybed.modules.inventory.application.InventoryService.BalanceDto;
import com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand;
import com.anhhuybed.modules.inventory.domain.InventoryBalance;
import com.anhhuybed.modules.inventory.domain.InventoryMovement;
import com.anhhuybed.modules.inventory.domain.MovementType;
import com.anhhuybed.modules.inventory.domain.Warehouse;
import com.anhhuybed.modules.inventory.infrastructure.BranchRepository;
import com.anhhuybed.modules.inventory.infrastructure.InventoryBalanceRepository;
import com.anhhuybed.modules.inventory.infrastructure.InventoryMovementRepository;
import com.anhhuybed.modules.inventory.infrastructure.WarehouseRepository;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class InventoryServiceTest {

    @Mock private BranchRepository branchRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private InventoryBalanceRepository balanceRepository;
    @Mock private InventoryMovementRepository movementRepository;
    @Mock private AuditLogService auditLogService;

    private InventoryService inventoryService;
    private AuthPrincipal branchStaff;
    private Warehouse warehouse;

    @BeforeEach
    void setUp() {
        inventoryService = new InventoryService(
            branchRepository, warehouseRepository, balanceRepository, movementRepository, auditLogService
        );
        branchStaff = new AuthPrincipal(2L, ActorType.STAFF, "wh@anhhuy.vn", "Kho", Set.of("WAREHOUSE_STAFF"), Set.of("INVENTORY_WRITE"), Set.of(1L));
        warehouse = new Warehouse();
        ReflectionTestUtils.setField(warehouse, "id", 10L);
        warehouse.setBranchId(1L);
        warehouse.setCode("WH-HCM");
        warehouse.setName("Kho HCM");
    }

    @Test
    void purchaseInIncreasesOnHandAndRecordsLedger() {
        InventoryBalance balance = new InventoryBalance();
        ReflectionTestUtils.setField(balance, "id", 1L);
        balance.setWarehouseId(10L);
        balance.setVariantId(99L);
        balance.setOnHand(5);
        balance.setReserved(1);

        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(warehouse));
        when(balanceRepository.findForUpdate(10L, 99L)).thenReturn(Optional.of(balance));
        when(balanceRepository.save(any(InventoryBalance.class))).thenAnswer(inv -> inv.getArgument(0));

        BalanceDto result = inventoryService.recordMovement(
            branchStaff,
            new RecordMovementCommand(10L, 99L, MovementType.PURCHASE_IN, 4, "PO", "PO-01", "Nhập kho"),
            "127.0.0.1"
        );

        assertThat(result.onHand()).isEqualTo(9);
        assertThat(result.reserved()).isEqualTo(1);
        assertThat(result.available()).isEqualTo(8);
        verify(movementRepository).save(any(InventoryMovement.class));
        verify(auditLogService).record(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void reserveRejectsWhenExceedingOnHand() {
        InventoryBalance balance = new InventoryBalance();
        balance.setWarehouseId(10L);
        balance.setVariantId(99L);
        balance.setOnHand(3);
        balance.setReserved(2);

        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(warehouse));
        when(balanceRepository.findForUpdate(10L, 99L)).thenReturn(Optional.of(balance));

        RecordMovementCommand cmd = new RecordMovementCommand(10L, 99L, MovementType.RESERVE, 2, "ORDER", "ORD-1", null);

        assertThatThrownBy(() -> inventoryService.recordMovement(branchStaff, cmd, "127.0.0.1"))
            .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void fulfillOutDecrementsOnHandAndReserved() {
        InventoryBalance balance = new InventoryBalance();
        balance.setWarehouseId(10L);
        balance.setVariantId(99L);
        balance.setOnHand(5);
        balance.setReserved(2);

        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(warehouse));
        when(balanceRepository.findForUpdate(10L, 99L)).thenReturn(Optional.of(balance));
        when(balanceRepository.save(any(InventoryBalance.class))).thenAnswer(inv -> inv.getArgument(0));

        BalanceDto result = inventoryService.recordMovement(
            branchStaff,
            new RecordMovementCommand(10L, 99L, MovementType.FULFILL_OUT, 2, "ORDER", "ORD-2", null),
            "127.0.0.1"
        );

        assertThat(result.onHand()).isEqualTo(3);
        assertThat(result.reserved()).isEqualTo(0);
        assertThat(result.available()).isEqualTo(3);
    }

    @Test
    void recordMovementRejectsUnauthorizedBranch() {
        Warehouse otherBranchWh = new Warehouse();
        ReflectionTestUtils.setField(otherBranchWh, "id", 20L);
        otherBranchWh.setBranchId(99L);
        when(warehouseRepository.findById(20L)).thenReturn(Optional.of(otherBranchWh));

        RecordMovementCommand cmd = new RecordMovementCommand(20L, 99L, MovementType.PURCHASE_IN, 5, null, null, null);

        assertThatThrownBy(() -> inventoryService.recordMovement(branchStaff, cmd, "127.0.0.1"))
            .isInstanceOf(ForbiddenException.class);
    }
}
