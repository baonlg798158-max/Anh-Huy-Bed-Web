package com.anhhuybed.modules.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import org.junit.jupiter.api.Test;

class ChatServiceTest {

    @Test
    void normalizesVietnamesePhones() {
        assertThat(ChatService.normalizePhone("0912 345 678")).isEqualTo("0912345678");
        assertThat(ChatService.normalizePhone("+84 912-345-678")).isEqualTo("0912345678");
        assertThat(ChatService.normalizePhone("84912345678")).isEqualTo("0912345678");
        assertThat(ChatService.normalizePhone("12345")).isNull();
        assertThat(ChatService.normalizePhone(null)).isNull();
    }

    @Test
    void masksPhoneForCustomerView() {
        assertThat(ChatService.maskPhone("0912345678")).isEqualTo("091****678");
    }

    @Test
    void rejectsEmptyOrHugeMessages() {
        assertThatThrownBy(() -> ChatService.cleanBody("   ")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> ChatService.cleanBody("x".repeat(2001))).isInstanceOf(BusinessRuleException.class);
        assertThat(ChatService.cleanBody("  chào shop \r\n")).isEqualTo("chào shop");
    }
}
