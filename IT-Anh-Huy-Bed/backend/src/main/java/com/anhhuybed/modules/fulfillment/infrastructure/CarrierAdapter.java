package com.anhhuybed.modules.fulfillment.infrastructure;

public interface CarrierAdapter {
    String providerCode();
    boolean verifySignature(String rawPayload, String signatureHeader);
    String generateTrackingNumber(String orderCode);
}
