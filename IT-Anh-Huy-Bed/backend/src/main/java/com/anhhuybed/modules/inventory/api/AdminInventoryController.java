package com.anhhuybed.modules.inventory.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.inventory.application.InventoryService;
import com.anhhuybed.modules.inventory.application.InventoryService.BalanceDto;
import com.anhhuybed.modules.inventory.application.InventoryService.RecordMovementCommand;
import com.anhhuybed.modules.inventory.domain.Branch;
import com.anhhuybed.modules.inventory.domain.InventoryMovement;
import com.anhhuybed.modules.inventory.domain.MovementType;
import com.anhhuybed.modules.inventory.domain.Warehouse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminInventoryController {

    private final InventoryService inventoryService;
    private final com.anhhuybed.modules.inventory.application.InventoryLotService lotService;

    public AdminInventoryController(InventoryService inventoryService,
        com.anhhuybed.modules.inventory.application.InventoryLotService lotService) {
        this.inventoryService = inventoryService;
        this.lotService = lotService;
    }

    @GetMapping("/inventory/lots")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<List<com.anhhuybed.modules.inventory.application.InventoryLotService.Lot>> lots(
        @RequestParam(required = false) Long variantId,
        @RequestParam(defaultValue = "false") boolean expiringOnly
    ) {
        return ApiResponse.ok(lotService.list(variantId, expiringOnly));
    }

    public record CreateMovementRequest(
        @NotNull Long warehouseId,
        @NotNull Long variantId,
        @NotNull MovementType movementType,
        @NotNull Integer quantityDelta,
        String referenceType,
        String referenceId,
        String note,
        String lotCode,
        java.time.LocalDate expiresOn
    ) {}

    @GetMapping("/branches")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<List<Branch>> listBranches() {
        return ApiResponse.ok(inventoryService.listBranches());
    }

    @GetMapping("/warehouses")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<List<Warehouse>> listWarehouses(@RequestParam(required = false) Long branchId) {
        return ApiResponse.ok(inventoryService.listWarehouses(branchId));
    }

    @GetMapping("/inventory/balances")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<PageResponse<BalanceDto>> listBalances(
        @AuthenticationPrincipal AuthPrincipal principal,
        @RequestParam(required = false) Long branchId,
        @RequestParam(required = false) Long warehouseId,
        @RequestParam(required = false) Long variantId,
        @RequestParam(defaultValue = "false") boolean lowStockOnly,
        @RequestParam(defaultValue = "5") int threshold,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        return ApiResponse.ok(inventoryService.listBalances(
            principal, branchId, warehouseId, variantId, lowStockOnly, threshold, PageRequest.of(page, clamped)
        ));
    }

    @GetMapping("/inventory/movements")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<PageResponse<InventoryMovement>> listMovements(
        @RequestParam(required = false) Long warehouseId,
        @RequestParam(required = false) Long variantId,
        @RequestParam(required = false) MovementType movementType,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        return ApiResponse.ok(inventoryService.listMovements(warehouseId, variantId, movementType, PageRequest.of(page, clamped)));
    }

    @PostMapping("/inventory/movements")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<BalanceDto> recordMovement(
        @AuthenticationPrincipal AuthPrincipal principal,
        @Valid @RequestBody CreateMovementRequest req,
        HttpServletRequest httpReq
    ) {
        RecordMovementCommand cmd = new RecordMovementCommand(
            req.warehouseId(), req.variantId(), req.movementType(), req.quantityDelta(),
            req.referenceType(), req.referenceId(), req.note(), req.lotCode(), req.expiresOn()
        );
        return ApiResponse.ok(inventoryService.recordMovement(principal, cmd, httpReq.getRemoteAddr()));
    }
}
