package com.anhhuybed.common.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SafeTextModuleTest {

    record Form(String fullName, String note, String password, List<String> tags) {}

    private final ObjectMapper mapper = new ObjectMapper().registerModule(new SafeTextModule());

    private Form read(String json) throws Exception {
        return mapper.readValue(json, Form.class);
    }

    @Test
    void rejectsHtmlAndScriptUrls() {
        for (String bad : List.of("<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "<svg/onload=alert(1)>",
            "a</b>", "<!-- x -->", "javascript:alert(1)", "JaVaScRiPt :alert(1)", "data:text/html,<b>")) {
            assertThatThrownBy(() -> read("{\"fullName\":" + mapper.writeValueAsString(bad) + "}"))
                .as(bad).isInstanceOf(SafeTextModule.UnsafeTextException.class);
        }
        assertThatThrownBy(() -> read("{\"tags\":[\"ok\",\"<b>x</b>\"]}")).isInstanceOf(SafeTextModule.UnsafeTextException.class);
        assertThatThrownBy(() -> mapper.readValue("{\"k\":\"<script>\"}", Map.class)).isInstanceOf(SafeTextModule.UnsafeTextException.class);
    }

    @Test
    void keepsNormalText() throws Exception {
        Form f = read("{\"fullName\":\"Nguyễn Văn A\",\"note\":\"Giao sau 5h, nệm <= 1m6, yêu <3, a < b\\nCảm ơn\",\"tags\":[\"VIP\"]}");
        assertThat(f.fullName()).isEqualTo("Nguyễn Văn A");
        assertThat(f.note()).contains("<= 1m6").contains("<3").contains("\n");
    }

    @Test
    void passwordsMayContainAngleBrackets() throws Exception {
        assertThat(read("{\"password\":\"<Abc123!>\"}").password()).isEqualTo("<Abc123!>");
    }

    @Test
    void stripsInvisibleControlCharsAndLimitsLength() throws Exception {
        assertThat(read("{\"fullName\":\"A\\u0000B\\u200BC\"}").fullName()).isEqualTo("ABC");
        assertThatThrownBy(() -> read("{\"fullName\":\"" + "a".repeat(2001) + "\"}"))
            .isInstanceOf(SafeTextModule.UnsafeTextException.class).hasMessageContaining("quá dài");
        assertThat(read("{\"note\":\"" + "a".repeat(5000) + "\"}").note()).hasSize(5000);
    }
}
