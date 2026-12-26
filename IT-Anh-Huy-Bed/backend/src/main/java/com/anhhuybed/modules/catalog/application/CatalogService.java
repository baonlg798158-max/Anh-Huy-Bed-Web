package com.anhhuybed.modules.catalog.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.catalog.application.CatalogDtos.AdminProductDetailDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.AdminVariantDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.CategoryUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.ProductImageCreateRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.ProductUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicCategoryDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicImageDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicProductDetailDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicProductSummaryDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.PublicVariantDto;
import com.anhhuybed.modules.catalog.application.CatalogDtos.VariantUpsertRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.VariantGenerateRequest;
import com.anhhuybed.modules.catalog.application.CatalogDtos.ProductImageUpdateRequest;
import com.anhhuybed.modules.catalog.domain.Category;
import com.anhhuybed.modules.catalog.domain.Product;
import com.anhhuybed.modules.catalog.domain.ProductImage;
import com.anhhuybed.modules.catalog.domain.ProductVariant;
import com.anhhuybed.modules.catalog.infrastructure.CategoryRepository;
import com.anhhuybed.modules.catalog.infrastructure.ProductImageRepository;
import com.anhhuybed.modules.catalog.infrastructure.ProductRepository;
import com.anhhuybed.modules.catalog.infrastructure.ProductVariantRepository;
import com.anhhuybed.modules.inventory.application.InventoryService;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CatalogService {

    private static final Set<String> VALID_STATUSES = Set.of("DRAFT", "ACTIVE", "ARCHIVED");

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductImageRepository imageRepository;
    private final InventoryService inventoryService;
    private final AuditLogService auditLogService;
    private com.anhhuybed.modules.config.ConfigService configService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setConfigService(com.anhhuybed.modules.config.ConfigService configService) {
        this.configService = configService;
    }

    /** Owner-managed COLOR attributes (Cài đặt chung) give each colour label its swatch hex. */
    private Map<String, String> colorHexByLabel() {
        if (configService == null) return Map.of();
        Map<String, String> m = new java.util.HashMap<>();
        for (var a : configService.attributes("COLOR")) {
            if (a.colorHex() != null && !a.colorHex().isBlank()) m.put(a.value().trim().toLowerCase(Locale.ROOT), a.colorHex());
        }
        return m;
    }

    public CatalogService(
        CategoryRepository categoryRepository,
        ProductRepository productRepository,
        ProductVariantRepository variantRepository,
        ProductImageRepository imageRepository,
        InventoryService inventoryService,
        AuditLogService auditLogService
    ) {
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
        this.variantRepository = variantRepository;
        this.imageRepository = imageRepository;
        this.inventoryService = inventoryService;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public List<PublicCategoryDto> listPublicCategories() {
        return categoryRepository.findByActiveTrueOrderBySortOrderAscIdAsc().stream()
            .map(c -> new PublicCategoryDto(c.getId(), c.getParentId(), c.getName(), c.getSlug(), c.getSortOrder(), c.getImageUrl(), c.getDescription()))
            .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<PublicProductSummaryDto> searchPublicProducts(
        String q,
        String categorySlug,
        String size,
        Long minPrice,
        Long maxPrice,
        Boolean inStockOnly,
        String sort,
        Pageable pageable
    ) {
        Long categoryId = null;
        if (categorySlug != null && !categorySlug.isBlank()) {
            categoryId = categoryRepository.findBySlug(categorySlug.trim())
                .map(Category::getId)
                .orElse(-1L);
        }

        final Long targetCatId = categoryId;
        Specification<Product> spec = (root, query, cb) -> cb.equal(root.get("status"), "ACTIVE");
        if (targetCatId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("categoryId"), targetCatId));
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("name")), like),
                cb.like(cb.lower(root.get("slug")), like),
                cb.like(cb.lower(cb.coalesce(root.get("brand"), "")), like)
            ));
        }

        Page<Product> page = productRepository.findAll(spec, pageable);
        List<Long> productIds = page.getContent().stream().map(Product::getId).toList();
        if (productIds.isEmpty()) {
            return PageResponse.from(page.map(p -> null));
        }

        Map<Long, Category> catMap = categoryRepository.findAll().stream()
            .collect(Collectors.toMap(Category::getId, c -> c));
        List<ProductVariant> allVariants = variantRepository.findByProductIdInAndActiveTrue(productIds);
        Map<Long, List<ProductVariant>> variantsByProduct = allVariants.stream()
            .collect(Collectors.groupingBy(ProductVariant::getProductId));
        Map<Long, Integer> stockMap = inventoryService.getPublicAvailabilityMap(
            allVariants.stream().map(ProductVariant::getId).toList()
        );
        Map<Long, List<ProductImage>> imagesByProduct = imageRepository
            .findByProductIdInOrderByPrimaryImageDescSortOrderAscIdAsc(productIds).stream()
            .collect(Collectors.groupingBy(ProductImage::getProductId));

        List<PublicProductSummaryDto> summaries = page.getContent().stream()
            .map(p -> toPublicSummary(p, catMap.get(p.getCategoryId()),
                variantsByProduct.getOrDefault(p.getId(), List.of()),
                imagesByProduct.getOrDefault(p.getId(), List.of()),
                stockMap))
            .filter(s -> size == null || size.isBlank() || s.availableSizes().stream().anyMatch(sz -> sz.equalsIgnoreCase(size.trim())))
            .filter(s -> minPrice == null || s.maxPriceVnd() >= minPrice)
            .filter(s -> maxPrice == null || s.minPriceVnd() <= maxPrice)
            .filter(s -> !Boolean.TRUE.equals(inStockOnly) || s.inStock())
            .sorted(resolveSortComparator(sort))
            .toList();

        return new PageResponse<>(summaries, page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
    }

    @Transactional(readOnly = true)
    public PublicProductDetailDto getPublicProductBySlug(String slug) {
        Product product = productRepository.findBySlugAndStatus(slug.trim(), "ACTIVE")
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm: " + slug));

        Category category = categoryRepository.findById(product.getCategoryId()).orElse(null);
        List<ProductVariant> variants = variantRepository.findByProductIdAndActiveTrueOrderByIdAsc(product.getId());
        Map<Long, Integer> stockMap = inventoryService.getPublicAvailabilityMap(
            variants.stream().map(ProductVariant::getId).toList()
        );
        List<ProductImage> images = imageRepository.findByProductIdOrderByPrimaryImageDescSortOrderAscIdAsc(product.getId());

        Map<String, String> colorHex = colorHexByLabel();
        List<PublicVariantDto> variantDtos = variants.stream()
            .map(v -> {
                int avail = stockMap.getOrDefault(v.getId(), 0);
                return new PublicVariantDto(
                    v.getId(), v.getSku(), v.getSizeLabel(), v.getColorLabel(),
                    v.getPriceVnd(), v.getCompareAtVnd(), v.getImageUrl(), avail, avail > 0, v.getThicknessLabel(), v.getMaterialLabel(),
                    v.getColorLabel() == null ? null : colorHex.get(v.getColorLabel().trim().toLowerCase(Locale.ROOT))
                );
            })
            .toList();

        List<PublicImageDto> imageDtos = images.stream()
            .map(img -> new PublicImageDto(img.getId(), img.getVariantId(), img.getImageUrl(), img.getAltText(), img.getSortOrder(), img.isPrimaryImage()))
            .toList();

        return new PublicProductDetailDto(
            product.getId(),
            product.getCategoryId(),
            category != null ? category.getName() : "",
            category != null ? category.getSlug() : "",
            product.getName(),
            product.getSlug(),
            product.getBrand(),
            product.getSummary(),
            product.getDescription(),
            product.getSpecsJson(),
            product.getLayersJson(),
            imageDtos,
            variantDtos,
            product.getWarrantyMonths()
        );
    }

    // ==================== ADMIN CATALOG CRUD ====================

    @Transactional(readOnly = true)
    public List<Category> listAdminCategories() {
        return categoryRepository.findAllByOrderBySortOrderAscIdAsc();
    }

    @Transactional
    public Category createCategory(AuthPrincipal principal, CategoryUpsertRequest req, String ip) {
        String slug = req.slug().trim().toLowerCase(Locale.ROOT);
        if (categoryRepository.existsBySlug(slug)) {
            throw new ConflictException("Slug danh mục đã tồn tại: " + slug);
        }
        Category c = new Category();
        c.setParentId(req.parentId());
        c.setName(req.name().trim());
        c.setSlug(slug);
        c.setSortOrder(req.sortOrder() != null ? req.sortOrder() : 0);
        c.setActive(req.active() == null || req.active());
        c.setImageUrl(normalizeOptional(req.imageUrl()));
        c.setDescription(normalizeOptional(req.description()));
        Category saved = categoryRepository.save(c);
        auditLogService.record("STAFF", principal.id(), null, "CATEGORY_CREATE", "CATEGORY",
            String.valueOf(saved.getId()), null, Map.of("slug", saved.getSlug(), "name", saved.getName()), ip);
        return saved;
    }

    @Transactional
    public Category updateCategory(AuthPrincipal principal, Long id, CategoryUpsertRequest req, String ip) {
        Category c = categoryRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy danh mục id=" + id));
        String slug = req.slug().trim().toLowerCase(Locale.ROOT);
        if (categoryRepository.existsBySlugAndIdNot(slug, id)) {
            throw new ConflictException("Slug danh mục đã tồn tại: " + slug);
        }
        Map<String, Object> before = Map.of("name", c.getName(), "slug", c.getSlug(), "active", c.isActive());
        c.setParentId(req.parentId());
        c.setName(req.name().trim());
        c.setSlug(slug);
        if (req.sortOrder() != null) c.setSortOrder(req.sortOrder());
        if (req.active() != null) c.setActive(req.active());
        c.setImageUrl(normalizeOptional(req.imageUrl()));
        c.setDescription(normalizeOptional(req.description()));
        Category saved = categoryRepository.save(c);
        auditLogService.record("STAFF", principal.id(), null, "CATEGORY_UPDATE", "CATEGORY",
            String.valueOf(saved.getId()), before, Map.of("name", saved.getName(), "slug", saved.getSlug(), "active", saved.isActive()), ip);
        return saved;
    }

    @Transactional
    public void deleteCategory(AuthPrincipal principal, Long id, String ip) {
        Category c = categoryRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy danh mục id=" + id));
        categoryRepository.delete(c);
        auditLogService.record("STAFF", principal.id(), null, "CATEGORY_DELETE", "CATEGORY",
            String.valueOf(id), Map.of("slug", c.getSlug()), null, ip);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminProductDetailDto> listAdminProducts(String q, Long categoryId, String status, Pageable pageable) {
        Specification<Product> spec = Specification.where(null);
        if (categoryId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("categoryId"), categoryId));
        }
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status.trim().toUpperCase(Locale.ROOT)));
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("name")), like),
                cb.like(cb.lower(root.get("slug")), like)
            ));
        }
        Page<Product> page = productRepository.findAll(spec, pageable);
        return PageResponse.from(page.map(this::toAdminDetail));
    }

    @Transactional(readOnly = true)
    public AdminProductDetailDto getAdminProduct(Long id) {
        Product p = productRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm id=" + id));
        return toAdminDetail(p);
    }

    @Transactional
    public AdminProductDetailDto createProduct(AuthPrincipal principal, ProductUpsertRequest req, String ip) {
        String slug = req.slug().trim().toLowerCase(Locale.ROOT);
        String status = validateStatus(req.status());
        if (productRepository.existsBySlug(slug)) {
            throw new ConflictException("Slug sản phẩm đã tồn tại: " + slug);
        }
        if (!categoryRepository.existsById(req.categoryId())) {
            throw new ResourceNotFoundException("Không tìm thấy danh mục id=" + req.categoryId());
        }
        Product p = new Product();
        applyProductFields(p, req, slug, status);
        Product saved = productRepository.save(p);
        auditLogService.record("STAFF", principal.id(), null, "PRODUCT_CREATE", "PRODUCT",
            String.valueOf(saved.getId()), null, Map.of("slug", saved.getSlug(), "status", saved.getStatus()), ip);
        return toAdminDetail(saved);
    }

    @Transactional
    public AdminProductDetailDto updateProduct(AuthPrincipal principal, Long id, ProductUpsertRequest req, String ip) {
        Product p = productRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm id=" + id));
        String slug = req.slug().trim().toLowerCase(Locale.ROOT);
        String status = validateStatus(req.status());
        if (productRepository.existsBySlugAndIdNot(slug, id)) {
            throw new ConflictException("Slug sản phẩm đã tồn tại: " + slug);
        }
        Map<String, Object> before = Map.of("name", p.getName(), "slug", p.getSlug(), "status", p.getStatus());
        applyProductFields(p, req, slug, status);
        p.setUpdatedAt(Instant.now());
        Product saved = productRepository.save(p);
        auditLogService.record("STAFF", principal.id(), null, "PRODUCT_UPDATE", "PRODUCT",
            String.valueOf(saved.getId()), before, Map.of("name", saved.getName(), "slug", saved.getSlug(), "status", saved.getStatus()), ip);
        return toAdminDetail(saved);
    }

    @Transactional
    public void deleteProduct(AuthPrincipal principal, Long id, String ip) {
        Product p = productRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm id=" + id));
        p.setStatus("ARCHIVED");
        p.setUpdatedAt(Instant.now());
        productRepository.save(p);
        auditLogService.record("STAFF", principal.id(), null, "PRODUCT_ARCHIVE", "PRODUCT",
            String.valueOf(id), Map.of("slug", p.getSlug()), Map.of("status", "ARCHIVED"), ip);
    }

    @Transactional
    public AdminVariantDto createVariant(AuthPrincipal principal, Long productId, VariantUpsertRequest req, String ip) {
        Product product = productRepository.findById(productId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm id=" + productId));
        String sku = req.sku() == null || req.sku().isBlank()
            ? uniqueSku(product, req.sizeLabel(), req.colorLabel(), req.thicknessLabel())
            : req.sku().trim().toUpperCase(Locale.ROOT);
        if (variantRepository.existsBySku(sku)) {
            throw new ConflictException("SKU đã tồn tại: " + sku);
        }
        String barcode = normalizeOptional(req.barcode());
        if (barcode != null && variantRepository.existsByBarcode(barcode)) {
            throw new ConflictException("Barcode đã tồn tại: " + barcode);
        }
        ProductVariant v = new ProductVariant();
        v.setProductId(productId);
        applyVariantFields(v, req, sku, barcode);
        ProductVariant saved = variantRepository.save(v);
        if (saved.getBarcode() == null) {
            saved.setBarcode(uniqueBarcode(saved.getId()));
            saved = variantRepository.save(saved);
        }
        auditLogService.record("STAFF", principal.id(), null, "VARIANT_CREATE", "PRODUCT_VARIANT",
            String.valueOf(saved.getId()), null, Map.of("sku", saved.getSku(), "priceVnd", saved.getPriceVnd()), ip);
        return toAdminVariant(saved);
    }

    @Transactional
    public AdminVariantDto updateVariant(AuthPrincipal principal, Long productId, Long variantId, VariantUpsertRequest req, String ip) {
        ProductVariant v = variantRepository.findById(variantId)
            .filter(item -> Objects.equals(item.getProductId(), productId))
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy biến thể id=" + variantId));
        String sku = req.sku() == null || req.sku().isBlank() ? v.getSku() : req.sku().trim().toUpperCase(Locale.ROOT);
        if (variantRepository.existsBySkuAndIdNot(sku, variantId)) {
            throw new ConflictException("SKU đã tồn tại: " + sku);
        }
        String barcode = normalizeOptional(req.barcode());
        if (barcode == null) barcode = v.getBarcode() != null ? v.getBarcode() : uniqueBarcode(variantId);
        if (variantRepository.existsByBarcodeAndIdNot(barcode, variantId)) {
            throw new ConflictException("Barcode đã tồn tại: " + barcode);
        }
        Map<String, Object> before = Map.of("sku", v.getSku(), "priceVnd", v.getPriceVnd());
        applyVariantFields(v, req, sku, barcode);
        v.setUpdatedAt(Instant.now());
        ProductVariant saved = variantRepository.save(v);
        auditLogService.record("STAFF", principal.id(), null, "VARIANT_UPDATE", "PRODUCT_VARIANT",
            String.valueOf(saved.getId()), before, Map.of("sku", saved.getSku(), "priceVnd", saved.getPriceVnd()), ip);
        return toAdminVariant(saved);
    }

    @Transactional
    public void deleteVariant(AuthPrincipal principal, Long productId, Long variantId, String ip) {
        ProductVariant v = variantRepository.findById(variantId)
            .filter(item -> Objects.equals(item.getProductId(), productId))
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy biến thể id=" + variantId));
        v.setActive(false);
        v.setUpdatedAt(Instant.now());
        variantRepository.save(v);
        auditLogService.record("STAFF", principal.id(), null, "VARIANT_DEACTIVATE", "PRODUCT_VARIANT",
            String.valueOf(variantId), Map.of("sku", v.getSku()), Map.of("active", false), ip);
    }

    @Transactional
    public PublicImageDto addImage(AuthPrincipal principal, Long productId, ProductImageCreateRequest req, String ip) {
        if (!productRepository.existsById(productId)) {
            throw new ResourceNotFoundException("Không tìm thấy sản phẩm id=" + productId);
        }
        ProductImage img = new ProductImage();
        img.setProductId(productId);
        img.setVariantId(req.variantId());
        img.setImageUrl(req.imageUrl().trim());
        img.setAltText(normalizeOptional(req.altText()));
        img.setSortOrder(req.sortOrder() != null ? req.sortOrder() : 0);
        List<ProductImage> current = imageRepository.findByProductIdOrderByPrimaryImageDescSortOrderAscIdAsc(productId);
        boolean makePrimary = Boolean.TRUE.equals(req.primaryImage()) || current.isEmpty();
        if (makePrimary) {
            current.stream().filter(ProductImage::isPrimaryImage).forEach(o -> { o.setPrimaryImage(false); imageRepository.save(o); });
        }
        if (req.sortOrder() == null) img.setSortOrder(current.size());
        img.setPrimaryImage(makePrimary);
        ProductImage saved = imageRepository.save(img);
        auditLogService.record("STAFF", principal.id(), null, "PRODUCT_IMAGE_ADD", "PRODUCT_IMAGE",
            String.valueOf(saved.getId()), null, Map.of("productId", productId, "imageUrl", saved.getImageUrl()), ip);
        return new PublicImageDto(saved.getId(), saved.getVariantId(), saved.getImageUrl(), saved.getAltText(), saved.getSortOrder(), saved.isPrimaryImage());
    }

    @Transactional
    public void deleteImage(AuthPrincipal principal, Long productId, Long imageId, String ip) {
        ProductImage img = imageRepository.findById(imageId)
            .filter(i -> Objects.equals(i.getProductId(), productId))
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ảnh id=" + imageId));
        imageRepository.delete(img);
        auditLogService.record("STAFF", principal.id(), null, "PRODUCT_IMAGE_DELETE", "PRODUCT_IMAGE",
            String.valueOf(imageId), Map.of("imageUrl", img.getImageUrl()), null, ip);
    }


    // ==================== VARIANT GENERATOR / CODES ====================

    /** Creates every size × color × thickness × material combination that does not exist yet. */
    @Transactional
    public List<AdminVariantDto> generateVariants(AuthPrincipal principal, Long productId, VariantGenerateRequest req, String ip) {
        Product product = productRepository.findById(productId)
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm id=" + productId));
        List<String> sizes = orNull(req.sizes());
        List<String> colors = orNull(req.colors());
        List<String> thick = orNull(req.thicknesses());
        List<String> mats = orNull(req.materials());
        long combos = (long) sizes.size() * colors.size() * thick.size() * mats.size();
        if (combos > 200) throw new BusinessRuleException("Quá nhiều tổ hợp (" + combos + "), tối đa 200 mỗi lần");
        if (sizes.size() == 1 && colors.size() == 1 && thick.size() == 1 && mats.size() == 1 && sizes.get(0) == null
            && colors.get(0) == null && thick.get(0) == null && mats.get(0) == null) {
            throw new BusinessRuleException("Chọn ít nhất một kích thước, màu, độ dày hoặc chất liệu");
        }
        List<ProductVariant> existing = variantRepository.findByProductIdOrderByIdAsc(productId);
        List<AdminVariantDto> created = new java.util.ArrayList<>();
        for (String size : sizes) for (String color : colors) for (String t : thick) for (String m : mats) {
            boolean dup = existing.stream().anyMatch(v -> Objects.equals(v.getSizeLabel(), size) && Objects.equals(v.getColorLabel(), color)
                && Objects.equals(v.getThicknessLabel(), t) && Objects.equals(v.getMaterialLabel(), m));
            if (dup) continue;
            VariantUpsertRequest vr = new VariantUpsertRequest(null, null, size, color, req.priceVnd(), req.compareAtVnd(),
                req.costVnd(), null, null, true, t, m);
            created.add(createVariant(principal, product.getId(), vr, ip));
        }
        return created;
    }

    private static List<String> orNull(List<String> in) {
        List<String> out = in == null ? List.of() : in.stream().filter(x -> x != null && !x.isBlank()).map(String::trim).distinct().toList();
        return out.isEmpty() ? java.util.Collections.singletonList(null) : out;
    }

    /** Readable SKU: product initials + size digits + color/thickness initials, e.g. NCSTN-1M6-TK. */
    public String uniqueSku(Product product, String size, String color, String thickness) {
        StringBuilder base = new StringBuilder(initials(product.getSlug(), 5));
        if (size != null && !size.isBlank()) base.append('-').append(size.toUpperCase(Locale.ROOT).replaceAll("X2M$", "").replaceAll("[^A-Z0-9]", ""));
        if (color != null && !color.isBlank()) base.append('-').append(initials(stripAccents(color), 3));
        if (thickness != null && !thickness.isBlank()) base.append('-').append(thickness.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", ""));
        String sku = base.toString();
        if (sku.length() > 56) sku = sku.substring(0, 56);
        String candidate = sku;
        for (int i = 2; variantRepository.existsBySku(candidate); i++) candidate = sku + "-" + i;
        return candidate;
    }

    /** Internal EAN-13 in the in-store prefix range 200–299 so it never collides with a manufacturer barcode. */
    public String uniqueBarcode(Long seed) {
        for (long n = seed; ; n += 1_000_000) {
            String code = ean13("20" + String.format("%010d", n % 10_000_000_000L));
            if (!variantRepository.existsByBarcode(code)) return code;
        }
    }

    public static String ean13(String twelveDigits) {
        int sum = 0;
        for (int i = 0; i < 12; i++) sum += (twelveDigits.charAt(i) - '0') * (i % 2 == 0 ? 1 : 3);
        return twelveDigits + ((10 - sum % 10) % 10);
    }

    private static String initials(String text, int max) {
        StringBuilder b = new StringBuilder();
        for (String w : stripAccents(text).toUpperCase(Locale.ROOT).split("[^A-Z0-9]+")) {
            if (!w.isEmpty()) b.append(w.charAt(0));
            if (b.length() >= max) break;
        }
        return b.length() == 0 ? "AH" : b.toString();
    }

    private static String stripAccents(String s) {
        return java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").replace('đ', 'd').replace('Đ', 'D');
    }

    @Transactional
    public PublicImageDto updateImage(AuthPrincipal principal, Long productId, Long imageId, ProductImageUpdateRequest req, String ip) {
        ProductImage img = imageRepository.findById(imageId)
            .filter(i -> Objects.equals(i.getProductId(), productId))
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ảnh id=" + imageId));
        if (Boolean.TRUE.equals(req.primaryImage())) {
            imageRepository.findByProductIdOrderByPrimaryImageDescSortOrderAscIdAsc(productId).forEach(other -> {
                if (other.isPrimaryImage() && !other.getId().equals(imageId)) {
                    other.setPrimaryImage(false);
                    imageRepository.save(other);
                }
            });
            img.setPrimaryImage(true);
        }
        img.setVariantId(req.variantId());
        if (req.altText() != null) img.setAltText(normalizeOptional(req.altText()));
        if (req.sortOrder() != null) img.setSortOrder(req.sortOrder());
        ProductImage saved = imageRepository.save(img);
        auditLogService.record("STAFF", principal.id(), null, "PRODUCT_IMAGE_UPDATE", "PRODUCT_IMAGE",
            String.valueOf(imageId), null, Map.of("primary", saved.isPrimaryImage()), ip);
        return new PublicImageDto(saved.getId(), saved.getVariantId(), saved.getImageUrl(), saved.getAltText(), saved.getSortOrder(), saved.isPrimaryImage());
    }

    private AdminProductDetailDto toAdminDetail(Product p) {
        List<AdminVariantDto> variants = variantRepository.findByProductIdOrderByIdAsc(p.getId()).stream()
            .map(this::toAdminVariant)
            .toList();
        List<PublicImageDto> images = imageRepository.findByProductIdOrderByPrimaryImageDescSortOrderAscIdAsc(p.getId()).stream()
            .map(i -> new PublicImageDto(i.getId(), i.getVariantId(), i.getImageUrl(), i.getAltText(), i.getSortOrder(), i.isPrimaryImage()))
            .toList();
        return new AdminProductDetailDto(
            p.getId(), p.getCategoryId(), p.getName(), p.getSlug(), p.getBrand(),
            p.getSummary(), p.getDescription(), p.getSpecsJson(), p.getLayersJson(),
            p.getStatus(), p.getCreatedAt(), p.getUpdatedAt(), variants, images, p.getVatRate(), p.getWarrantyMonths()
        );
    }

    private AdminVariantDto toAdminVariant(ProductVariant v) {
        return new AdminVariantDto(
            v.getId(), v.getSku(), v.getBarcode(), v.getSizeLabel(), v.getColorLabel(),
            v.getPriceVnd(), v.getCompareAtVnd(), com.anhhuybed.common.security.CurrentStaff.canSeeCost() ? v.getCostVnd() : 0L, v.getImageUrl(), v.getWeightGrams(), v.isActive(),
            v.getThicknessLabel(), v.getMaterialLabel()
        );
    }

    private PublicProductSummaryDto toPublicSummary(
        Product p,
        Category cat,
        List<ProductVariant> variants,
        List<ProductImage> images,
        Map<Long, Integer> stockMap
    ) {
        long minPrice = variants.stream().mapToLong(ProductVariant::getPriceVnd).min().orElse(0L);
        long maxPrice = variants.stream().mapToLong(ProductVariant::getPriceVnd).max().orElse(0L);
        int totalAvail = variants.stream().mapToInt(v -> stockMap.getOrDefault(v.getId(), 0)).sum();
        List<String> sizes = variants.stream()
            .map(ProductVariant::getSizeLabel)
            .filter(s -> s != null && !s.isBlank())
            .distinct()
            .toList();
        String primaryImg = !images.isEmpty()
            ? images.get(0).getImageUrl()
            : variants.stream().map(ProductVariant::getImageUrl).filter(Objects::nonNull).findFirst().orElse(null);

        return new PublicProductSummaryDto(
            p.getId(),
            p.getCategoryId(),
            cat != null ? cat.getName() : "",
            cat != null ? cat.getSlug() : "",
            p.getName(),
            p.getSlug(),
            p.getBrand(),
            p.getSummary(),
            primaryImg,
            minPrice,
            maxPrice,
            totalAvail,
            totalAvail > 0,
            sizes
        );
    }

    private static void applyProductFields(Product p, ProductUpsertRequest req, String slug, String status) {
        p.setCategoryId(req.categoryId());
        p.setName(req.name().trim());
        p.setSlug(slug);
        p.setBrand(normalizeOptional(req.brand()));
        p.setSummary(normalizeOptional(req.summary()));
        p.setDescription(normalizeOptional(req.description()));
        p.setSpecsJson(req.specs() != null ? new HashMap<>(req.specs()) : Map.of());
        p.setLayersJson(req.layers() != null ? req.layers() : List.of());
        p.setStatus(status);
        if (req.vatRate() != null) {
            if (req.vatRate() < 0 || req.vatRate() > 100) throw new BusinessRuleException("Thuế VAT phải từ 0 đến 100%");
            p.setVatRate(req.vatRate());
        }
        if (req.warrantyMonths() != null) {
            if (req.warrantyMonths() < 0 || req.warrantyMonths() > 600) throw new BusinessRuleException("Số tháng bảo hành không hợp lệ");
            p.setWarrantyMonths(req.warrantyMonths());
        }
    }

    private static void applyVariantFields(ProductVariant v, VariantUpsertRequest req, String sku, String barcode) {
        v.setSku(sku);
        v.setBarcode(barcode);
        v.setSizeLabel(normalizeOptional(req.sizeLabel()));
        v.setColorLabel(normalizeOptional(req.colorLabel()));
        v.setPriceVnd(req.priceVnd());
        v.setCompareAtVnd(req.compareAtVnd());
        v.setCostVnd(req.costVnd());
        v.setImageUrl(normalizeOptional(req.imageUrl()));
        v.setWeightGrams(req.weightGrams());
        v.setThicknessLabel(normalizeOptional(req.thicknessLabel()));
        v.setMaterialLabel(normalizeOptional(req.materialLabel()));
        if (req.active() != null) v.setActive(req.active());
    }

    private static String validateStatus(String raw) {
        String s = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(s)) {
            throw new BusinessRuleException("Trạng thái sản phẩm phải là DRAFT, ACTIVE hoặc ARCHIVED");
        }
        return s;
    }

    private static String normalizeOptional(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private static Comparator<PublicProductSummaryDto> resolveSortComparator(String sort) {
        if ("price_asc".equalsIgnoreCase(sort)) {
            return Comparator.comparingLong(PublicProductSummaryDto::minPriceVnd);
        }
        if ("price_desc".equalsIgnoreCase(sort)) {
            return Comparator.comparingLong(PublicProductSummaryDto::minPriceVnd).reversed();
        }
        return Comparator.comparingLong(PublicProductSummaryDto::id).reversed();
    }
}
