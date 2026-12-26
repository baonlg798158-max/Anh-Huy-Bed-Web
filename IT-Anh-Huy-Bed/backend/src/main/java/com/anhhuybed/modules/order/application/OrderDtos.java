package com.anhhuybed.modules.order.application;

import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.order.domain.OrderStatus;
import com.anhhuybed.modules.payment.domain.PaymentStatus;
import java.time.Instant;
import java.util.List;

public final class OrderDtos {
    private OrderDtos() {}

    public record OrderLineDto(
        Long id,
        Long variantId,
        String skuSnapshot,
        String nameSnapshot,
        String sizeSnapshot,
        String colorSnapshot,
        int quantity,
        long unitPriceVnd,
        long discountVnd,
        long taxVnd,
        long lineTotalVnd
    ) {}

    public record OrderSummaryDto(
        Long id,
        String orderCode,
        Long branchId,
        Long customerId,
        String customerName,
        String customerPhone,
        String channel,
        OrderStatus orderStatus,
        PaymentStatus paymentStatus,
        FulfillmentStatus fulfillmentStatus,
        long totalVnd,
        Instant createdAt,
        Instant updatedAt
    ) {}

    public record OrderDetailDto(
        Long id,
        String orderCode,
        Long branchId,
        Long customerId,
        String customerName,
        String customerPhone,
        String customerEmail,
        String shippingAddress,
        String channel,
        OrderStatus orderStatus,
        PaymentStatus paymentStatus,
        FulfillmentStatus fulfillmentStatus,
        long subtotalVnd,
        long discountVnd,
        long shippingFeeVnd,
        long taxVnd,
        long totalVnd,
        String note,
        Instant createdAt,
        Instant updatedAt,
        List<OrderLineDto> lines,
        String promotionCode,
        String carrierCode,
        String stockState,
        boolean invoiceRequested,
        String invoiceCompany,
        String invoiceTaxCode,
        String invoiceAddress,
        String invoiceEmail,
        String cancelReason,
        List<OrderTimelineStepDto> statusTimeline
    ) {}

    public record PublicOrderLookupDto(
        String orderCode,
        String customerName,
        String maskedPhone,
        String maskedEmail,
        String maskedAddress,
        OrderStatus orderStatus,
        PaymentStatus paymentStatus,
        FulfillmentStatus fulfillmentStatus,
        long subtotalVnd,
        long discountVnd,
        long shippingFeeVnd,
        long totalVnd,
        Instant createdAt,
        Instant updatedAt,
        List<OrderLineDto> lines,
        List<OrderTimelineStepDto> statusTimeline
    ) {}

    /**
     * One step of the customer-facing order timeline. Carries only the step code, its Vietnamese label,
     * its state (DONE, CURRENT, UPCOMING) and when it was reached: never staff names or internal notes.
     */
    public record OrderTimelineStepDto(String code, String label, String state, Instant at) {}
}
