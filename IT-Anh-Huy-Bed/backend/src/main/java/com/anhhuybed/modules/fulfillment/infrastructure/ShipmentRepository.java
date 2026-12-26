package com.anhhuybed.modules.fulfillment.infrastructure;

import com.anhhuybed.modules.fulfillment.domain.Shipment;
import com.anhhuybed.modules.fulfillment.domain.ShipmentStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShipmentRepository extends JpaRepository<Shipment, Long> {
    List<Shipment> findByOrderIdOrderByCreatedAtDesc(Long orderId);
    Optional<Shipment> findByTrackingNumber(String trackingNumber);
    Optional<Shipment> findByCarrierCodeIgnoreCaseAndTrackingNumber(String carrierCode, String trackingNumber);
    Page<Shipment> findByStatus(ShipmentStatus status, Pageable pageable);
}
