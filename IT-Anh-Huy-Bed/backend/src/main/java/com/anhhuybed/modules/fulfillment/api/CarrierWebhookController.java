package com.anhhuybed.modules.fulfillment.api;

import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.fulfillment.application.CarrierWebhookService;
import com.anhhuybed.modules.fulfillment.application.CarrierWebhookService.WebhookProcessResult;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/webhooks/carriers")
public class CarrierWebhookController {

    private final CarrierWebhookService webhookService;

    public CarrierWebhookController(CarrierWebhookService webhookService) {
        this.webhookService = webhookService;
    }

    @PostMapping("/{provider}")
    public ApiResponse<WebhookProcessResult> receiveWebhook(
        @PathVariable String provider,
        @RequestHeader(value = "X-Carrier-Signature", required = false) String signature,
        @RequestBody String rawPayload
    ) {
        return ApiResponse.ok(webhookService.handleWebhook(provider, rawPayload, signature));
    }
}
