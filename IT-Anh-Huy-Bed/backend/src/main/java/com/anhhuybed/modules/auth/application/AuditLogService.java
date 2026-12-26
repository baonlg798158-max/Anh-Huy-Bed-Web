package com.anhhuybed.modules.auth.application;

import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.domain.AuditLog;
import com.anhhuybed.modules.auth.infrastructure.AuditLogRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLogService {

    private final AuditLogRepository repository;

    public AuditLogService(AuditLogRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public void record(
        String actorType,
        Long actorId,
        Long branchId,
        String action,
        String entityType,
        String entityId,
        Object beforeJson,
        Object afterJson,
        String ipAddress
    ) {
        AuditLog log = new AuditLog();
        log.setActorType(actorType);
        log.setActorId(actorId);
        log.setBranchId(branchId);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setBeforeJson(beforeJson);
        log.setAfterJson(afterJson);
        log.setIpAddress(ipAddress);
        repository.save(log);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLog> search(String entityType, String action, Long actorId, Pageable pageable) {
        return PageResponse.from(repository.search(entityType, action, actorId, pageable));
    }
}
