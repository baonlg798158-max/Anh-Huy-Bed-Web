package com.anhhuybed.modules.order.application;

import com.anhhuybed.modules.order.application.OrderDtos.OrderTimelineStepDto;
import com.anhhuybed.modules.order.application.OrderTimeline.StatusEvent;
import com.anhhuybed.modules.order.domain.Order;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads the status history of one order and builds the customer-facing timeline (no notes, no staff). */
@Service
public class OrderTimelineService {

    private final JdbcClient jdbc;

    public OrderTimelineService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<OrderTimelineStepDto> forOrder(Order order) {
        if (order == null || order.getId() == null) return List.of();
        List<StatusEvent> events = jdbc.sql("""
                SELECT field, to_status, created_at FROM order_status_history
                WHERE order_id = ? AND field IN ('ORDER', 'FULFILLMENT') ORDER BY created_at, id""")
            .param(order.getId())
            .query((rs, i) -> new StatusEvent(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant()))
            .list();
        Timestamp returnAt = jdbc.sql("""
                SELECT created_at FROM return_requests
                WHERE order_id = ? AND status <> 'REJECTED' ORDER BY created_at LIMIT 1""")
            .param(order.getId())
            .query(Timestamp.class)
            .optional()
            .orElse(null);
        return OrderTimeline.build(order.getOrderStatus(), order.getFulfillmentStatus(), order.getCreatedAt(),
            events, returnAt == null ? null : returnAt.toInstant());
    }
}
