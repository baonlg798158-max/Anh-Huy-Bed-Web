package com.anhhuybed.modules.fulfillment.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "shipments")
public class Shipment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Column(name = "fulfillment_id")
    private Long fulfillmentId;

    @Column(name = "carrier_code", nullable = false, columnDefinition = "text")
    private String carrierCode;

    @Column(name = "tracking_number", columnDefinition = "text")
    private String trackingNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "text")
    private ShipmentStatus status = ShipmentStatus.PENDING;

    @Column(name = "shipping_fee_vnd", nullable = false)
    private long shippingFeeVnd = 0;

    @Column(name = "cod_amount_vnd", nullable = false)
    private long codAmountVnd = 0;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }
    public Long getOrderId() { return orderId; }
    public void setOrderId(Long orderId) { this.orderId = orderId; }
    public Long getFulfillmentId() { return fulfillmentId; }
    public void setFulfillmentId(Long fulfillmentId) { this.fulfillmentId = fulfillmentId; }
    public String getCarrierCode() { return carrierCode; }
    public void setCarrierCode(String carrierCode) { this.carrierCode = carrierCode; }
    public String getTrackingNumber() { return trackingNumber; }
    public void setTrackingNumber(String trackingNumber) { this.trackingNumber = trackingNumber; }
    public ShipmentStatus getStatus() { return status; }
    public void setStatus(ShipmentStatus status) { this.status = status; }
    public long getShippingFeeVnd() { return shippingFeeVnd; }
    public void setShippingFeeVnd(long shippingFeeVnd) { this.shippingFeeVnd = shippingFeeVnd; }
    public long getCodAmountVnd() { return codAmountVnd; }
    public void setCodAmountVnd(long codAmountVnd) { this.codAmountVnd = codAmountVnd; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
