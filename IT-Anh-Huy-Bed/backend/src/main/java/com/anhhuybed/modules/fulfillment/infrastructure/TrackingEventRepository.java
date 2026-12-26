package com.anhhuybed.modules.fulfillment.infrastructure;

import com.anhhuybed.modules.fulfillment.domain.TrackingEvent;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrackingEventRepository extends JpaRepository<TrackingEvent, Long> {
    List<TrackingEvent> findByShipmentIdOrderByOccurredAtDesc(Long shipmentId);
}
