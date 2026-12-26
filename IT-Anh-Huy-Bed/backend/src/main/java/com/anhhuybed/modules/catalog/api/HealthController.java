package com.anhhuybed.modules.catalog.api;

import com.anhhuybed.common.web.ApiResponse;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HealthController {

    @GetMapping("/health")
    public ApiResponse<Map<String, String>> health() {
        return ApiResponse.ok(Map.of(
            "service", "anh-huy-bed-backend",
            "status", "UP",
            "architecture", "independent-modular-monolith"
        ));
    }
}
