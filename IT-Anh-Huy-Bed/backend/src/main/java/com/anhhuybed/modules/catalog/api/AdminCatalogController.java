package com.anhhuybed.modules.catalog.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.catalog.application.CatalogDtos.AdminProductDetailDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.AdminVariantDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.CategoryUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.ProductImageCreateRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.ProductUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicImageDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.VariantUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogService;
import com.anhhuybed.modules.catalog.domain.Category;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminCatalogController {

    private final CatalogService catalogService;

    public AdminCatalogController(CatalogService catalogService) {
        this.catalogService = catalogService;
    }

    // ==================== CATEGORIES ====================

    @GetMapping("/categories")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<List<Category>> listCategories() {
        return ApiResponse.ok(catalogService.listAdminCategories());
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<Category> createCategory(
        @AuthenticationPrincipal AuthPrincipal principal,
        @Valid @RequestBody CategoryUpsertRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.createCategory(principal, request, httpReq.getRemoteAddr()));
    }

    @PutMapping("/categories/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<Category> updateCategory(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        @Valid @RequestBody CategoryUpsertRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.updateCategory(principal, id, request, httpReq.getRemoteAddr()));
    }

    @DeleteMapping("/categories/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<String> deleteCategory(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        HttpServletRequest httpReq
    ) {
        catalogService.deleteCategory(principal, id, httpReq.getRemoteAddr());
        return ApiResponse.ok("Đã xóa danh mục");
    }

    // ==================== PRODUCTS ====================

    @GetMapping("/products")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<PageResponse<AdminProductDetailDto>> listProducts(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) Long categoryId,
        @RequestParam(required = false) String status,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clamped = Math.min(Math.max(size, 1), 100);
        PageRequest pageable = PageRequest.of(page, clamped, Sort.by(Sort.Direction.DESC, "id"));
        return ApiResponse.ok(catalogService.listAdminProducts(q, categoryId, status, pageable));
    }

    @GetMapping("/products/{id}")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<AdminProductDetailDto> getProduct(@PathVariable Long id) {
        return ApiResponse.ok(catalogService.getAdminProduct(id));
    }

    @PostMapping("/products")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<AdminProductDetailDto> createProduct(
        @AuthenticationPrincipal AuthPrincipal principal,
        @Valid @RequestBody ProductUpsertRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.createProduct(principal, request, httpReq.getRemoteAddr()));
    }

    @PutMapping("/products/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<AdminProductDetailDto> updateProduct(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        @Valid @RequestBody ProductUpsertRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.updateProduct(principal, id, request, httpReq.getRemoteAddr()));
    }

    @DeleteMapping("/products/{id}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<String> deleteProduct(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long id,
        HttpServletRequest httpReq
    ) {
        catalogService.deleteProduct(principal, id, httpReq.getRemoteAddr());
        return ApiResponse.ok("Đã lưu trữ sản phẩm");
    }

    // ==================== VARIANTS ====================

    @PostMapping("/products/{productId}/variants")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<AdminVariantDto> createVariant(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long productId,
        @Valid @RequestBody VariantUpsertRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.createVariant(principal, productId, request, httpReq.getRemoteAddr()));
    }

    @PutMapping("/products/{productId}/variants/{variantId}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<AdminVariantDto> updateVariant(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long productId,
        @PathVariable Long variantId,
        @Valid @RequestBody VariantUpsertRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.updateVariant(principal, productId, variantId, request, httpReq.getRemoteAddr()));
    }

    @DeleteMapping("/products/{productId}/variants/{variantId}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<String> deleteVariant(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long productId,
        @PathVariable Long variantId,
        HttpServletRequest httpReq
    ) {
        catalogService.deleteVariant(principal, productId, variantId, httpReq.getRemoteAddr());
        return ApiResponse.ok("Đã vô hiệu hóa biến thể");
    }

    @PostMapping("/products/{productId}/variants/generate")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<List<AdminVariantDto>> generateVariants(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long productId,
        @Valid @RequestBody com.anhhuybed.modules.catalog.application.CatalogDtos.VariantGenerateRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.generateVariants(principal, productId, request, httpReq.getRemoteAddr()));
    }

    @PatchMapping("/products/{productId}/images/{imageId}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<PublicImageDto> updateImage(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long productId,
        @PathVariable Long imageId,
        @RequestBody com.anhhuybed.modules.catalog.application.CatalogDtos.ProductImageUpdateRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.updateImage(principal, productId, imageId, request, httpReq.getRemoteAddr()));
    }

    // ==================== IMAGES ====================

    @PostMapping("/products/{productId}/images")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<PublicImageDto> addImage(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long productId,
        @Valid @RequestBody ProductImageCreateRequest request,
        HttpServletRequest httpReq
    ) {
        return ApiResponse.ok(catalogService.addImage(principal, productId, request, httpReq.getRemoteAddr()));
    }

    @DeleteMapping("/products/{productId}/images/{imageId}")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<String> deleteImage(
        @AuthenticationPrincipal AuthPrincipal principal,
        @PathVariable Long productId,
        @PathVariable Long imageId,
        HttpServletRequest httpReq
    ) {
        catalogService.deleteImage(principal, productId, imageId, httpReq.getRemoteAddr());
        return ApiResponse.ok("Đã xóa hình ảnh sản phẩm");
    }
}
