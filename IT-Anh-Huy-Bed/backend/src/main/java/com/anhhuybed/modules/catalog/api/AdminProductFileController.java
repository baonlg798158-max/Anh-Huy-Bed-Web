package com.anhhuybed.modules.catalog.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.catalog.application.ProductFileService;
import com.anhhuybed.modules.catalog.application.ProductFileService.FileDto;
import com.anhhuybed.modules.catalog.application.ProductFileService.ImportResult;
import com.anhhuybed.modules.catalog.application.ProductFileService.LabelItem;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** Product Excel export/import (base64 file in JSON so the admin client keeps one fetch helper) and barcode label data. */
@RestController
@RequestMapping("/api/v1/admin/products")
public class AdminProductFileController {

    private final ProductFileService files;

    public AdminProductFileController(ProductFileService files) {
        this.files = files;
    }

    @GetMapping("/export")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<FileDto> export(@RequestParam(defaultValue = "false") boolean includeArchived) {
        return ApiResponse.ok(files.export(includeArchived));
    }

    @GetMapping("/import-template")
    @PreAuthorize("hasAuthority('CATALOG_READ')")
    public ApiResponse<FileDto> template() {
        return ApiResponse.ok(files.template());
    }

    @PostMapping("/import")
    @PreAuthorize("hasAuthority('CATALOG_WRITE')")
    public ApiResponse<ImportResult> importFile(@AuthenticationPrincipal AuthPrincipal p, @RequestParam("file") MultipartFile file,
        @RequestParam(defaultValue = "false") boolean apply, HttpServletRequest req) throws IOException {
        return ApiResponse.ok(files.importFile(p, file.getBytes(), file.getOriginalFilename(), apply, req.getRemoteAddr()));
    }

    @GetMapping("/labels")
    @PreAuthorize("hasAnyAuthority('CATALOG_READ', 'INVENTORY_READ')")
    public ApiResponse<List<LabelItem>> labels(@RequestParam String ids) {
        List<Long> list = Arrays.stream(ids.split(",")).map(String::trim).filter(s -> s.matches("\\d{1,18}")).map(Long::valueOf).distinct().toList();
        return ApiResponse.ok(files.labels(list));
    }
}
