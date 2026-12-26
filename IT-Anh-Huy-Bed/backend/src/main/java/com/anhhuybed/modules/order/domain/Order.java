package com.anhhuybed.modules.order.domain;

import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.payment.domain.PaymentStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

@Entity
@Table(name = "orders")
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_code", nullable = false, unique = true, columnDefinition = "text")
    private String orderCode;

    @Column(name = "idempotency_key", unique = true, columnDefinition = "text")
    private String idempotencyKey;

    @Column(name = "branch_id", nullable = false)
    private Long branchId;

    @Column(name = "customer_id")
    private Long customerId;

    @Column(name = "customer_name", nullable = false, columnDefinition = "text")
    private String customerName;

    @Column(name = "customer_phone", nullable = false, columnDefinition = "text")
    private String customerPhone;

    @Column(name = "customer_email", columnDefinition = "text")
    private String customerEmail;

    @Column(name = "shipping_address", nullable = false, columnDefinition = "text")
    private String shippingAddress;

    @Column(nullable = false, columnDefinition = "text")
    private String channel = "WEB";

    @Enumerated(EnumType.STRING)
    @Column(name = "order_status", nullable = false, columnDefinition = "text")
    private OrderStatus orderStatus = OrderStatus.PENDING_CONFIRMATION;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status", nullable = false, columnDefinition = "text")
    private PaymentStatus paymentStatus = PaymentStatus.UNPAID;

    @Enumerated(EnumType.STRING)
    @Column(name = "fulfillment_status", nullable = false, columnDefinition = "text")
    private FulfillmentStatus fulfillmentStatus = FulfillmentStatus.UNFULFILLED;

    @Column(name = "subtotal_vnd", nullable = false)
    private long subtotalVnd = 0;

    @Column(name = "discount_vnd", nullable = false)
    private long discountVnd = 0;

    @Column(name = "shipping_fee_vnd", nullable = false)
    private long shippingFeeVnd = 0;

    @Column(name = "tax_vnd", nullable = false)
    private long taxVnd = 0;

    @Column(name = "total_vnd", nullable = false)
    private long totalVnd = 0;

    @Column(columnDefinition = "text")
    private String note;

    @Version
    @Column(nullable = false)
    private long version = 0;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "customer_group_id")
    private Long customerGroupId;

    @Column(name = "promotion_code", columnDefinition = "text")
    private String promotionCode;

    @Column(name = "carrier_code", columnDefinition = "text")
    private String carrierCode;

    @Column(name = "stock_state", nullable = false, columnDefinition = "text")
    private String stockState = "NONE";

    @Column(name = "invoice_requested", nullable = false)
    private boolean invoiceRequested = false;

    @Column(name = "invoice_company", columnDefinition = "text")
    private String invoiceCompany;

    @Column(name = "invoice_tax_code", columnDefinition = "text")
    private String invoiceTaxCode;

    @Column(name = "invoice_address", columnDefinition = "text")
    private String invoiceAddress;

    @Column(name = "invoice_email", columnDefinition = "text")
    private String invoiceEmail;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "cancel_reason", columnDefinition = "text")
    private String cancelReason;

    public Long getId() { return id; }
    public String getOrderCode() { return orderCode; }
    public void setOrderCode(String orderCode) { this.orderCode = orderCode; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public Long getBranchId() { return branchId; }
    public void setBranchId(Long branchId) { this.branchId = branchId; }
    public Long getCustomerId() { return customerId; }
    public void setCustomerId(Long customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }
    public String getShippingAddress() { return shippingAddress; }
    public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }
    public String getChannel() { return channel; }
    public void setChannel(String channel) { this.channel = channel; }
    public OrderStatus getOrderStatus() { return orderStatus; }
    public void setOrderStatus(OrderStatus orderStatus) { this.orderStatus = orderStatus; }
    public PaymentStatus getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(PaymentStatus paymentStatus) { this.paymentStatus = paymentStatus; }
    public FulfillmentStatus getFulfillmentStatus() { return fulfillmentStatus; }
    public void setFulfillmentStatus(FulfillmentStatus fulfillmentStatus) { this.fulfillmentStatus = fulfillmentStatus; }
    public long getSubtotalVnd() { return subtotalVnd; }
    public void setSubtotalVnd(long subtotalVnd) { this.subtotalVnd = subtotalVnd; }
    public long getDiscountVnd() { return discountVnd; }
    public void setDiscountVnd(long discountVnd) { this.discountVnd = discountVnd; }
    public long getShippingFeeVnd() { return shippingFeeVnd; }
    public void setShippingFeeVnd(long shippingFeeVnd) { this.shippingFeeVnd = shippingFeeVnd; }
    public long getTaxVnd() { return taxVnd; }
    public void setTaxVnd(long taxVnd) { this.taxVnd = taxVnd; }
    public long getTotalVnd() { return totalVnd; }
    public void setTotalVnd(long totalVnd) { this.totalVnd = totalVnd; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }

    public Long getCustomerGroupId() { return customerGroupId; }
    public void setCustomerGroupId(Long customerGroupId) { this.customerGroupId = customerGroupId; }
    public String getPromotionCode() { return promotionCode; }
    public void setPromotionCode(String promotionCode) { this.promotionCode = promotionCode; }
    public String getCarrierCode() { return carrierCode; }
    public void setCarrierCode(String carrierCode) { this.carrierCode = carrierCode; }
    public String getStockState() { return stockState; }
    public void setStockState(String stockState) { this.stockState = stockState; }
    public boolean isInvoiceRequested() { return invoiceRequested; }
    public void setInvoiceRequested(boolean invoiceRequested) { this.invoiceRequested = invoiceRequested; }
    public String getInvoiceCompany() { return invoiceCompany; }
    public void setInvoiceCompany(String invoiceCompany) { this.invoiceCompany = invoiceCompany; }
    public String getInvoiceTaxCode() { return invoiceTaxCode; }
    public void setInvoiceTaxCode(String invoiceTaxCode) { this.invoiceTaxCode = invoiceTaxCode; }
    public String getInvoiceAddress() { return invoiceAddress; }
    public void setInvoiceAddress(String invoiceAddress) { this.invoiceAddress = invoiceAddress; }
    public String getInvoiceEmail() { return invoiceEmail; }
    public void setInvoiceEmail(String invoiceEmail) { this.invoiceEmail = invoiceEmail; }
    public Long getCreatedBy() { return createdBy; }
    public void setCreatedBy(Long createdBy) { this.createdBy = createdBy; }
    public String getCancelReason() { return cancelReason; }
    public void setCancelReason(String cancelReason) { this.cancelReason = cancelReason; }
}
