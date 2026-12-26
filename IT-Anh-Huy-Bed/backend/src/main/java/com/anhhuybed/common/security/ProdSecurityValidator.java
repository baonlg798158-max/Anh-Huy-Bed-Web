package com.anhhuybed.common.security;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("prod")
public class ProdSecurityValidator {

    @Value("${app.security.jwt-secret}")
    private String jwtSecret;

    @Value("${app.carrier.manual.webhook-secret:}")
    private String manualCarrierSecret;

    @PostConstruct
    public void validateProdSecrets() {
        if (jwtSecret == null || jwtSecret.length() < 32 || jwtSecret.contains("dev-only") || jwtSecret.contains("DOI_CHUOI")) {
            throw new IllegalStateException("Production profile requires a strong JWT_SECRET (>= 32 chars).");
        }
        if (manualCarrierSecret != null && !manualCarrierSecret.isBlank()
            && (manualCarrierSecret.length() < 24 || manualCarrierSecret.contains("dev-") || manualCarrierSecret.contains("DOI_CHUOI"))) {
            throw new IllegalStateException("Production APP_CARRIER_MANUAL_WEBHOOK_SECRET must be >= 24 random chars (or left blank to disable manual webhook).");
        }
    }
}
