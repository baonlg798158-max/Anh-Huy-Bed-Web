package com.anhhuybed.modules.pricing;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.catalog.application.ProductFileService.FileDto;
import com.anhhuybed.modules.pricing.PriceListService.ImportResult;
import com.anhhuybed.modules.pricing.PriceListService.PriceInput;
import com.anhhuybed.modules.pricing.PriceListService.PriceList;
import com.anhhuybed.modules.pricing.PriceListService.PriceListDetail;
import com.anhhuybed.modules.pricing.PriceListService.PriceListRequest;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** Bảng giá (Sapo): danh sách, chi tiết, giá riêng từng phiên bản, xuất / nhập file. */
@RestController
@RequestMapping("/api/v1/admin/pricebooks")
public class AdminPriceBookController {

    private final PriceListService prices;

    public AdminPriceBookController(PriceListService prices) {
        this.prices = prices;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<List<PriceList>> list() {
        return ApiResponse.ok(prices.lists());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<PriceListDetail> get(@PathVariable Long id) {
        return ApiResponse.ok(prices.detail(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<PriceList> create(@AuthenticationPrincipal AuthPrincipal p, @RequestBody PriceListRequest body, HttpServletRequest req) {
        return ApiResponse.ok(prices.saveList(p, null, body, req.getRemoteAddr()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<PriceList> update(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody PriceListRequest body,
        HttpServletRequest req) {
        return ApiResponse.ok(prices.saveList(p, id, body, req.getRemoteAddr()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<String> delete(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        prices.deleteList(p, id, req.getRemoteAddr());
        return ApiResponse.ok("Đã xóa bảng giá");
    }

    @PutMapping("/{id}/prices")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<PriceListDetail> setPrices(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id,
        @RequestBody List<PriceInput> items, HttpServletRequest req) {
        return ApiResponse.ok(prices.setPrices(p, id, items, req.getRemoteAddr()));
    }

    @GetMapping("/export")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<FileDto> export(@RequestParam(required = false) Long listId) {
        return ApiResponse.ok(prices.export(listId));
    }

    @PostMapping("/import")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<ImportResult> importFile(@AuthenticationPrincipal AuthPrincipal p, @RequestParam("file") MultipartFile file,
        @RequestParam(required = false) Long listId, @RequestParam(defaultValue = "false") boolean apply, HttpServletRequest req) throws IOException {
        return ApiResponse.ok(prices.importFile(p, file.getBytes(), file.getOriginalFilename(), listId, apply, req.getRemoteAddr()));
    }
}
