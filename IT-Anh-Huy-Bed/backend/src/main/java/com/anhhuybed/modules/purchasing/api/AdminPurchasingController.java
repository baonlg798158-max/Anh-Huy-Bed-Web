package com.anhhuybed.modules.purchasing.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.inventory.application.StocktakeService;
import com.anhhuybed.modules.purchasing.application.PurchasingService;
import com.anhhuybed.modules.purchasing.application.PurchasingService.PaymentRequest;
import com.anhhuybed.modules.purchasing.application.PurchasingService.PurchaseDetail;
import com.anhhuybed.modules.purchasing.application.PurchasingService.PurchaseRequest;
import com.anhhuybed.modules.purchasing.application.PurchasingService.PurchaseSummary;
import com.anhhuybed.modules.purchasing.application.PurchasingService.Supplier;
import com.anhhuybed.modules.purchasing.application.PurchasingService.SupplierRequest;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminPurchasingController {

    private final PurchasingService purchasing;
    private final StocktakeService stocktakes;

    public AdminPurchasingController(PurchasingService purchasing, StocktakeService stocktakes) {
        this.purchasing = purchasing;
        this.stocktakes = stocktakes;
    }

    // suppliers
    @GetMapping("/suppliers")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<List<Supplier>> suppliers(@RequestParam(required = false) String q, @RequestParam(defaultValue = "false") boolean activeOnly) {
        return ApiResponse.ok(purchasing.suppliers(q, activeOnly));
    }

    @GetMapping("/suppliers/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<Supplier> supplier(@PathVariable Long id) {
        return ApiResponse.ok(purchasing.supplier(id));
    }

    @PostMapping("/suppliers")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<Supplier> createSupplier(@AuthenticationPrincipal AuthPrincipal p, @RequestBody SupplierRequest b, HttpServletRequest req) {
        return ApiResponse.ok(purchasing.saveSupplier(p, null, b, req.getRemoteAddr()));
    }

    @PutMapping("/suppliers/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<Supplier> updateSupplier(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody SupplierRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(purchasing.saveSupplier(p, id, b, req.getRemoteAddr()));
    }

    // purchase orders
    @GetMapping("/purchase-orders")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<PageResponse<PurchaseSummary>> purchases(@AuthenticationPrincipal AuthPrincipal p,
        @RequestParam(required = false) String status, @RequestParam(required = false) Long supplierId, @RequestParam(required = false) String q,
        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(purchasing.list(p, status, supplierId, q, page, size));
    }

    @GetMapping("/purchase-orders/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<PurchaseDetail> purchase(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(purchasing.detail(p, id));
    }

    @PostMapping("/purchase-orders")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<PurchaseDetail> createPurchase(@AuthenticationPrincipal AuthPrincipal p, @RequestBody PurchaseRequest b, HttpServletRequest req) {
        return ApiResponse.ok(purchasing.create(p, b, req.getRemoteAddr()));
    }

    @PutMapping("/purchase-orders/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<PurchaseDetail> updatePurchase(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody PurchaseRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(purchasing.update(p, id, b, req.getRemoteAddr()));
    }

    @PostMapping("/purchase-orders/{id}/receive")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<PurchaseDetail> receive(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(purchasing.receive(p, id, req.getRemoteAddr()));
    }

    @PostMapping("/purchase-orders/{id}/cancel")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<PurchaseDetail> cancel(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(purchasing.cancel(p, id, req.getRemoteAddr()));
    }

    @PostMapping("/purchase-orders/{id}/payments")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<PurchaseDetail> pay(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody PaymentRequest b,
        HttpServletRequest req) {
        return ApiResponse.ok(purchasing.pay(p, id, b, req.getRemoteAddr()));
    }

    // stocktakes
    @GetMapping("/stocktakes")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<List<StocktakeService.Summary>> stocktakes(@AuthenticationPrincipal AuthPrincipal p, @RequestParam(required = false) String status) {
        return ApiResponse.ok(stocktakes.list(p, status));
    }

    @GetMapping("/stocktakes/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_READ')")
    public ApiResponse<StocktakeService.Detail> stocktake(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id) {
        return ApiResponse.ok(stocktakes.detail(p, id));
    }

    @PostMapping("/stocktakes")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<StocktakeService.Detail> createStocktake(@AuthenticationPrincipal AuthPrincipal p,
        @RequestBody StocktakeService.CreateRequest b, HttpServletRequest req) {
        return ApiResponse.ok(stocktakes.create(p, b, req.getRemoteAddr()));
    }

    @PutMapping("/stocktakes/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<StocktakeService.Detail> saveCounts(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody StocktakeService.CountRequest b, HttpServletRequest req) {
        return ApiResponse.ok(stocktakes.saveCounts(p, id, b, req.getRemoteAddr()));
    }

    @PostMapping("/stocktakes/{id}/balance")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<StocktakeService.Detail> balance(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(stocktakes.balance(p, id, req.getRemoteAddr()));
    }

    @PostMapping("/stocktakes/{id}/cancel")
    @PreAuthorize("hasAuthority('INVENTORY_WRITE')")
    public ApiResponse<StocktakeService.Detail> cancelStocktake(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(stocktakes.cancel(p, id, req.getRemoteAddr()));
    }
}
