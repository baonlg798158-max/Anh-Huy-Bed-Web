package com.anhhuybed.modules.config;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Owner-managed settings: key/value settings, attribute values, carriers and shipping rates. */
@Service
public class ConfigService {

    public static final Set<String> ATTRIBUTE_TYPES = Set.of("SIZE", "COLOR", "THICKNESS", "MATERIAL");
    /** Keys the admin UI may edit. Anything else is rejected so the table cannot become a junk drawer. */
    public static final Set<String> EDITABLE_KEYS = Set.of(
        "store.name", "store.phone", "store.address", "store.tax_code",
        "notify.order_email", "inventory.low_stock_threshold", "warranty.policy_text", "home.banners", "home.looks", "home.bedstory", "home.reviews",
        "payment.bank_bin", "payment.bank_account", "payment.bank_account_name", "cash.opening_cash", "cash.opening_bank",
        "print.templates", "payment.momo_phone", "payment.momo_name", "payment.momo_qr_url");
    public static final Set<String> PUBLIC_KEYS = Set.of("store.name", "store.phone", "store.address", "warranty.policy_text", "home.banners", "home.looks", "home.bedstory", "home.reviews");

    private final JdbcClient jdbc;
    private final AuditLogService audit;

    public ConfigService(JdbcClient jdbc, AuditLogService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    // ---------- settings ----------
    public Map<String, String> settings() {
        Map<String, String> out = new LinkedHashMap<>();
        jdbc.sql("SELECT setting_key, value_text FROM app_settings ORDER BY setting_key")
            .query((rs, i) -> Map.entry(rs.getString(1), rs.getString(2)))
            .list().forEach(e -> { if (!e.getKey().endsWith("_secret")) out.put(e.getKey(), e.getValue()); });
        return out;
    }

    public Map<String, String> publicSettings() {
        Map<String, String> all = settings();
        all.keySet().retainAll(PUBLIC_KEYS);
        return all;
    }

    public String setting(String key, String fallback) {
        return jdbc.sql("SELECT value_text FROM app_settings WHERE setting_key = ?").param(key)
            .query(String.class).optional().orElse(fallback);
    }

    public int lowStockThreshold() {
        try {
            return Math.max(0, Integer.parseInt(setting("inventory.low_stock_threshold", "2").trim()));
        } catch (NumberFormatException e) {
            return 2;
        }
    }

    @Transactional
    public Map<String, String> updateSettings(AuthPrincipal p, Map<String, String> changes, String ip) {
        for (var e : changes.entrySet()) {
            if (!EDITABLE_KEYS.contains(e.getKey())) throw new BusinessRuleException("Không được sửa cấu hình: " + e.getKey());
            String v = e.getValue() == null ? "" : e.getValue().trim();
            if (e.getKey().equals("inventory.low_stock_threshold") && !v.matches("\\d{1,5}")) {
                throw new BusinessRuleException("Ngưỡng tồn thấp phải là số nguyên không âm");
            }
            if (e.getKey().equals("home.banners")) v = normalizeBanners(v);
            if (e.getKey().equals("payment.bank_bin") && !v.isEmpty() && !v.matches("\\d{6}")) {
                throw new BusinessRuleException("Mã ngân hàng (BIN) gồm 6 chữ số, ví dụ Vietcombank 970436");
            }
            if (e.getKey().equals("payment.bank_account") && !v.isEmpty() && !v.matches("[0-9A-Za-z]{4,30}")) {
                throw new BusinessRuleException("Số tài khoản chỉ gồm chữ và số");
            }
            if (e.getKey().equals("payment.momo_phone")) {
                v = v.replaceAll("[\\s.-]", "");
                if (!v.isEmpty() && !v.matches("0\\d{9,10}")) throw new BusinessRuleException("Số MoMo là số điện thoại 10–11 số, bắt đầu bằng 0");
            }
            if (e.getKey().equals("payment.momo_name") && v.length() > 80) throw new BusinessRuleException("Tên người nhận MoMo tối đa 80 ký tự");
            if (e.getKey().equals("payment.momo_qr_url") && !v.isEmpty() && (v.length() > 500 || !v.matches("(?i)https?://\\S+"))) {
                throw new BusinessRuleException("Ảnh QR MoMo phải là đường dẫn http(s)");
            }
            if (e.getKey().startsWith("cash.opening_")) {
                v = v.replaceAll("[.,\\s]", "");
                if (v.isEmpty()) v = "0";
                if (!v.matches("\\d{1,13}")) throw new BusinessRuleException("Tồn quỹ đầu kỳ phải là số tiền không âm");
            }
            if (e.getKey().equals("home.looks")) v = normalizeLooks(v, this::isPublicProduct);
            if (e.getKey().equals("home.bedstory")) v = normalizeBedStory(v);
            if (e.getKey().equals("home.reviews")) v = normalizeReviews(v);
            if (e.getKey().equals("print.templates")) v = normalizePrintTemplates(v);
            jdbc.sql("""
                INSERT INTO app_settings (setting_key, value_text, updated_by, updated_at) VALUES (?, ?, ?, now())
                ON CONFLICT (setting_key) DO UPDATE SET value_text = EXCLUDED.value_text, updated_by = EXCLUDED.updated_by, updated_at = now()
                """).params(e.getKey(), v, p.id()).update();
        }
        audit.record("STAFF", p.id(), null, "SETTINGS_UPDATE", "SETTINGS", null, null, changes, ip);
        return settings();
    }

    private static final ObjectMapper JSON = new ObjectMapper();

    /**
     * Homepage banners: JSON array (max 6) of {imageUrl, title, subtitle, link}. Re-serialised with only those
     * fields so the public /store-info never echoes arbitrary admin input. Links must be site-relative or https.
     */
    static String normalizeBanners(String raw) {
        if (raw == null || raw.isBlank()) return "[]";
        JsonNode arr;
        try {
            arr = JSON.readTree(raw);
        } catch (Exception ex) {
            throw new BusinessRuleException("Banner phải là JSON hợp lệ");
        }
        if (!arr.isArray()) throw new BusinessRuleException("Banner phải là danh sách");
        if (arr.size() > 6) throw new BusinessRuleException("Tối đa 6 banner");
        ArrayNode out = JSON.createArrayNode();
        for (JsonNode b : arr) {
            String img = b.path("imageUrl").asText("").trim();
            if (!img.matches("https?://\\S+")) throw new BusinessRuleException("Mỗi banner cần ảnh (imageUrl http/https)");
            String link = b.path("link").asText("").trim();
            if (!link.isEmpty() && !(link.startsWith("/") && !link.startsWith("//")) && !link.startsWith("https://")) {
                throw new BusinessRuleException("Link banner phải bắt đầu bằng / hoặc https://");
            }
            ObjectNode o = out.addObject();
            o.put("imageUrl", img);
            o.put("title", cut(b.path("title").asText(""), 120));
            o.put("subtitle", cut(b.path("subtitle").asText(""), 200));
            o.put("link", link);
        }
        return out.toString();
    }

    static final List<String> BEDSTORY_KEYS = List.of("room", "sheet", "blanket", "pillow", "pillowcase", "bolster");

    /** Homepage "bed story" images: JSON object with optional http(s) image URLs for each layer, other keys dropped. */
    static String normalizeBedStory(String raw) {
        if (raw == null || raw.isBlank()) return "{}";
        JsonNode obj;
        try {
            obj = JSON.readTree(raw);
        } catch (Exception ex) {
            throw new BusinessRuleException("Ảnh câu chuyện giường phải là JSON hợp lệ");
        }
        if (!obj.isObject()) throw new BusinessRuleException("Ảnh câu chuyện giường phải là một đối tượng");
        ObjectNode out = JSON.createObjectNode();
        for (String k : BEDSTORY_KEYS) {
            String url = obj.path(k).asText("").trim();
            if (url.isEmpty()) continue;
            if (!url.matches("https?://\\S+") || url.length() > 500) throw new BusinessRuleException("Ảnh “" + k + "” phải là link http/https");
            out.put(k, url);
        }
        return out.toString();
    }

    /** Homepage customer reviews: max 12 of {name, place?, text, avatarUrl?, rating? 1-5}. Blank rows dropped. */
    /**
     * Cấu hình mẫu in: {"invoice": {...}, "shipping": {...}}. Mỗi mẫu: layout 1–3, size A4/A5/K80/K57, các cờ hiển thị,
     * title (≤60), footer (≤300), logoUrl (http(s), ≤500). Khóa lạ bị bỏ.
     */
    static String normalizePrintTemplates(String raw) {
        if (raw == null || raw.isBlank()) return "{}";
        JsonNode root;
        try {
            root = JSON.readTree(raw);
        } catch (Exception ex) {
            throw new BusinessRuleException("Cấu hình mẫu in phải là JSON hợp lệ");
        }
        if (!root.isObject()) throw new BusinessRuleException("Cấu hình mẫu in không hợp lệ");
        com.fasterxml.jackson.databind.node.ObjectNode out = JSON.createObjectNode();
        java.util.List<String> flags = java.util.List.of("showLogo", "showStoreInfo", "showSku", "showBarcode", "showQr", "showVat",
            "showSignatures", "showItems", "showPrices", "showNote", "showCod");
        for (String kind : java.util.List.of("invoice", "shipping")) {
            JsonNode t = root.get(kind);
            if (t == null || !t.isObject()) continue;
            com.fasterxml.jackson.databind.node.ObjectNode o = JSON.createObjectNode();
            int layout = t.path("layout").asInt(1);
            if (layout < 1 || layout > 3) throw new BusinessRuleException("Mẫu in chỉ có Mẫu 1, 2, 3");
            o.put("layout", layout);
            String size = t.path("size").asText("A5");
            if (!java.util.Set.of("A4", "A5", "K80", "K57").contains(size)) throw new BusinessRuleException("Khổ giấy chỉ có A4, A5, K80, K57");
            o.put("size", size);
            for (String f : flags) if (t.has(f)) o.put(f, t.get(f).asBoolean());
            String title = t.path("title").asText("").trim();
            if (title.length() > 60) throw new BusinessRuleException("Tiêu đề mẫu in tối đa 60 ký tự");
            o.put("title", title);
            String footer = t.path("footer").asText("").trim();
            if (footer.length() > 300) throw new BusinessRuleException("Lời chào cuối phiếu tối đa 300 ký tự");
            o.put("footer", footer);
            String logo = t.path("logoUrl").asText("").trim();
            if (!logo.isEmpty() && (!logo.matches("^https?://\\S+$") || logo.length() > 500)) throw new BusinessRuleException("Link logo không hợp lệ");
            o.put("logoUrl", logo);
            out.set(kind, o);
        }
        return out.toString();
    }

    static String normalizeReviews(String raw) {
        if (raw == null || raw.isBlank()) return "[]";
        JsonNode arr;
        try {
            arr = JSON.readTree(raw);
        } catch (Exception ex) {
            throw new BusinessRuleException("Đánh giá khách hàng phải là JSON hợp lệ");
        }
        if (!arr.isArray()) throw new BusinessRuleException("Đánh giá khách hàng phải là một danh sách");
        ArrayNode out = JSON.createArrayNode();
        int i = 0;
        for (JsonNode r : arr) {
            i++;
            String name = r.path("name").asText("").trim();
            String text = r.path("text").asText("").trim();
            String place = r.path("place").asText("").trim();
            String avatar = r.path("avatarUrl").asText("").trim();
            if (name.isEmpty() && text.isEmpty() && place.isEmpty() && avatar.isEmpty()) continue;
            if (name.isEmpty()) throw new BusinessRuleException("Đánh giá " + i + ": thiếu tên khách");
            if (text.isEmpty()) throw new BusinessRuleException("Đánh giá " + i + ": thiếu nội dung");
            if (name.length() > 80) throw new BusinessRuleException("Đánh giá " + i + ": tên tối đa 80 ký tự");
            if (place.length() > 80) throw new BusinessRuleException("Đánh giá " + i + ": nơi ở tối đa 80 ký tự");
            if (text.length() > 400) throw new BusinessRuleException("Đánh giá " + i + ": nội dung tối đa 400 ký tự");
            if (!avatar.isEmpty() && (!avatar.matches("https?://\\S+") || avatar.length() > 500))
                throw new BusinessRuleException("Đánh giá " + i + ": ảnh đại diện phải là link http/https");
            ObjectNode o = out.addObject();
            o.put("name", name);
            if (!place.isEmpty()) o.put("place", place);
            o.put("text", text);
            if (!avatar.isEmpty()) o.put("avatarUrl", avatar);
            JsonNode rating = r.path("rating");
            if (!rating.isMissingNode() && !rating.isNull() && !rating.asText("").isBlank()) {
                int v = rating.asInt(0);
                if (v < 1 || v > 5 || !rating.asText().trim().matches("\\d+")) throw new BusinessRuleException("Đánh giá " + i + ": số sao từ 1 đến 5");
                o.put("rating", v);
            }
        }
        if (out.size() > 12) throw new BusinessRuleException("Tối đa 12 đánh giá");
        return out.toString();
    }

    private boolean isPublicProduct(String slug) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM products WHERE slug = ? AND status = 'ACTIVE')").param(slug).query(Boolean.class).single();
    }

    /**
     * Shop-the-look scenes: max 8 looks of {imageUrl, title, subtitle, items:[{productSlug, x, y}]}, max 8 pins each,
     * x/y = pin position in % of the photo. Pins for products that do not exist or are not ACTIVE are dropped.
     */
    static String normalizeLooks(String raw, java.util.function.Predicate<String> productIsPublic) {
        if (raw == null || raw.isBlank()) return "[]";
        JsonNode arr;
        try {
            arr = JSON.readTree(raw);
        } catch (Exception ex) {
            throw new BusinessRuleException("Phối cảnh phải là JSON hợp lệ");
        }
        if (!arr.isArray()) throw new BusinessRuleException("Phối cảnh phải là danh sách");
        if (arr.size() > 8) throw new BusinessRuleException("Tối đa 8 phối cảnh");
        ArrayNode out = JSON.createArrayNode();
        for (JsonNode look : arr) {
            String img = look.path("imageUrl").asText("").trim();
            if (!img.matches("https?://\\S+")) throw new BusinessRuleException("Mỗi phối cảnh cần ảnh (imageUrl http/https)");
            JsonNode items = look.path("items");
            if (items.isArray() && items.size() > 8) throw new BusinessRuleException("Mỗi phối cảnh tối đa 8 sản phẩm");
            ObjectNode o = out.addObject();
            o.put("imageUrl", img);
            o.put("title", cut(look.path("title").asText(""), 120));
            o.put("subtitle", cut(look.path("subtitle").asText(""), 200));
            ArrayNode pins = o.putArray("items");
            if (items.isArray()) {
                for (JsonNode it : items) {
                    String slug = it.path("productSlug").asText("").trim();
                    if (slug.isEmpty() || !slug.matches("[a-z0-9-]{1,200}") || !productIsPublic.test(slug)) continue;
                    ObjectNode pin = pins.addObject();
                    pin.put("productSlug", slug);
                    pin.put("x", clampPct(it.path("x").asDouble(50)));
                    pin.put("y", clampPct(it.path("y").asDouble(50)));
                }
            }
        }
        return out.toString();
    }

    private static double clampPct(double v) {
        if (Double.isNaN(v)) return 50;
        return Math.round(Math.max(0, Math.min(100, v)) * 10) / 10.0;
    }

    private static String cut(String s, int max) {
        s = s.trim();
        return s.length() > max ? s.substring(0, max) : s;
    }

    // ---------- attribute values ----------
    public record AttributeValue(Long id, String attributeType, String value, String colorHex, int sortOrder, boolean active) {}
    public record AttributeValueRequest(String attributeType, String value, String colorHex, Integer sortOrder, Boolean active) {}

    public List<AttributeValue> attributes(String type) {
        return jdbc.sql("""
            SELECT id, attribute_type, value, color_hex, sort_order, is_active FROM attribute_values
            WHERE (CAST(:t AS TEXT) IS NULL OR attribute_type = :t) ORDER BY attribute_type, sort_order, id
            """).param("t", type).query((rs, i) -> new AttributeValue(rs.getLong(1), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getInt(5), rs.getBoolean(6))).list();
    }

    @Transactional
    public AttributeValue saveAttribute(AuthPrincipal p, Long id, AttributeValueRequest r, String ip) {
        String type = r.attributeType() == null ? "" : r.attributeType().trim().toUpperCase();
        if (!ATTRIBUTE_TYPES.contains(type)) throw new BusinessRuleException("Loại thuộc tính phải là SIZE, COLOR, THICKNESS hoặc MATERIAL");
        String value = r.value() == null ? "" : r.value().trim();
        if (value.isEmpty() || value.length() > 80) throw new BusinessRuleException("Giá trị thuộc tính từ 1 đến 80 ký tự");
        String hex = r.colorHex() == null || r.colorHex().isBlank() ? null : r.colorHex().trim();
        if (hex != null && !hex.matches("#[0-9A-Fa-f]{6}")) throw new BusinessRuleException("Mã màu phải dạng #RRGGBB");
        if (hex != null && !hex.matches("^#[0-9A-Fa-f]{6}$")) throw new BusinessRuleException("Mã màu phải dạng #RRGGBB");
        int sort = r.sortOrder() == null ? 0 : r.sortOrder();
        boolean active = r.active() == null || r.active();
        try {
            Long savedId;
            if (id == null) {
                savedId = jdbc.sql("""
                    INSERT INTO attribute_values (attribute_type, value, color_hex, sort_order, is_active)
                    VALUES (?, ?, ?, ?, ?) RETURNING id""").params(type, value, hex, sort, active).query(Long.class).single();
            } else {
                int n = jdbc.sql("UPDATE attribute_values SET attribute_type=?, value=?, color_hex=?, sort_order=?, is_active=? WHERE id=?")
                    .params(type, value, hex, sort, active, id).update();
                if (n == 0) throw new ResourceNotFoundException("Không tìm thấy thuộc tính id=" + id);
                savedId = id;
            }
            audit.record("STAFF", p.id(), null, id == null ? "ATTRIBUTE_CREATE" : "ATTRIBUTE_UPDATE", "ATTRIBUTE_VALUE",
                String.valueOf(savedId), null, Map.of("type", type, "value", value), ip);
            return new AttributeValue(savedId, type, value, hex, sort, active);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Thuộc tính đã tồn tại: " + value);
        }
    }

    @Transactional
    public void deleteAttribute(AuthPrincipal p, Long id, String ip) {
        int n = jdbc.sql("DELETE FROM attribute_values WHERE id = ?").param(id).update();
        if (n == 0) throw new ResourceNotFoundException("Không tìm thấy thuộc tính id=" + id);
        audit.record("STAFF", p.id(), null, "ATTRIBUTE_DELETE", "ATTRIBUTE_VALUE", String.valueOf(id), null, null, ip);
    }

    // ---------- carriers & shipping rates ----------
    public record Carrier(Long id, String code, String name, String trackingUrlTemplate, boolean active, String note) {}
    public record CarrierRequest(String code, String name, String trackingUrlTemplate, Boolean active, String note) {}
    public record ShippingRate(Long id, String name, Long carrierId, String province, long minOrderVnd, long feeVnd, int sortOrder, boolean active) {}
    public record ShippingRateRequest(String name, Long carrierId, String province, Long minOrderVnd, Long feeVnd, Integer sortOrder, Boolean active) {}

    public List<Carrier> carriers() {
        return jdbc.sql("SELECT id, code, name, tracking_url_template, is_active, note FROM shipping_carriers ORDER BY id")
            .query((rs, i) -> new Carrier(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getBoolean(5), rs.getString(6)))
            .list();
    }

    @Transactional
    public Carrier saveCarrier(AuthPrincipal p, Long id, CarrierRequest r, String ip) {
        String code = r.code() == null ? "" : r.code().trim().toUpperCase().replaceAll("[^A-Z0-9_]", "");
        String name = r.name() == null ? "" : r.name().trim();
        if (code.isEmpty() || name.isEmpty()) throw new BusinessRuleException("Cần mã và tên đơn vị vận chuyển");
        String tpl = blankToNull(r.trackingUrlTemplate());
        boolean active = r.active() == null || r.active();
        try {
            Long savedId = id == null
                ? jdbc.sql("INSERT INTO shipping_carriers (code, name, tracking_url_template, is_active, note) VALUES (?,?,?,?,?) RETURNING id")
                    .params(code, name, tpl, active, blankToNull(r.note())).query(Long.class).single()
                : updateOrThrow("UPDATE shipping_carriers SET code=?, name=?, tracking_url_template=?, is_active=?, note=? WHERE id=?",
                    id, code, name, tpl, active, blankToNull(r.note()), id);
            audit.record("STAFF", p.id(), null, "CARRIER_SAVE", "SHIPPING_CARRIER", String.valueOf(savedId), null, Map.of("code", code), ip);
            return new Carrier(savedId, code, name, tpl, active, blankToNull(r.note()));
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Mã đơn vị vận chuyển đã tồn tại: " + code);
        }
    }

    public List<ShippingRate> shippingRates() {
        return jdbc.sql("SELECT id, name, carrier_id, province, min_order_vnd, fee_vnd, sort_order, is_active FROM shipping_rates ORDER BY sort_order, id")
            .query((rs, i) -> new ShippingRate(rs.getLong(1), rs.getString(2), (Long) rs.getObject(3), rs.getString(4),
                rs.getLong(5), rs.getLong(6), rs.getInt(7), rs.getBoolean(8)))
            .list();
    }

    @Transactional
    public ShippingRate saveShippingRate(AuthPrincipal p, Long id, ShippingRateRequest r, String ip) {
        String name = r.name() == null ? "" : r.name().trim();
        if (name.isEmpty()) throw new BusinessRuleException("Cần tên biểu phí");
        long min = r.minOrderVnd() == null ? 0 : r.minOrderVnd();
        long fee = r.feeVnd() == null ? 0 : r.feeVnd();
        if (min < 0 || fee < 0) throw new BusinessRuleException("Phí và giá trị đơn tối thiểu không được âm");
        int sort = r.sortOrder() == null ? 0 : r.sortOrder();
        boolean active = r.active() == null || r.active();
        String province = blankToNull(r.province());
        Long savedId = id == null
            ? jdbc.sql("INSERT INTO shipping_rates (name, carrier_id, province, min_order_vnd, fee_vnd, sort_order, is_active) VALUES (?,?,?,?,?,?,?) RETURNING id")
                .params(name, r.carrierId(), province, min, fee, sort, active).query(Long.class).single()
            : updateOrThrow("UPDATE shipping_rates SET name=?, carrier_id=?, province=?, min_order_vnd=?, fee_vnd=?, sort_order=?, is_active=? WHERE id=?",
                id, name, r.carrierId(), province, min, fee, sort, active, id);
        audit.record("STAFF", p.id(), null, "SHIPPING_RATE_SAVE", "SHIPPING_RATE", String.valueOf(savedId), null, Map.of("name", name, "feeVnd", fee), ip);
        return new ShippingRate(savedId, name, r.carrierId(), province, min, fee, sort, active);
    }

    @Transactional
    public void deleteShippingRate(AuthPrincipal p, Long id, String ip) {
        if (jdbc.sql("DELETE FROM shipping_rates WHERE id = ?").param(id).update() == 0) {
            throw new ResourceNotFoundException("Không tìm thấy biểu phí id=" + id);
        }
        audit.record("STAFF", p.id(), null, "SHIPPING_RATE_DELETE", "SHIPPING_RATE", String.valueOf(id), null, null, ip);
    }

    /**
     * Suggested fee: among active rates matching the province (or all provinces) whose min order is reached,
     * the one with the highest min order wins, so "free over 5tr" beats the base rate. No rate means 0.
     */
    public long suggestShippingFee(String province, long subtotalVnd) {
        return shippingRates().stream()
            .filter(ShippingRate::active)
            .filter(r -> r.province() == null || (province != null && r.province().equalsIgnoreCase(province.trim())))
            .filter(r -> subtotalVnd >= r.minOrderVnd())
            .max(java.util.Comparator.comparingLong(ShippingRate::minOrderVnd)
                .thenComparing(r -> r.province() != null))
            .map(ShippingRate::feeVnd)
            .orElse(0L);
    }

    private Long updateOrThrow(String sql, Long id, Object... params) {
        if (jdbc.sql(sql).params(params).update() == 0) throw new ResourceNotFoundException("Không tìm thấy bản ghi id=" + id);
        return id;
    }

    static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
