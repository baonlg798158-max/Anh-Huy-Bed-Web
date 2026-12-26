package com.anhhuybed.modules.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import org.junit.jupiter.api.Test;

class BannerSettingTest {

    @Test
    void keepsOnlyKnownFieldsAndTrims() {
        String out = ConfigService.normalizeBanners(
            "[{\"imageUrl\":\" https://media.x/a.jpg \",\"title\":\"Nệm\",\"link\":\"/san-pham\",\"onclick\":\"evil()\"}]");
        assertEquals("[{\"imageUrl\":\"https://media.x/a.jpg\",\"title\":\"Nệm\",\"subtitle\":\"\",\"link\":\"/san-pham\"}]", out);
    }

    @Test
    void blankBecomesEmptyList() {
        assertEquals("[]", ConfigService.normalizeBanners(" "));
    }

    @Test
    void rejectsBadInput() {
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeBanners("[{\"imageUrl\":\"javascript:alert(1)\"}]"));
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeBanners("[{\"imageUrl\":\"https://a/b.jpg\",\"link\":\"javascript:x\"}]"));
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeBanners("[{\"imageUrl\":\"https://a/b.jpg\",\"link\":\"//evil.com\"}]"));
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeBanners("{}"));
        assertThrows(BusinessRuleException.class, () -> ConfigService.normalizeBanners("[1,2,3,4,5,6,7]"));
    }
}
