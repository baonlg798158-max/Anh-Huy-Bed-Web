package com.anhhuybed.modules.order.application;

import com.anhhuybed.modules.fulfillment.domain.FulfillmentStatus;
import com.anhhuybed.modules.order.application.OrderDtos.OrderTimelineStepDto;
import com.anhhuybed.modules.order.domain.OrderStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Turns an order's current statuses and its status history into the simple timeline shown to customers:
 * Đã đặt → Đã xác nhận → Đang đóng gói → Đang giao → Đã giao, ending in Đã hủy or Trả hàng when they apply.
 * Only step codes and times leave this class; history notes and actors are never read here.
 */
public final class OrderTimeline {

    public static final String PLACED = "PLACED";
    public static final String CONFIRMED = "CONFIRMED";
    public static final String PACKING = "PACKING";
    public static final String SHIPPING = "SHIPPING";
    public static final String DELIVERED = "DELIVERED";
    public static final String CANCELLED = "CANCELLED";
    public static final String RETURNED = "RETURNED";

    public static final String DONE = "DONE";
    public static final String CURRENT = "CURRENT";
    public static final String UPCOMING = "UPCOMING";

    private static final List<String> MAIN = List.of(PLACED, CONFIRMED, PACKING, SHIPPING, DELIVERED);

    private static final Map<String, String> LABELS = Map.of(
        PLACED, "Đã đặt",
        CONFIRMED, "Đã xác nhận",
        PACKING, "Đang đóng gói",
        SHIPPING, "Đang giao",
        DELIVERED, "Đã giao",
        CANCELLED, "Đã hủy",
        RETURNED, "Trả hàng"
    );

    /** One row of order_status_history, reduced to what the timeline needs. */
    public record StatusEvent(String field, String toStatus, Instant at) {}

    private OrderTimeline() {}

    static String stepOf(String field, String toStatus) {
        if (toStatus == null) return null;
        if ("ORDER".equals(field)) {
            return switch (toStatus) {
                case "PENDING_CONFIRMATION" -> PLACED;
                case "CONFIRMED" -> CONFIRMED;
                case "PROCESSING" -> PACKING;
                case "COMPLETED" -> DELIVERED;
                case "CANCELLED" -> CANCELLED;
                default -> null;
            };
        }
        if ("FULFILLMENT".equals(field)) {
            return switch (toStatus) {
                case "PICKING", "PACKED" -> PACKING;
                case "HANDED_OVER", "IN_TRANSIT" -> SHIPPING;
                case "DELIVERED" -> DELIVERED;
                case "RETURNING", "RETURNED" -> RETURNED;
                default -> null; // return-slip statuses (REQUESTED, RECEIVED...) come from return_requests instead
            };
        }
        return null;
    }

    /** How far along the main path the order's current statuses say it is (0 = Đã đặt ... 4 = Đã giao). */
    static int statusIndex(OrderStatus os, FulfillmentStatus fs) {
        int idx = 0;
        if (os == OrderStatus.CONFIRMED) idx = 1;
        if (os == OrderStatus.PROCESSING) idx = 2;
        if (os == OrderStatus.COMPLETED) idx = 4;
        if (fs != null) {
            switch (fs) {
                case PICKING, PACKED -> idx = Math.max(idx, 2);
                case HANDED_OVER, IN_TRANSIT, RETURNING, RETURNED -> idx = Math.max(idx, 3);
                case DELIVERED -> idx = 4;
                default -> { }
            }
        }
        return idx;
    }

    public static List<OrderTimelineStepDto> build(OrderStatus orderStatus, FulfillmentStatus fulfillmentStatus,
                                                   Instant createdAt, List<StatusEvent> events, Instant returnRequestedAt) {
        Map<String, Instant> first = new HashMap<>();
        if (events != null) {
            for (StatusEvent e : events) {
                String step = stepOf(e.field(), e.toStatus());
                if (step != null && e.at() != null) first.putIfAbsent(step, e.at());
            }
        }
        boolean cancelled = orderStatus == OrderStatus.CANCELLED;
        boolean returned = returnRequestedAt != null
            || fulfillmentStatus == FulfillmentStatus.RETURNING || fulfillmentStatus == FulfillmentStatus.RETURNED;
        boolean terminal = cancelled || returned;

        int reached = statusIndex(orderStatus, fulfillmentStatus);
        if (cancelled) {
            // A cancelled order no longer says how far it got, so use the furthest step the history recorded.
            for (int i = MAIN.size() - 1; i > reached; i--) {
                if (first.containsKey(MAIN.get(i))) { reached = i; break; }
            }
        }

        List<OrderTimelineStepDto> out = new ArrayList<>();
        for (int i = 0; i < MAIN.size(); i++) {
            if (terminal && i > reached) break;
            String code = MAIN.get(i);
            String state = (terminal || i < reached) ? DONE : (i == reached ? CURRENT : UPCOMING);
            Instant at = null;
            if (i == 0) at = first.getOrDefault(PLACED, createdAt);
            else if (i <= reached) at = first.get(code);
            out.add(new OrderTimelineStepDto(code, LABELS.get(code), state, at));
        }
        if (returned) {
            out.add(new OrderTimelineStepDto(RETURNED, LABELS.get(RETURNED), DONE, earliest(returnRequestedAt, first.get(RETURNED))));
        }
        if (cancelled) {
            out.add(new OrderTimelineStepDto(CANCELLED, LABELS.get(CANCELLED), DONE, first.get(CANCELLED)));
        }
        if (terminal) {
            OrderTimelineStepDto last = out.remove(out.size() - 1);
            out.add(new OrderTimelineStepDto(last.code(), last.label(), CURRENT, last.at()));
        }
        return List.copyOf(out);
    }

    private static Instant earliest(Instant a, Instant b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.isBefore(b) ? a : b;
    }
}
