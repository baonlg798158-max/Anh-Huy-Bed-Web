package com.anhhuybed.modules.catalog.api;

import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicCategoryDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicProductDetailDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicProductSummaryDto;
import com.anhhuybed.modules.catalog.application.CatalogService;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class PublicCatalogController {

    private final CatalogService catalogService;

    public PublicCatalogController(CatalogService catalogService) {
        this.catalogService = catalogService;
    }

    @GetMapping("/categories")
    public ApiResponse<List<PublicCategoryDto>> categories() {
        return ApiResponse.ok(catalogService.listPublicCategories());
    }

    @GetMapping("/products")
    public ApiResponse<PageResponse<PublicProductSummaryDto>> products(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String category,
        @RequestParam(required = false) String size,
        @RequestParam(required = false) Long minPrice,
        @RequestParam(required = false) Long maxPrice,
        @RequestParam(required = false) Boolean inStock,
        @RequestParam(defaultValue = "newest") String sort,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "12") int sizePage
    ) {
        int clamped = Math.min(Math.max(sizePage, 1), 60);
        return ApiResponse.ok(catalogService.searchPublicProducts(
            q, category, size, minPrice, maxPrice, inStock, sort, PageRequest.of(page, clamped)
        ));
    }

    @GetMapping("/products/{slug}")
    public ApiResponse<PublicProductDetailDto> productDetail(@PathVariable String slug) {
        return ApiResponse.ok(catalogService.getPublicProductBySlug(slug));
    }
}
