package com.anhhuybed.modules.catalog.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

@Entity
@Table(name = "product_variants")
public class ProductVariant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "product_id", nullable = false)
    private Long productId;

    @Column(nullable = false, unique = true, columnDefinition = "text")
    private String sku;

    @Column(unique = true, columnDefinition = "text")
    private String barcode;

    @Column(name = "size_label", columnDefinition = "text")
    private String sizeLabel;

    @Column(name = "color_label", columnDefinition = "text")
    private String colorLabel;

    @Column(name = "price_vnd", nullable = false)
    private long priceVnd;

    @Column(name = "compare_at_vnd")
    private Long compareAtVnd;

    @Column(name = "cost_vnd", nullable = false)
    private long costVnd = 0;

    @Column(name = "image_url", columnDefinition = "text")
    private String imageUrl;

    @Column(name = "weight_grams")
    private Integer weightGrams;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Version
    @Column(nullable = false)
    private long version = 0;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "thickness_label", columnDefinition = "text")
    private String thicknessLabel;

    @Column(name = "material_label", columnDefinition = "text")
    private String materialLabel;

    public Long getId() { return id; }
    public Long getProductId() { return productId; }
    public void setProductId(Long productId) { this.productId = productId; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getBarcode() { return barcode; }
    public void setBarcode(String barcode) { this.barcode = barcode; }
    public String getSizeLabel() { return sizeLabel; }
    public void setSizeLabel(String sizeLabel) { this.sizeLabel = sizeLabel; }
    public String getColorLabel() { return colorLabel; }
    public void setColorLabel(String colorLabel) { this.colorLabel = colorLabel; }
    public long getPriceVnd() { return priceVnd; }
    public void setPriceVnd(long priceVnd) { this.priceVnd = priceVnd; }
    public Long getCompareAtVnd() { return compareAtVnd; }
    public void setCompareAtVnd(Long compareAtVnd) { this.compareAtVnd = compareAtVnd; }
    public long getCostVnd() { return costVnd; }
    public void setCostVnd(long costVnd) { this.costVnd = costVnd; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public Integer getWeightGrams() { return weightGrams; }
    public void setWeightGrams(Integer weightGrams) { this.weightGrams = weightGrams; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }

    public String getThicknessLabel() { return thicknessLabel; }
    public void setThicknessLabel(String thicknessLabel) { this.thicknessLabel = thicknessLabel; }
    public String getMaterialLabel() { return materialLabel; }
    public void setMaterialLabel(String materialLabel) { this.materialLabel = materialLabel; }
}
