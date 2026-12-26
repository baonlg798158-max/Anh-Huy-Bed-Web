package com.anhhuybed.modules.inventory.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.inventory.application.StockOpsService;
import com.anhhuybed.modules.inventory.application.StockOpsService.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Trả hàng nhập, chuyển kho, vị trí lưu kho, quản lý kho. */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminStockOpsController {

    private final StockOpsService ops;

    public AdminStockOpsController(StockOpsService ops) {
        this.ops = ops;
    }

    // ---- kho ----
    @GetMapping("/stock/warehouses")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<List<WarehouseRow>> warehouses() {
        return ApiResponse.ok(ops.warehouses());
    }

    @PostMapping("/stock/warehouses")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<WarehouseRow> createWarehouse(@AuthenticationPrincipal AuthPrincipal p, @RequestBody WarehouseRequest b, HttpServletRequest req) {
        return ApiResponse.ok(ops.saveWarehouse(p, null, b, req.getRemoteAddr()));
    }

    @PutMapping("/stock/warehouses/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<WarehouseRow> updateWarehouse(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody WarehouseRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(ops.saveWarehouse(p, id, b, req.getRemoteAddr()));
    }

    // ---- trả hàng nhập ----
    @GetMapping("/supplier-returns")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<PageResponse<SupplierReturnSummary>> returns(@AuthenticationPrincipal AuthPrincipal p, @RequestParam(required = false) String q,
        @RequestParam(required = false) Long supplierId, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(ops.returns(p, q, supplierId, page, size));
    }

    @GetMapping("/supplier-returns/source/{purchaseOrderId}")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<ReturnSource> source(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long purchaseOrderId) {
        return ApiResponse.ok(ops.returnSource(p, purchaseOrderId));
    }

    @GetMapping("/supplier-returns/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<SupplierReturnDetail> returnDetail(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(ops.returnDetail(p, id));
    }

    @PostMapping("/supplier-returns")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<SupplierReturnDetail> createReturn(@AuthenticationPrincipal AuthPrincipal p, @RequestBody SupplierReturnRequest b, HttpServletRequest req) {
        return ApiResponse.ok(ops.createReturn(p, b, req.getRemoteAddr()));
    }

    @PostMapping("/supplier-returns/{id}/refunds")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<SupplierReturnDetail> refund(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody RefundRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(ops.refund(p, id, b, req.getRemoteAddr()));
    }

    // ---- chuyển kho ----
    @GetMapping("/transfers")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<PageResponse<TransferSummary>> transfers(@AuthenticationPrincipal AuthPrincipal p, @RequestParam(required = false) String status,
        @RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(ops.transfers(p, status, q, page, size));
    }

    @GetMapping("/transfers/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<TransferDetail> transfer(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(ops.transfer(p, id));
    }

    @PostMapping("/transfers")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<TransferDetail> createTransfer(@AuthenticationPrincipal AuthPrincipal p, @RequestBody TransferRequest b,
        @RequestParam(defaultValue = "false") boolean ship, HttpServletRequest req) {
        return ApiResponse.ok(ops.createTransfer(p, b, ship, req.getRemoteAddr()));
    }

    @PutMapping("/transfers/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<TransferDetail> updateTransfer(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody TransferRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(ops.updateTransfer(p, id, b, req.getRemoteAddr()));
    }

    @PostMapping("/transfers/{id}/ship")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<TransferDetail> ship(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(ops.ship(p, id, req.getRemoteAddr()));
    }

    @PostMapping("/transfers/{id}/receive")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<TransferDetail> receive(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(ops.receive(p, id, req.getRemoteAddr()));
    }

    @PostMapping("/transfers/{id}/cancel")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<TransferDetail> cancel(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(ops.cancel(p, id, req.getRemoteAddr()));
    }

    // ---- vị trí lưu kho ----
    @GetMapping("/stock/locations")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<List<Location>> locations(@AuthenticationPrincipal AuthPrincipal p, @RequestParam(required = false) Long warehouseId,
        @RequestParam(required = false) String q) {
        return ApiResponse.ok(ops.locations(p, warehouseId, q));
    }

    @PostMapping("/stock/locations")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<Location> createLocation(@AuthenticationPrincipal AuthPrincipal p, @RequestBody LocationRequest b, HttpServletRequest req) {
        return ApiResponse.ok(ops.saveLocation(p, null, b, req.getRemoteAddr()));
    }

    @PutMapping("/stock/locations/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<Location> updateLocation(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody LocationRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(ops.saveLocation(p, id, b, req.getRemoteAddr()));
    }

    @DeleteMapping("/stock/locations/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<String> deleteLocation(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        ops.deleteLocation(p, id, req.getRemoteAddr());
        return ApiResponse.ok("Đã xóa vị trí");
    }

    public record ItemRequest(Long variantId) {}

    @PostMapping("/stock/locations/{id}/items")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<Location> addItem(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody ItemRequest b, HttpServletRequest req) {
        return ApiResponse.ok(ops.setLocationItem(p, id, b.variantId(), true, req.getRemoteAddr()));
    }

    @DeleteMapping("/stock/locations/{id}/items/{variantId}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<Location> removeItem(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @PathVariable Long variantId,
        HttpServletRequest req) {
        return ApiResponse.ok(ops.setLocationItem(p, id, variantId, false, req.getRemoteAddr()));
    }
}
