package com.anhhuybed.modules.catalog.api;

import com.anhhuybed.common.web.ApiResponse;
import java.util.List;
import java.util.Locale;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Quick SKU / barcode / name lookup for the manual order screen and barcode scanners. Read-only. */
@RestController
@RequestMapping("/api/v1/admin/variants")
public class AdminVariantSearchController {

    public record VariantHit(Long variantId, Long productId, String productName, String sku, String barcode,
                             String sizeLabel, String colorLabel, String thicknessLabel, String materialLabel,
                             long priceVnd, int available, String imageUrl) {}

    private final JdbcClient jdbc;

    public AdminVariantSearchController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/search")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<List<VariantHit>> search(@RequestParam String q) {
        String term = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        if (term.isEmpty()) return ApiResponse.ok(List.of());
        // shortcut: LIKE scan, fine for a few thousand SKUs; add pg_trgm index if catalog grows past ~50k variants
        List<VariantHit> hits = jdbc.sql("""
            SELECT v.id, p.id AS pid, p.name, v.sku, v.barcode, v.size_label, v.color_label,
                   v.thickness_label, v.material_label, v.price_vnd,
                   COALESCE((SELECT SUM(b.on_hand - b.reserved) FROM inventory_balances b WHERE b.variant_id = v.id), 0) AS avail,
                   COALESCE(v.image_url, (SELECT i.image_url FROM product_images i WHERE i.product_id = p.id
                                          ORDER BY i.is_primary DESC, i.sort_order, i.id LIMIT 1)) AS img
            FROM product_variants v JOIN products p ON p.id = v.product_id
            WHERE v.is_active AND p.status <> 'ARCHIVED'
              AND (lower(v.sku) = :exact OR v.barcode = :raw OR lower(v.sku) LIKE :like OR lower(p.name) LIKE :like)
            ORDER BY (lower(v.sku) = :exact OR v.barcode = :raw) DESC, p.name, v.id
            LIMIT 20
            """)
            .param("exact", term).param("raw", q.trim()).param("like", "%" + term + "%")
            .query((rs, i) -> new VariantHit(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9),
                rs.getLong(10), rs.getInt(11), rs.getString(12)))
            .list();
        return ApiResponse.ok(hits);
    }
}
