package com.anhhuybed.common.security;

public final class PiiMaskingUtil {
    private PiiMaskingUtil() {}

    public static String maskPhone(String phone) {
        if (phone == null || phone.length() < 6) {
            return "***";
        }
        return phone.substring(0, 3) + "****" + phone.substring(phone.length() - 3);
    }

    public static String maskEmail(String email) {
        if (email == null || !email.contains("@")) {
            return "***";
        }
        int at = email.indexOf('@');
        if (at <= 2) {
            return "***" + email.substring(at);
        }
        return email.substring(0, 2) + "***" + email.substring(at);
    }

    public static String maskAddress(String address) {
        if (address == null || address.length() <= 12) {
            return "***";
        }
        return "***" + address.substring(address.length() - 12);
    }
}
