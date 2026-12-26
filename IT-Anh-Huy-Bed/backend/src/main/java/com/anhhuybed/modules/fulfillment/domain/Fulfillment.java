package com.anhhuybed.modules.fulfillment.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "fulfillments")
public class Fulfillment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Column(name = "warehouse_id", nullable = false)
    private Long warehouseId;

    @Column(name = "fulfillment_code", nullable = false, unique = true, columnDefinition = "text")
    private String fulfillmentCode;

    @Column(nullable = false, columnDefinition = "text")
    private String status = "PICKING";

    @Column(name = "packed_by")
    private Long packedBy;

    @Column(columnDefinition = "text")
    private String note;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }
    public Long getOrderId() { return orderId; }
    public void setOrderId(Long orderId) { this.orderId = orderId; }
    public Long getWarehouseId() { return warehouseId; }
    public void setWarehouseId(Long warehouseId) { this.warehouseId = warehouseId; }
    public String getFulfillmentCode() { return fulfillmentCode; }
    public void setFulfillmentCode(String fulfillmentCode) { this.fulfillmentCode = fulfillmentCode; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Long getPackedBy() { return packedBy; }
    public void setPackedBy(Long packedBy) { this.packedBy = packedBy; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
