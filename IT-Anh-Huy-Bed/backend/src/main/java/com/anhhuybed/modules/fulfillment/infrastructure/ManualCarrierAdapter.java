package com.anhhuybed.modules.fulfillment.infrastructure;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class ManualCarrierAdapter implements CarrierAdapter {

    private static final String HMAC_SHA256 = "HmacSHA256";

    private final String webhookSecret;

    public ManualCarrierAdapter(
        @Value("${app.carrier.manual.webhook-secret:}") String webhookSecret
    ) {
        this.webhookSecret = webhookSecret;
    }

    @Override
    public String providerCode() {
        return "MANUAL";
    }

    @Override
    public boolean verifySignature(String rawPayload, String signatureHeader) {
        if (webhookSecret == null || webhookSecret.isBlank() || rawPayload == null || signatureHeader == null || signatureHeader.isBlank()) {
            return false;
        }
        String normalized = signatureHeader.trim();
        if (normalized.toLowerCase(Locale.ROOT).startsWith("sha256=")) {
            normalized = normalized.substring(7);
        }
        String expected = computeHmacSha256Hex(rawPayload, webhookSecret);
        return MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8),
            normalized.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
        );
    }

    @Override
    public String generateTrackingNumber(String orderCode) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
        return "MAN-" + orderCode + "-" + suffix;
    }

    public static String computeHmacSha256Hex(String payload, String secret) {
        try {
            Mac mac = Mac.getInstance(HMAC_SHA256);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_SHA256));
            byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 unavailable", e);
        }
    }
}
