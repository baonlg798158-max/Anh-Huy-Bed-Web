package com.anhhuybed.modules.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import org.junit.jupiter.api.Test;

class LooksSettingTest {

    @Test
    void dropsUnknownProductsAndClampsPins() {
        String out = ConfigService.normalizeLooks(
            "[{\"imageUrl\":\"https://m/x.jpg\",\"title\":\"Phòng xanh\",\"items\":["
                + "{\"productSlug\":\"nem-a\",\"x\":42.55,\"y\":120},"
                + "{\"productSlug\":\"an-di\",\"x\":1,\"y\":1},"
                + "{\"productSlug\":\"<bad>\",\"x\":1,\"y\":1}],\"junk\":1}]",
            slug -> slug.equals("nem-a"));
        assertEquals("[{\"imageUrl\":\"https://m/x.jpg\",\"title\":\"Phòng xanh\",\"subtitle\":\"\",\"items\":"
            + "[{\"productSlug\":\"nem-a\",\"x\":42.6,\"y\":100.0}]}]", out);
    }

    @Test
    void rejectsTooManyOrBadImage() {
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeLooks("[{\"imageUrl\":\"ftp://x\"}]", s -> true));
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeLooks("[1,2,3,4,5,6,7,8,9]", s -> true));
        String nine = "[{\"imageUrl\":\"https://a/b.jpg\",\"items\":[" + "{\"productSlug\":\"a\"},".repeat(8) + "{\"productSlug\":\"a\"}]}]";
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeLooks(nine, s -> true));
    }
}
