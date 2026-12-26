package com.anhhuybed.modules.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import org.junit.jupiter.api.Test;

class PrintTemplatesTest {

    @Test
    void keepsKnownFieldsAndDropsUnknown() {
        String out = ConfigService.normalizePrintTemplates(
            "{\"invoice\":{\"layout\":2,\"size\":\"K80\",\"showVat\":true,\"evil\":\"x\",\"title\":\" HÓA ĐƠN \"},\"other\":{}}");
        assertThat(out).contains("\"layout\":2").contains("\"size\":\"K80\"").contains("\"showVat\":true").contains("\"title\":\"HÓA ĐƠN\"");
        assertThat(out).doesNotContain("evil").doesNotContain("other");
    }

    @Test
    void rejectsBadLayoutSizeAndLogo() {
        assertThatThrownBy(() -> ConfigService.normalizePrintTemplates("{\"invoice\":{\"layout\":4}}")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> ConfigService.normalizePrintTemplates("{\"shipping\":{\"size\":\"A3\"}}")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> ConfigService.normalizePrintTemplates("{\"shipping\":{\"logoUrl\":\"javascript:alert(1)\"}}")).isInstanceOf(BusinessRuleException.class);
    }
}
