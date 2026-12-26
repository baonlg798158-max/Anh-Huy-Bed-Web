package com.anhhuybed.modules.config;

import com.anhhuybed.common.web.ApiResponse;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PublicStoreController {

    private final ConfigService config;

    public PublicStoreController(ConfigService config) {
        this.config = config;
    }

    @GetMapping("/api/v1/store-info")
    public ApiResponse<Map<String, String>> storeInfo() {
        return ApiResponse.ok(config.publicSettings());
    }
}
