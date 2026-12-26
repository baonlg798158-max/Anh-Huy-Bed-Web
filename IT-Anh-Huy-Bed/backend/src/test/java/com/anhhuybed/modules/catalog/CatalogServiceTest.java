package com.anhhuybed.modules.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.catalog.application.CatalogDtos.CategoryUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.ProductUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicProductDetailDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.VariantUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogService;
import com.anhhuybed.modules.catalog.domain.Category;
import com.anhhuybed.modules.catalog.domain.Product;
import com.anhhuybed.modules.catalog.domain.ProductVariant;
import com.anhhuybed.modules.catalog.infrastructure.CategoryRepository;
import com.anhhuybed.modules.catalog.infrastructure.ProductImageRepository;
import com.anhhuybed.modules.catalog.infrastructure.ProductRepository;
import com.anhhuybed.modules.catalog.infrastructure.ProductVariantRepository;
import com.anhhuybed.modules.inventory.application.InventoryService;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class CatalogServiceTest {

    @Mock private CategoryRepository categoryRepository;
    @Mock private ProductRepository productRepository;
    @Mock private ProductVariantRepository variantRepository;
    @Mock private ProductImageRepository imageRepository;
    @Mock private InventoryService inventoryService;
    @Mock private AuditLogService auditLogService;

    private CatalogService catalogService;
    private AuthPrincipal staffPrincipal;

    @BeforeEach
    void setUp() {
        catalogService = new CatalogService(
            categoryRepository, productRepository, variantRepository, imageRepository, inventoryService, auditLogService
        );
        staffPrincipal = new AuthPrincipal(1L, ActorType.STAFF, "admin@anhhuy.vn", "Admin", Set.of("SUPER_ADMIN"), Set.of("CATALOG_WRITE"), Set.of());
    }

    @Test
    void createCategoryRejectsDuplicateSlug() {
        when(categoryRepository.existsBySlug("nem-cao-su")).thenReturn(true);

        CategoryUpsertRequest req = new CategoryUpsertRequest(null, "Nệm Cao Su", "nem-cao-su", 1, true, null, null);

        assertThatThrownBy(() -> catalogService.createCategory(staffPrincipal, req, "127.0.0.1"))
            .isInstanceOf(ConflictException.class);
    }

    @Test
    void createProductRejectsInvalidStatus() {
        ProductUpsertRequest req = new ProductUpsertRequest(
            1L, "Nệm Foam", "nem-foam", "Anh Huy", "Tóm tắt", "Mô tả", Map.of(), List.of(), "INVALID_STATUS", null, null
        );

        assertThatThrownBy(() -> catalogService.createProduct(staffPrincipal, req, "127.0.0.1"))
            .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void createVariantRejectsDuplicateSku() {
        Product p = new Product();
        ReflectionTestUtils.setField(p, "id", 10L);
        p.setSlug("nem-foam");
        when(productRepository.findById(10L)).thenReturn(java.util.Optional.of(p));
        when(variantRepository.existsBySku("AH-160-200")).thenReturn(true);

        VariantUpsertRequest req = new VariantUpsertRequest(
            "ah-160-200", null, "160x200", "Trắng", 8_500_000L, 9_500_000L, 5_000_000L, null, 25000, true, null, null
        );

        assertThatThrownBy(() -> catalogService.createVariant(staffPrincipal, 10L, req, "127.0.0.1"))
            .isInstanceOf(ConflictException.class);
    }

    @Test
    void getPublicProductBySlugReturnsVariantAvailability() {
        Product product = new Product();
        ReflectionTestUtils.setField(product, "id", 10L);
        product.setCategoryId(2L);
        product.setName("Nệm Cao Su Thiên Nhiên");
        product.setSlug("nem-cao-su-thien-nhien");
        product.setStatus("ACTIVE");

        Category category = new Category();
        ReflectionTestUtils.setField(category, "id", 2L);
        category.setName("Nệm Cao Su");
        category.setSlug("nem-cao-su");

        ProductVariant variant = new ProductVariant();
        ReflectionTestUtils.setField(variant, "id", 100L);
        variant.setProductId(10L);
        variant.setSku("NCS-160");
        variant.setPriceVnd(12_000_000L);
        variant.setActive(true);

        when(productRepository.findBySlugAndStatus("nem-cao-su-thien-nhien", "ACTIVE")).thenReturn(Optional.of(product));
        when(categoryRepository.findById(2L)).thenReturn(Optional.of(category));
        when(variantRepository.findByProductIdAndActiveTrueOrderByIdAsc(10L)).thenReturn(List.of(variant));
        when(inventoryService.getPublicAvailabilityMap(anyList())).thenReturn(Map.of(100L, 7));
        when(imageRepository.findByProductIdOrderByPrimaryImageDescSortOrderAscIdAsc(10L)).thenReturn(List.of());

        PublicProductDetailDto detail = catalogService.getPublicProductBySlug("nem-cao-su-thien-nhien");

        assertThat(detail.slug()).isEqualTo("nem-cao-su-thien-nhien");
        assertThat(detail.variants()).hasSize(1);
        assertThat(detail.variants().get(0).availableQuantity()).isEqualTo(7);
        assertThat(detail.variants().get(0).inStock()).isTrue();
    }

    @Test
    void createCategoryRecordsAuditLog() {
        when(categoryRepository.existsBySlug("goi-ngu")).thenReturn(false);
        when(categoryRepository.save(any(Category.class))).thenAnswer(inv -> {
            Category c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 5L);
            return c;
        });

        CategoryUpsertRequest req = new CategoryUpsertRequest(null, "Gối Ngủ", "goi-ngu", 2, true, "https://cdn.example/goi.webp", null);
        Category created = catalogService.createCategory(staffPrincipal, req, "127.0.0.1");

        assertThat(created.getId()).isEqualTo(5L);
        verify(auditLogService).record(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void ean13CheckDigitMatchesStandard() {
        // 400638133393 -> 4006381333931 is the classic EAN-13 example
        assertThat(CatalogService.ean13("400638133393")).isEqualTo("4006381333931");
        assertThat(catalogService.uniqueBarcode(42L)).hasSize(13).startsWith("20");
    }

    @Test
    void autoSkuUsesProductInitialsSizeAndColor() {
        Product p = new Product();
        p.setSlug("nem-cao-su-thien-nhien");
        when(variantRepository.existsBySku(any())).thenReturn(false);
        assertThat(catalogService.uniqueSku(p, "1m6x2m", "Xám nhạt", "15cm")).isEqualTo("NCSTN-1M6-XN-15CM");
    }
}
