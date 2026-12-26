package com.anhhuybed.modules.catalog.application;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class CatalogDtos {
    private CatalogDtos() {}

    public record PublicCategoryDto(Long id, Long parentId, String name, String slug, int sortOrder, String imageUrl, String description) {}

    public record PublicVariantDto(
        Long id,
        String sku,
        String sizeLabel,
        String colorLabel,
        long priceVnd,
        Long compareAtVnd,
        String imageUrl,
        int availableQuantity,
        boolean inStock,
        String thicknessLabel,
        String materialLabel,
        String colorHex
    ) {}

    public record PublicImageDto(Long id, Long variantId, String imageUrl, String altText, int sortOrder, boolean primaryImage) {}

    public record PublicProductSummaryDto(
        Long id,
        Long categoryId,
        String categoryName,
        String categorySlug,
        String name,
        String slug,
        String brand,
        String summary,
        String primaryImageUrl,
        long minPriceVnd,
        long maxPriceVnd,
        int totalAvailable,
        boolean inStock,
        List<String> availableSizes
    ) {}

    public record PublicProductDetailDto(
        Long id,
        Long categoryId,
        String categoryName,
        String categorySlug,
        String name,
        String slug,
        String brand,
        String summary,
        String description,
        Map<String, Object> specs,
        List<Map<String, Object>> layers,
        List<PublicImageDto> images,
        List<PublicVariantDto> variants,
        int warrantyMonths
    ) {}

    public record AdminVariantDto(
        Long id,
        String sku,
        String barcode,
        String sizeLabel,
        String colorLabel,
        long priceVnd,
        Long compareAtVnd,
        long costVnd,
        String imageUrl,
        Integer weightGrams,
        boolean active,
        String thicknessLabel,
        String materialLabel
    ) {}

    public record AdminProductDetailDto(
        Long id,
        Long categoryId,
        String name,
        String slug,
        String brand,
        String summary,
        String description,
        Map<String, Object> specs,
        List<Map<String, Object>> layers,
        String status,
        Instant createdAt,
        Instant updatedAt,
        List<AdminVariantDto> variants,
        List<PublicImageDto> images,
        int vatRate,
        int warrantyMonths
    ) {}

    public record CategoryUpsertRequest(
        Long parentId,
        @NotBlank String name,
        @NotBlank String slug,
        Integer sortOrder,
        Boolean active,
        String imageUrl,
        String description
    ) {}

    public record ProductUpsertRequest(
        @NotNull Long categoryId,
        @NotBlank String name,
        @NotBlank String slug,
        String brand,
        String summary,
        String description,
        Map<String, Object> specs,
        List<Map<String, Object>> layers,
        @NotBlank String status,
        Integer vatRate,
        Integer warrantyMonths
    ) {}

    public record VariantUpsertRequest(
        String sku,
        String barcode,
        String sizeLabel,
        String colorLabel,
        @Min(0) long priceVnd,
        Long compareAtVnd,
        @Min(0) long costVnd,
        String imageUrl,
        Integer weightGrams,
        Boolean active,
        String thicknessLabel,
        String materialLabel
    ) {}

    public record ProductImageCreateRequest(
        Long variantId,
        @NotBlank String imageUrl,
        String altText,
        Integer sortOrder,
        Boolean primaryImage
    ) {}

    public record VariantGenerateRequest(
        List<String> sizes,
        List<String> colors,
        List<String> thicknesses,
        List<String> materials,
        @Min(0) long priceVnd,
        Long compareAtVnd,
        @Min(0) long costVnd
    ) {}

    public record ProductImageUpdateRequest(Long variantId, String altText, Integer sortOrder, Boolean primaryImage) {}

    public record CategoryImageRequest(String imageUrl) {}
}
