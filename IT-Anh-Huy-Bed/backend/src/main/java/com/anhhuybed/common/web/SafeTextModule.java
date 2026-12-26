package com.anhhuybed.common.web;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.BeanProperty;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.deser.ContextualDeserializer;
import com.fasterxml.jackson.databind.deser.std.StdDeserializer;
import com.fasterxml.jackson.databind.deser.std.StringDeserializer;
import com.fasterxml.jackson.databind.module.SimpleModule;
import java.io.IOException;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Chặn XSS ngay khi nhận dữ liệu: mọi chuỗi trong JSON gửi lên API đều đi qua đây.
 * <ul>
 *   <li>Từ chối chuỗi có thẻ HTML ({@code <script>}, {@code <img ...>}, {@code </x>}, {@code <!--}...) hoặc {@code javascript:}.
 *       Ký tự "<" bình thường như "a < b", "<3", "<= 2m" vẫn được nhập.</li>
 *   <li>Bỏ ký tự điều khiển vô hình (trừ xuống dòng, tab).</li>
 *   <li>Giới hạn độ dài: ô thường 2.000 ký tự; mô tả, ghi chú, nội dung 20.000; giá trị cài đặt (JSON) 200.000.</li>
 * </ul>
 * Mật khẩu, mã bí mật, token không bị kiểm tra HTML (người dùng được đặt mật khẩu có "<"); chúng không bao giờ được hiển thị.
 * Giao diện (React) vẫn luôn hiển thị dữ liệu dạng chữ, đây là lớp bảo vệ thứ hai.
 */
@Component
public class SafeTextModule extends SimpleModule {

    static final int DEFAULT_MAX = 2_000;
    static final int LONG_MAX = 20_000;
    static final int SETTINGS_MAX = 200_000;
    static final int SECRET_MAX = 1_000;

    private static final Pattern HTML_TAG = Pattern.compile("<[a-zA-Z!/?]");
    private static final Pattern SCRIPT_URL = Pattern.compile("(?i)(java|vb)script\\s*:|data\\s*:\\s*text/html");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cc}&&[^\\n\\r\\t]]|[\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]");

    public SafeTextModule() {
        super("SafeTextModule");
        addDeserializer(String.class, new SafeStringDeserializer(null));
    }

    /** Lỗi trả về 400 cho người dùng (xem GlobalExceptionHandler). */
    public static class UnsafeTextException extends JsonMappingException {
        public UnsafeTextException(JsonParser p, String msg) {
            super(p, msg);
        }
    }

    static boolean isSecret(String n) {
        return n.contains("password") || n.contains("secret") || n.contains("token") || n.contains("signature")
            || n.contains("apikey") || n.equals("otp") || n.contains("captcha");
    }

    static boolean isLong(String n) {
        return n.contains("description") || n.contains("note") || n.contains("content") || n.contains("body")
            || n.contains("message") || n.contains("json") || n.contains("template") || n.equals("value")
            || n.contains("text") || n.contains("summary") || n.contains("policy") || n.contains("reason")
            || n.contains("base64");
    }

    /** Kiểm tra và làm sạch một chuỗi; trả về chuỗi đã bỏ ký tự điều khiển hoặc ném lỗi với câu tiếng Việt. */
    static String check(String raw, String field, JsonParser p) throws UnsafeTextException {
        if (raw == null) return null;
        String n = field == null ? "" : field.toLowerCase(Locale.ROOT);
        boolean secret = !n.isEmpty() && isSecret(n);
        int max = secret ? SECRET_MAX : n.isEmpty() ? SETTINGS_MAX : n.contains("base64") ? 20_000_000 : isLong(n) ? LONG_MAX : DEFAULT_MAX;
        String label = field == null ? "Nội dung" : "Ô \"" + field + "\"";
        if (raw.length() > max) {
            throw new UnsafeTextException(p, label + " quá dài (tối đa " + max + " ký tự)");
        }
        if (secret || n.contains("base64")) return raw;
        String s = CONTROL.matcher(raw).replaceAll("");
        if (HTML_TAG.matcher(s).find() || SCRIPT_URL.matcher(s).find()) {
            throw new UnsafeTextException(p, label + " không được chứa mã HTML hoặc script (ví dụ thẻ <...> hay javascript:)");
        }
        return s;
    }

    static final class SafeStringDeserializer extends StdDeserializer<String> implements ContextualDeserializer {
        private final String field;

        SafeStringDeserializer(String field) {
            super(String.class);
            this.field = field;
        }

        @Override
        public JsonDeserializer<?> createContextual(DeserializationContext ctxt, BeanProperty property) {
            String name = property == null ? null : property.getName();
            return new SafeStringDeserializer(name);
        }

        @Override
        public String deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
            String raw = p.hasToken(JsonToken.VALUE_STRING) ? p.getText() : StringDeserializer.instance.deserialize(p, ctxt);
            return check(raw, field, p);
        }
    }
}
