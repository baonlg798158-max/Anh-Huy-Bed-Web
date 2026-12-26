package com.anhhuybed.modules.order;

import static org.assertj.core.api.Assertions.assertThat;

import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.order.application.OrderDtos.OrderTimelineStepDto;
import com.anhhuybed.modules.order.application.OrderTimeline;
import com.anhhuybed.modules.order.application.OrderTimeline.StatusEvent;
import com.anhhuybed.modules.order.domain.OrderStatus;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class OrderTimelineTest {

    private static final Instant T0 = Instant.parse("2026-12-01T02:00:00Z");

    private static Instant t(int hours) { return T0.plusSeconds(hours * 3600L); }

    private static List<String> codes(List<OrderTimelineStepDto> steps) {
        return steps.stream().map(OrderTimelineStepDto::code).toList();
    }

    private static List<String> states(List<OrderTimelineStepDto> steps) {
        return steps.stream().map(OrderTimelineStepDto::state).toList();
    }

    @Test
    void newOrderShowsPlacedAsCurrentAndTheRestUpcoming() {
        var steps = OrderTimeline.build(OrderStatus.PENDING_CONFIRMATION, FulfillmentStatus.UNFULFILLED, T0,
            List.of(new StatusEvent("ORDER", "PENDING_CONFIRMATION", T0)), null);
        assertThat(codes(steps)).containsExactly("PLACED", "CONFIRMED", "PACKING", "SHIPPING", "DELIVERED");
        assertThat(states(steps)).containsExactly("CURRENT", "UPCOMING", "UPCOMING", "UPCOMING", "UPCOMING");
        assertThat(steps.get(0).label()).isEqualTo("Đã đặt");
        assertThat(steps.get(0).at()).isEqualTo(T0);
        assertThat(steps.get(1).at()).isNull();
    }

    @Test
    void shippingOrderHasTimesForFinishedSteps() {
        var steps = OrderTimeline.build(OrderStatus.PROCESSING, FulfillmentStatus.IN_TRANSIT, T0, List.of(
            new StatusEvent("ORDER", "PENDING_CONFIRMATION", T0),
            new StatusEvent("PAYMENT", "PAID", t(1)),
            new StatusEvent("ORDER", "CONFIRMED", t(2)),
            new StatusEvent("FULFILLMENT", "PICKING", t(3)),
            new StatusEvent("FULFILLMENT", "PACKED", t(4)),
            new StatusEvent("FULFILLMENT", "HANDED_OVER", t(5)),
            new StatusEvent("FULFILLMENT", "IN_TRANSIT", t(6))), null);
        assertThat(states(steps)).containsExactly("DONE", "DONE", "DONE", "CURRENT", "UPCOMING");
        assertThat(steps.get(1).at()).isEqualTo(t(2));
        assertThat(steps.get(2).at()).isEqualTo(t(3));
        assertThat(steps.get(3).at()).isEqualTo(t(5));
        assertThat(steps.get(4).at()).isNull();
    }

    @Test
    void cancelledAfterConfirmEndsWithCancelled() {
        var steps = OrderTimeline.build(OrderStatus.CANCELLED, FulfillmentStatus.UNFULFILLED, T0, List.of(
            new StatusEvent("ORDER", "CONFIRMED", t(1)),
            new StatusEvent("ORDER", "CANCELLED", t(2))), null);
        assertThat(codes(steps)).containsExactly("PLACED", "CONFIRMED", "CANCELLED");
        assertThat(states(steps)).containsExactly("DONE", "DONE", "CURRENT");
        assertThat(steps.get(2).label()).isEqualTo("Đã hủy");
        assertThat(steps.get(2).at()).isEqualTo(t(2));
    }

    @Test
    void returnAfterDeliveryEndsWithReturn() {
        var steps = OrderTimeline.build(OrderStatus.COMPLETED, FulfillmentStatus.DELIVERED, T0, List.of(
            new StatusEvent("ORDER", "CONFIRMED", t(1)),
            new StatusEvent("FULFILLMENT", "DELIVERED", t(30)),
            new StatusEvent("FULFILLMENT", "REQUESTED", t(50))), t(50));
        assertThat(codes(steps)).containsExactly("PLACED", "CONFIRMED", "PACKING", "SHIPPING", "DELIVERED", "RETURNED");
        assertThat(states(steps)).containsExactly("DONE", "DONE", "DONE", "DONE", "DONE", "CURRENT");
        assertThat(steps.get(5).label()).isEqualTo("Trả hàng");
        assertThat(steps.get(5).at()).isEqualTo(t(50));
    }

    @Test
    void deliveredOrderMarksDeliveredCurrent() {
        var steps = OrderTimeline.build(OrderStatus.COMPLETED, FulfillmentStatus.DELIVERED, T0, List.of(), null);
        assertThat(states(steps)).containsExactly("DONE", "DONE", "DONE", "DONE", "CURRENT");
    }
}
