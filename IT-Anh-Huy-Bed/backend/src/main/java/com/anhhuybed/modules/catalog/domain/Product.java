package com.anhhuybed.modules.catalog.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "products")
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "category_id", nullable = false)
    private Long categoryId;

    @Column(nullable = false, columnDefinition = "text")
    private String name;

    @Column(nullable = false, unique = true, columnDefinition = "text")
    private String slug;

    @Column(columnDefinition = "text")
    private String brand;

    @Column(columnDefinition = "text")
    private String summary;

    @Column(columnDefinition = "text")
    private String description;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "specs_json", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> specsJson = Map.of();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "layers_json", nullable = false, columnDefinition = "jsonb")
    private List<Map<String, Object>> layersJson = List.of();

    @Column(nullable = false, columnDefinition = "text")
    private String status = "DRAFT";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "vat_rate", nullable = false)
    private int vatRate = 10;

    @Column(name = "warranty_months", nullable = false)
    private int warrantyMonths = 0;

    public Long getId() { return id; }
    public Long getCategoryId() { return categoryId; }
    public void setCategoryId(Long categoryId) { this.categoryId = categoryId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }
    public String getBrand() { return brand; }
    public void setBrand(String brand) { this.brand = brand; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Map<String, Object> getSpecsJson() { return specsJson; }
    public void setSpecsJson(Map<String, Object> specsJson) { this.specsJson = specsJson != null ? specsJson : Map.of(); }
    public List<Map<String, Object>> getLayersJson() { return layersJson; }
    public void setLayersJson(List<Map<String, Object>> layersJson) { this.layersJson = layersJson != null ? layersJson : List.of(); }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }

    public int getVatRate() { return vatRate; }
    public void setVatRate(int vatRate) { this.vatRate = vatRate; }
    public int getWarrantyMonths() { return warrantyMonths; }
    public void setWarrantyMonths(int warrantyMonths) { this.warrantyMonths = warrantyMonths; }
}
