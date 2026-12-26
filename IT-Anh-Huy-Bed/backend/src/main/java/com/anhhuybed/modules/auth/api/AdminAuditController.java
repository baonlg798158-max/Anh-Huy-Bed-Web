package com.anhhuybed.modules.auth.api;

import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.auth.domain.AuditLog;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/audit-logs")
public class AdminAuditController {

    private final AuditLogService auditLogService;

    public AdminAuditController(AuditLogService auditLogService) {
        this.auditLogService = auditLogService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('AUDIT_READ')")
    public ApiResponse<PageResponse<AuditLog>> listAuditLogs(
        @RequestParam(required = false) String entityType,
        @RequestParam(required = false) String action,
        @RequestParam(required = false) Long actorId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        int clampedSize = Math.min(Math.max(size, 1), 100);
        return ApiResponse.ok(auditLogService.search(entityType, action, actorId, PageRequest.of(page, clampedSize)));
    }
}
