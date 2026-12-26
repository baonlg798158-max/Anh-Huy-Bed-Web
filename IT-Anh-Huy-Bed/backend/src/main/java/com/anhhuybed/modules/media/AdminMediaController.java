package com.anhhuybed.modules.media;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/admin/media")
public class AdminMediaController {

    private final MediaStorageService storage;
    private final AuditLogService auditLogService;

    public AdminMediaController(MediaStorageService storage, AuditLogService auditLogService) {
        this.storage = storage;
        this.auditLogService = auditLogService;
    }

    public record UploadedMedia(String url, String originalName, long sizeBytes) {}

    @PostMapping
    @PreAuthorize("hasAnyAuthority('CATALOG_WRITE', 'SETTINGS_WRITE')")
    public ApiResponse<List<UploadedMedia>> upload(
        @AuthenticationPrincipal AuthPrincipal principal,
        @RequestParam("files") List<MultipartFile> files,
        @RequestParam(defaultValue = "products") String folder,
        HttpServletRequest httpReq
    ) {
        if (files.size() > 20) {
            throw new com.anhhuybed.common.web.ApiExceptions.BusinessRuleException("Tối đa 20 ảnh mỗi lần tải");
        }
        List<UploadedMedia> out = new ArrayList<>();
        for (MultipartFile f : files) {
            String url = storage.store(f, folder);
            out.add(new UploadedMedia(url, f.getOriginalFilename(), f.getSize()));
        }
        auditLogService.record("STAFF", principal.id(), null, "MEDIA_UPLOAD", "MEDIA", null, null,
            Map.of("count", out.size(), "storage", storage.storageName()), httpReq.getRemoteAddr());
        return ApiResponse.ok(out);
    }
}
