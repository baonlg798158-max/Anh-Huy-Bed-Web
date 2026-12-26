package com.anhhuybed.modules.returns.infrastructure;

import com.anhhuybed.modules.returns.domain.ReturnRequest;
import com.anhhuybed.modules.returns.domain.ReturnStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReturnRequestRepository extends JpaRepository<ReturnRequest, Long> {
    Page<ReturnRequest> findByStatus(ReturnStatus status, Pageable pageable);
    Page<ReturnRequest> findByOrderId(Long orderId, Pageable pageable);
}
