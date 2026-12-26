package com.anhhuybed.modules.order.infrastructure;

import com.anhhuybed.modules.order.domain.OrderLine;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderLineRepository extends JpaRepository<OrderLine, Long> {
    List<OrderLine> findByOrderIdOrderByIdAsc(Long orderId);
}
