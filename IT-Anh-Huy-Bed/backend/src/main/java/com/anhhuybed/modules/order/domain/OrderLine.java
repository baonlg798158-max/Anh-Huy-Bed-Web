package com.anhhuybed.modules.order.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "order_lines")
public class OrderLine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Column(name = "variant_id")
    private Long variantId;

    @Column(name = "sku_snapshot", nullable = false, columnDefinition = "text")
    private String skuSnapshot;

    @Column(name = "name_snapshot", nullable = false, columnDefinition = "text")
    private String nameSnapshot;

    @Column(name = "size_snapshot", columnDefinition = "text")
    private String sizeSnapshot;

    @Column(name = "color_snapshot", columnDefinition = "text")
    private String colorSnapshot;

    @Column(nullable = false)
    private int quantity;

    @Column(name = "unit_price_vnd", nullable = false)
    private long unitPriceVnd;

    @Column(name = "discount_vnd", nullable = false)
    private long discountVnd = 0;

    @Column(name = "tax_vnd", nullable = false)
    private long taxVnd = 0;

    @Column(name = "line_total_vnd", nullable = false)
    private long lineTotalVnd;

    public Long getId() { return id; }
    public Long getOrderId() { return orderId; }
    public void setOrderId(Long orderId) { this.orderId = orderId; }
    public Long getVariantId() { return variantId; }
    public void setVariantId(Long variantId) { this.variantId = variantId; }
    public String getSkuSnapshot() { return skuSnapshot; }
    public void setSkuSnapshot(String skuSnapshot) { this.skuSnapshot = skuSnapshot; }
    public String getNameSnapshot() { return nameSnapshot; }
    public void setNameSnapshot(String nameSnapshot) { this.nameSnapshot = nameSnapshot; }
    public String getSizeSnapshot() { return sizeSnapshot; }
    public void setSizeSnapshot(String sizeSnapshot) { this.sizeSnapshot = sizeSnapshot; }
    public String getColorSnapshot() { return colorSnapshot; }
    public void setColorSnapshot(String colorSnapshot) { this.colorSnapshot = colorSnapshot; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
    public long getUnitPriceVnd() { return unitPriceVnd; }
    public void setUnitPriceVnd(long unitPriceVnd) { this.unitPriceVnd = unitPriceVnd; }
    public long getDiscountVnd() { return discountVnd; }
    public void setDiscountVnd(long discountVnd) { this.discountVnd = discountVnd; }
    public long getTaxVnd() { return taxVnd; }
    public void setTaxVnd(long taxVnd) { this.taxVnd = taxVnd; }
    public long getLineTotalVnd() { return lineTotalVnd; }
    public void setLineTotalVnd(long lineTotalVnd) { this.lineTotalVnd = lineTotalVnd; }
}
