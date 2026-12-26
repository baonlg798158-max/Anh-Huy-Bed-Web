package com.anhhuybed.modules.fulfillment.infrastructure;

import com.anhhuybed.modules.fulfillment.domain.Fulfillment;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FulfillmentRepository extends JpaRepository<Fulfillment, Long> {
    List<Fulfillment> findByOrderIdOrderByCreatedAtDesc(Long orderId);
    boolean existsByFulfillmentCode(String fulfillmentCode);
}
