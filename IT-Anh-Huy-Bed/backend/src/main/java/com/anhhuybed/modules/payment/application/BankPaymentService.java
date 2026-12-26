package com.anhhuybed.modules.payment.application;

import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ForbiddenException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.PageResponse;
import com.anhhuybed.modules.auth.application.AuditLogService;
import com.anhhuybed.modules.config.ConfigService;
import com.anhhuybed.modules.order.application.OrderCommandService;
import com.anhhuybed.modules.order.application.OrderOpsService;
import com.anhhuybed.modules.order.domain.OrderStatus;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Thanh toán QR tự xác nhận. Khách chuyển khoản với nội dung = mã thanh toán của đơn (mã đơn bỏ dấu gạch).
 * SePay gửi webhook mỗi khi tài khoản có tiền vào; ta lưu giao dịch, tìm đơn theo nội dung, ghi nhận thanh toán
 * và (nếu bật) tự chuyển đơn sang "Đã xác nhận" khi đã trả đủ. Giao dịch không khớp được thì chờ nhân viên khớp tay.
 */
@Service
public class BankPaymentService {

    private static final Logger log = LoggerFactory.getLogger(BankPaymentService.class);
    private static final ObjectMapper RAW_JSON = new ObjectMapper();
    static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    static final DateTimeFormatter SEPAY_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    public static final String KEY_QR = "payment.qr_enabled";
    public static final String KEY_AUTO_CONFIRM = "payment.auto_confirm";
    public static final String KEY_AUTH = "payment.sepay_auth";
    public static final String KEY_SECRET = "payment.sepay_secret";
    static final Set<String> STATUSES = Set.of("MATCHED", "PARTIAL", "OVERPAID", "UNMATCHED", "IGNORED", "OUTGOING");

    public record Incoming(String provider, String providerTxnId, String gateway, String accountNumber, boolean incoming, long amountVnd,
                           String content, String paymentCode, String referenceCode, Instant txnTime, String rawJson) {}
    public record ProcessResult(Long transactionId, String status, String orderCode, long appliedVnd, boolean duplicate) {}
    public record Txn(Long id, String provider, String providerTxnId, String gateway, String accountNumber, String transferType, long amountVnd,
                      String content, String paymentCode, Instant txnTime, String status, Long orderId, String orderCode, long appliedVnd,
                      String note, String matchedByName, Instant createdAt) {}
    public record Summary(long unmatchedCount, long unmatchedVnd, long todayInVnd, long todayMatchedCount) {}
    public record Config(boolean qrEnabled, boolean bankReady, boolean autoConfirm, String authMode, boolean hasSecret, String webhookPath,
                         String bankBin, String bankAccount, String bankAccountName) {}
    public record ConfigRequest(Boolean qrEnabled, Boolean autoConfirm, String authMode, String secret) {}
    public record PublicOptions(boolean qrEnabled, boolean autoConfirm, boolean momoEnabled) {}
    public record PaymentInfo(String orderCode, String orderStatus, String paymentStatus, long totalVnd, long paidVnd, long remainingVnd,
                              String transferContent, String bankBin, String bankAccount, String bankAccountName, String qrUrl,
                              boolean qrEnabled, boolean autoConfirm, String preferredPayment,
                              boolean momoEnabled, String momoPhone, String momoName, String momoQrUrl) {}
    public record MomoPending(Long orderId, String orderCode, String customerName, String customerPhone, long totalVnd, long paidVnd,
                              String orderStatus, Instant createdAt) {}
    public record SimulateRequest(String orderCode, Long amountVnd, String content) {}

    private final JdbcClient jdbc;
    private final ConfigService config;
    private final OrderOpsService orderOps;
    private final OrderCommandService orders;
    private final AuditLogService audit;
    private final ObjectMapper mapper;

    public BankPaymentService(JdbcClient jdbc, ConfigService config, OrderOpsService orderOps, OrderCommandService orders,
                              AuditLogService audit, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.config = config;
        this.orderOps = orderOps;
        this.orders = orders;
        this.audit = audit;
        this.mapper = mapper;
    }

    // ------------------------------------------------------------------ webhook

    /** Kiểm tra chữ ký/khóa API của SePay. Chưa cấu hình khóa thì từ chối hết. */
    public boolean verifySepay(String authorization, String signature, String timestamp, String rawBody) {
        String secret = config.setting(KEY_SECRET, "").trim();
        if (secret.isEmpty()) return false;
        if ("HMAC".equals(config.setting(KEY_AUTH, "APIKEY"))) {
            if (signature == null || timestamp == null) return false;
            long ts;
            try { ts = Long.parseLong(timestamp.trim()); } catch (NumberFormatException e) { return false; }
            if (Math.abs(Instant.now().getEpochSecond() - ts) > 300) return false;
            String expected = "sha256=" + hmacHex(secret, timestamp.trim() + "." + rawBody);
            return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signature.trim().getBytes(StandardCharsets.UTF_8));
        }
        if (authorization == null) return false;
        String a = authorization.trim();
        if (!a.regionMatches(true, 0, "Apikey ", 0, 7)) return false;
        return MessageDigest.isEqual(a.substring(7).trim().getBytes(StandardCharsets.UTF_8), secret.getBytes(StandardCharsets.UTF_8));
    }

    static String hmacHex(String secret, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Đọc payload SePay (id, gateway, transactionDate, accountNumber, code, content, transferType, transferAmount, referenceCode). */
    public Incoming parseSepay(String raw) {
        try {
            JsonNode j = RAW_JSON.readTree(raw);
            String id = text(j, "id");
            if (id == null || id.isBlank()) throw new BusinessRuleException("Thiếu id giao dịch");
            Instant when;
            try {
                when = LocalDateTime.parse(text(j, "transactionDate"), SEPAY_TIME).atZone(VN).toInstant();
            } catch (Exception e) {
                when = Instant.now();
            }
            return new Incoming("SEPAY", id, text(j, "gateway"), text(j, "accountNumber"), !"out".equalsIgnoreCase(text(j, "transferType")),
                j.path("transferAmount").asLong(0), text(j, "content"), text(j, "code"), text(j, "referenceCode"), when, raw);
        } catch (BusinessRuleException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessRuleException("Dữ liệu webhook không hợp lệ");
        }
    }

    private static String text(JsonNode j, String f) {
        JsonNode n = j.get(f);
        return n == null || n.isNull() ? null : n.asText();
    }

    /** Lưu giao dịch (bỏ qua nếu đã nhận rồi) và thử khớp đơn. Gọi lại nhiều lần cùng giao dịch vẫn an toàn. */
    @Transactional
    public ProcessResult process(Incoming in) {
        String type = in.incoming() ? "IN" : "OUT";
        Long id = jdbc.sql("""
            INSERT INTO bank_transactions (provider, provider_txn_id, gateway, account_number, transfer_type, amount_vnd, content,
                payment_code, reference_code, txn_time, status, raw_json)
            VALUES (?,?,?,?,?,?,?,?,?,?,?, CAST(? AS jsonb))
            ON CONFLICT (provider, provider_txn_id) DO NOTHING RETURNING id""")
            .params(in.provider(), cut(in.providerTxnId(), 80), cut(in.gateway(), 80), cut(in.accountNumber(), 40), type,
                Math.max(0, in.amountVnd()), cut(in.content(), 1000), cut(in.paymentCode(), 80), cut(in.referenceCode(), 80),
                java.sql.Timestamp.from(in.txnTime()), in.incoming() ? "UNMATCHED" : "OUTGOING", in.rawJson())
            .query(Long.class).optional().orElse(null);
        if (id == null) {
            var row = jdbc.sql("SELECT t.id, t.status, o.order_code, t.applied_vnd FROM bank_transactions t LEFT JOIN orders o ON o.id = t.order_id WHERE t.provider = ? AND t.provider_txn_id = ?")
                .params(in.provider(), cut(in.providerTxnId(), 80))
                .query((rs, i) -> new ProcessResult(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getLong(4), true)).single();
            return row;
        }
        if (!in.incoming() || in.amountVnd() <= 0) return new ProcessResult(id, in.incoming() ? "UNMATCHED" : "OUTGOING", null, 0, false);
        Long orderId = findOrder(in.paymentCode(), in.content());
        if (orderId == null) {
            note(id, "Không tìm thấy mã đơn trong nội dung chuyển khoản");
            return new ProcessResult(id, "UNMATCHED", null, 0, false);
        }
        return apply(id, orderId, in.amountVnd(), null, "SePay");
    }

    /** Tìm đơn: ưu tiên mã SePay tách sẵn, sau đó tìm mã thanh toán nằm trong nội dung (đã bỏ ký tự đặc biệt). */
    Long findOrder(String paymentCode, String content) {
        for (String hay : new String[] { paymentCode, content }) {
            String n = normalize(hay);
            if (n.length() < 4) continue;
            List<Long> ids = jdbc.sql("""
                SELECT id FROM orders WHERE length(payment_ref) >= 6 AND ? LIKE '%' || payment_ref || '%'
                  AND order_status NOT IN ('DRAFT') ORDER BY (order_status = 'CANCELLED'), length(payment_ref) DESC, id DESC LIMIT 2""")
                .param(n).query(Long.class).list();
            if (!ids.isEmpty()) return ids.get(0);
        }
        return null;
    }

    static String normalize(String s) {
        if (s == null) return "";
        return s.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
    }

    private record OrderRow(Long id, String code, String status, long total) {}

    /** Ghi tiền vào đơn: đủ thì MATCHED (và tự xác nhận nếu bật), thiếu thì PARTIAL, thừa thì OVERPAID (chỉ ghi phần còn thiếu). */
    private ProcessResult apply(Long txnId, Long orderId, long amount, AuthPrincipal staff, String source) {
        OrderRow o = jdbc.sql("SELECT id, order_code, order_status, total_vnd FROM orders WHERE id = ? FOR UPDATE").param(orderId)
            .query((rs, i) -> new OrderRow(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getLong(4))).single();
        AuthPrincipal actor = staff != null ? staff : systemActor();
        if ("CANCELLED".equals(o.status())) {
            link(txnId, orderId, "UNMATCHED", 0, "Đơn " + o.code() + " đã hủy, cần hoàn tiền cho khách hoặc khớp đơn khác", staff);
            return new ProcessResult(txnId, "UNMATCHED", o.code(), 0, false);
        }
        long remaining = orderOps.extras(actor, orderId).remainingVnd();
        if (remaining <= 0) {
            link(txnId, orderId, "OVERPAID", 0, "Đơn " + o.code() + " đã thanh toán đủ trước đó, khách chuyển thừa " + amount + "đ", staff);
            return new ProcessResult(txnId, "OVERPAID", o.code(), 0, false);
        }
        long applied = Math.min(amount, remaining);
        orderOps.receive(actor, orderId, new OrderOpsService.ReceiveRequest(applied, "BANK_TRANSFER", source + " #" + txnId,
            "Chuyển khoản tự động khớp" + (staff != null ? " (nhân viên khớp tay)" : "")), null);
        String status = amount > remaining ? "OVERPAID" : amount < remaining ? "PARTIAL" : "MATCHED";
        String note = switch (status) {
            case "OVERPAID" -> "Khách chuyển thừa " + (amount - remaining) + "đ";
            case "PARTIAL" -> "Còn thiếu " + (remaining - amount) + "đ";
            default -> null;
        };
        link(txnId, orderId, status, applied, note, staff);
        if (!"PARTIAL".equals(status) && autoConfirm() && OrderStatus.PENDING_CONFIRMATION.name().equals(o.status())) {
            try {
                orders.changeStatus(actor, orderId, OrderStatus.CONFIRMED, "Tự xác nhận: đã nhận đủ tiền chuyển khoản", null);
            } catch (RuntimeException e) {
                log.warn("Auto-confirm failed for order {}: {}", o.code(), e.getMessage());
            }
        }
        return new ProcessResult(txnId, status, o.code(), applied, false);
    }

    private void link(Long txnId, Long orderId, String status, long applied, String note, AuthPrincipal staff) {
        jdbc.sql("UPDATE bank_transactions SET order_id = ?, status = ?, applied_vnd = ?, note = ?, matched_by = ?, updated_at = now() WHERE id = ?")
            .params(orderId, status, applied, cut(note, 500), staff == null ? null : staff.id(), txnId).update();
    }

    private void note(Long txnId, String note) {
        jdbc.sql("UPDATE bank_transactions SET note = ?, updated_at = now() WHERE id = ?").params(note, txnId).update();
    }

    static AuthPrincipal systemActor() {
        return new AuthPrincipal(null, ActorType.STAFF, "system", "Hệ thống", Set.of("SUPER_ADMIN"), Set.of(), Set.of());
    }

    private boolean autoConfirm() {
        return !"false".equalsIgnoreCase(config.setting(KEY_AUTO_CONFIRM, "true").trim());
    }

    // ------------------------------------------------------------------ admin

    @Transactional(readOnly = true)
    public PageResponse<Txn> list(String status, String q, int page, int size) {
        int s = Math.min(Math.max(size, 1), 100);
        int p = Math.max(page, 0);
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        List<Object> args = new ArrayList<>();
        if (status != null && !status.isBlank()) {
            if (!STATUSES.contains(status)) throw new BusinessRuleException("Trạng thái không hợp lệ");
            where.append(" AND t.status = ?");
            args.add(status);
        }
        if (q != null && !q.isBlank()) {
            where.append(" AND (t.content ILIKE ? OR o.order_code ILIKE ? OR t.provider_txn_id = ?)");
            String like = "%" + q.trim() + "%";
            args.add(like); args.add(like); args.add(q.trim());
        }
        long total = jdbc.sql("SELECT count(*) FROM bank_transactions t LEFT JOIN orders o ON o.id = t.order_id" + where)
            .params(args).query(Long.class).single();
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(s); pageArgs.add((long) p * s);
        List<Txn> items = jdbc.sql("""
            SELECT t.id, t.provider, t.provider_txn_id, t.gateway, t.account_number, t.transfer_type, t.amount_vnd, t.content, t.payment_code,
                   t.txn_time, t.status, t.order_id, o.order_code, t.applied_vnd, t.note, s.full_name, t.created_at
            FROM bank_transactions t LEFT JOIN orders o ON o.id = t.order_id LEFT JOIN staff_users s ON s.id = t.matched_by""" + " " + where
            + " ORDER BY t.txn_time DESC, t.id DESC LIMIT ? OFFSET ?")
            .params(pageArgs)
            .query((rs, i) -> new Txn(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                rs.getLong(7), rs.getString(8), rs.getString(9), rs.getTimestamp(10).toInstant(), rs.getString(11), (Long) rs.getObject(12),
                rs.getString(13), rs.getLong(14), rs.getString(15), rs.getString(16), rs.getTimestamp(17).toInstant()))
            .list();
        return new PageResponse<>(items, p, s, total, (int) ((total + s - 1) / s));
    }

    @Transactional(readOnly = true)
    public Summary summary() {
        Instant startOfDay = LocalDateTime.now(VN).toLocalDate().atStartOfDay(VN).toInstant();
        return jdbc.sql("""
            SELECT count(*) FILTER (WHERE status = 'UNMATCHED' AND transfer_type = 'IN'),
                   COALESCE(sum(amount_vnd) FILTER (WHERE status = 'UNMATCHED' AND transfer_type = 'IN'), 0),
                   COALESCE(sum(amount_vnd) FILTER (WHERE transfer_type = 'IN' AND txn_time >= ?), 0),
                   count(*) FILTER (WHERE status IN ('MATCHED','OVERPAID','PARTIAL') AND txn_time >= ?)
            FROM bank_transactions""")
            .params(java.sql.Timestamp.from(startOfDay), java.sql.Timestamp.from(startOfDay))
            .query((rs, i) -> new Summary(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4))).single();
    }

    /** Nhân viên khớp tay một giao dịch chưa khớp với một đơn. */
    @Transactional
    public ProcessResult match(AuthPrincipal p, Long txnId, String orderCode, String ip) {
        var t = jdbc.sql("SELECT status, amount_vnd, transfer_type FROM bank_transactions WHERE id = ? FOR UPDATE").param(txnId)
            .query((rs, i) -> new Object[] { rs.getString(1), rs.getLong(2), rs.getString(3) }).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy giao dịch"));
        if (!"UNMATCHED".equals(t[0]) || !"IN".equals(t[2])) throw new BusinessRuleException("Chỉ khớp được giao dịch tiền vào chưa khớp");
        String code = orderCode == null ? "" : orderCode.trim();
        Long orderId = jdbc.sql("SELECT id FROM orders WHERE upper(order_code) = upper(?) OR payment_ref = ?").params(code, normalize(code))
            .query(Long.class).optional().orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn " + code));
        String st = jdbc.sql("SELECT order_status FROM orders WHERE id = ?").param(orderId).query(String.class).single();
        if ("CANCELLED".equals(st)) throw new BusinessRuleException("Đơn " + code + " đã hủy, chọn đơn khác");
        if (orderOps.extras(p, orderId).remainingVnd() <= 0) throw new BusinessRuleException("Đơn " + code + " đã thanh toán đủ, chọn đơn khác");
        ProcessResult r = apply(txnId, orderId, (Long) t[1], p, "Khớp tay");
        audit.record("STAFF", p.id(), null, "BANK_TXN_MATCH", "BANK_TRANSACTION", String.valueOf(txnId), null,
            Map.of("orderCode", r.orderCode() == null ? code : r.orderCode(), "status", r.status()), ip);
        return r;
    }

    @Transactional
    public void ignore(AuthPrincipal p, Long txnId, String note, String ip) {
        int n = jdbc.sql("UPDATE bank_transactions SET status = 'IGNORED', note = ?, matched_by = ?, updated_at = now() WHERE id = ? AND status = 'UNMATCHED'")
            .params(cut(note == null || note.isBlank() ? "Bỏ qua (không phải tiền đơn hàng)" : note.trim(), 500), p.id(), txnId).update();
        if (n == 0) throw new BusinessRuleException("Chỉ bỏ qua được giao dịch chưa khớp");
        audit.record("STAFF", p.id(), null, "BANK_TXN_IGNORE", "BANK_TRANSACTION", String.valueOf(txnId), null, Map.of(), ip);
    }

    /** Giả lập một giao dịch tiền vào để thử luồng khi chưa nối SePay. Chỉ chủ cửa hàng. */
    @Transactional
    public ProcessResult simulate(AuthPrincipal p, SimulateRequest r, String ip) {
        if (!p.isSuperAdmin()) throw new ForbiddenException("Chỉ chủ cửa hàng được giả lập giao dịch");
        long amount = r.amountVnd() == null ? 0 : r.amountVnd();
        if (amount <= 0) throw new BusinessRuleException("Số tiền phải lớn hơn 0");
        String content = r.content() != null && !r.content().isBlank() ? r.content().trim()
            : (r.orderCode() == null ? "" : normalize(r.orderCode()) + " chuyen khoan thu");
        String id = "SIM-" + System.currentTimeMillis();
        ProcessResult res = process(new Incoming("TEST", id, "Giả lập", config.setting("payment.bank_account", ""), true, amount, content, null, id,
            Instant.now(), null));
        audit.record("STAFF", p.id(), null, "BANK_TXN_SIMULATE", "BANK_TRANSACTION", String.valueOf(res.transactionId()), null,
            Map.of("amountVnd", amount, "status", res.status()), ip);
        return res;
    }

    public Config config() {
        String bin = config.setting("payment.bank_bin", ""), acct = config.setting("payment.bank_account", "");
        boolean bankReady = !bin.isBlank() && !acct.isBlank();
        return new Config(qrEnabled(bankReady), bankReady, autoConfirm(), config.setting(KEY_AUTH, "APIKEY"),
            !config.setting(KEY_SECRET, "").isBlank(), "/api/v1/webhooks/sepay", bin, acct, config.setting("payment.bank_account_name", ""));
    }

    private boolean qrEnabled(boolean bankReady) {
        return bankReady && !"false".equalsIgnoreCase(config.setting(KEY_QR, "true").trim());
    }

    /** Khóa bí mật chỉ ghi, không bao giờ trả về, không ghi vào nhật ký. */
    @Transactional
    public Config saveConfig(AuthPrincipal p, ConfigRequest r, String ip) {
        if (!p.isSuperAdmin()) throw new ForbiddenException("Chỉ chủ cửa hàng được đổi cấu hình thanh toán");
        if (r.qrEnabled() != null) put(KEY_QR, r.qrEnabled() ? "true" : "false", p);
        if (r.autoConfirm() != null) put(KEY_AUTO_CONFIRM, r.autoConfirm() ? "true" : "false", p);
        if (r.authMode() != null) {
            if (!Set.of("APIKEY", "HMAC").contains(r.authMode())) throw new BusinessRuleException("Kiểu xác thực chỉ có APIKEY hoặc HMAC");
            put(KEY_AUTH, r.authMode(), p);
        }
        if (r.secret() != null && !r.secret().isBlank()) {
            String s = r.secret().trim();
            if (s.length() < 16 || s.length() > 200 || !s.matches("[\\x21-\\x7E]+")) {
                throw new BusinessRuleException("Khóa bí mật cần 16–200 ký tự, không có dấu cách");
            }
            put(KEY_SECRET, s, p);
        }
        audit.record("STAFF", p.id(), null, "PAYMENT_CONFIG_UPDATE", "SETTINGS", null, null,
            Map.of("qrEnabled", String.valueOf(r.qrEnabled()), "autoConfirm", String.valueOf(r.autoConfirm()), "authMode", String.valueOf(r.authMode()),
                "secretChanged", r.secret() != null && !r.secret().isBlank()), ip);
        return config();
    }

    private void put(String key, String value, AuthPrincipal p) {
        jdbc.sql("""
            INSERT INTO app_settings (setting_key, value_text, updated_by, updated_at) VALUES (?, ?, ?, now())
            ON CONFLICT (setting_key) DO UPDATE SET value_text = EXCLUDED.value_text, updated_by = EXCLUDED.updated_by, updated_at = now()""")
            .params(key, value, p.id()).update();
    }

    // ------------------------------------------------------------------ public

    public PublicOptions publicOptions() {
        Config c = config();
        return new PublicOptions(c.qrEnabled(), c.autoConfirm(), momoEnabled());
    }

    /** Thông tin chuyển khoản của một đơn (cần đúng số điện thoại đặt hàng). Web gọi lặp lại để biết khi nào tiền về. */
    @Transactional(readOnly = true)
    public PaymentInfo paymentInfo(String orderCode, String phone) {
        String code = orderCode == null ? "" : orderCode.trim();
        String ph = phone == null ? "" : phone.replaceAll("[^0-9+]", "");
        var o = jdbc.sql("""
            SELECT id, order_code, order_status, payment_status, total_vnd, payment_ref, customer_phone, preferred_payment FROM orders
            WHERE upper(order_code) = upper(?) AND order_status <> 'DRAFT'""")
            .param(code)
            .query((rs, i) -> new Object[] { rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getLong(5), rs.getString(6), rs.getString(7), rs.getString(8) })
            .optional().orElse(null);
        String stored = o == null || o[6] == null ? "" : ((String) o[6]).replaceAll("[^0-9+]", "");
        if (o == null || ph.length() < 9 || !stored.equals(ph)) {
            throw new ResourceNotFoundException("Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại");
        }
        long total = (Long) o[4];
        long paid = jdbc.sql("SELECT COALESCE(SUM(amount_vnd), 0) FROM order_payments WHERE order_id = ?").param(o[0]).query(Long.class).single();
        if ("PAID".equals(o[3])) paid = Math.max(paid, total);
        long remaining = Math.max(0, total - paid);
        Config c = config();
        String ref = (String) o[5];
        String qr = c.qrEnabled() && remaining > 0 ? qrUrl(c.bankBin(), c.bankAccount(), c.bankAccountName(), remaining, ref) : null;
        return new PaymentInfo((String) o[1], (String) o[2], (String) o[3], total, paid, remaining, ref,
            c.qrEnabled() ? c.bankBin() : null, c.qrEnabled() ? c.bankAccount() : null, c.qrEnabled() ? c.bankAccountName() : null, qr,
            c.qrEnabled(), c.autoConfirm(), (String) o[7], momoEnabled(),
            momoEnabled() ? config.setting("payment.momo_phone", "") : null,
            momoEnabled() ? config.setting("payment.momo_name", "") : null,
            momoEnabled() ? blankToNull(config.setting("payment.momo_qr_url", "")) : null);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }

    /** MoMo bật khi chủ cửa hàng đã điền số MoMo. */
    public boolean momoEnabled() {
        return !config.setting("payment.momo_phone", "").isBlank();
    }

    // ------------------------------------------------------------------ MoMo (nhân viên xác nhận)

    @Transactional(readOnly = true)
    public List<MomoPending> momoPending() {
        return jdbc.sql("""
            SELECT o.id, o.order_code, o.customer_name, o.customer_phone, o.total_vnd,
                   COALESCE((SELECT sum(p.amount_vnd) FROM order_payments p WHERE p.order_id = o.id), 0), o.order_status, o.created_at
            FROM orders o WHERE o.preferred_payment = 'MOMO' AND o.payment_status <> 'PAID' AND o.order_status NOT IN ('CANCELLED', 'DRAFT')
            ORDER BY o.created_at DESC LIMIT 200""")
            .query((rs, i) -> new MomoPending(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getLong(5), rs.getLong(6),
                rs.getString(7), rs.getTimestamp(8).toInstant()))
            .list();
    }

    /** Nhân viên kiểm tra app MoMo thấy tiền rồi bấm xác nhận: ghi số còn thiếu (hoặc số nhập) là EWALLET, đủ thì tự xác nhận đơn. */
    @Transactional
    public OrderOpsService.Extras confirmMomo(AuthPrincipal p, Long orderId, Long amountVnd, String reference, String ip) {
        long remaining = orderOps.extras(p, orderId).remainingVnd();
        if (remaining <= 0) throw new BusinessRuleException("Đơn này đã thanh toán đủ");
        long amount = amountVnd == null || amountVnd <= 0 ? remaining : amountVnd;
        String ref = reference == null || reference.isBlank() ? "MoMo" : "MoMo " + cut(reference, 100);
        orderOps.receive(p, orderId, new OrderOpsService.ReceiveRequest(amount, "EWALLET", ref, "Nhân viên xác nhận đã nhận tiền MoMo"), ip);
        String status = jdbc.sql("SELECT order_status FROM orders WHERE id = ?").param(orderId).query(String.class).single();
        if (amount >= remaining && autoConfirm() && OrderStatus.PENDING_CONFIRMATION.name().equals(status)) {
            orders.changeStatus(p, orderId, OrderStatus.CONFIRMED, "Xác nhận: đã nhận đủ tiền MoMo", ip);
        }
        return orderOps.extras(p, orderId);
    }

    static String qrUrl(String bin, String acct, String name, long amount, String info) {
        return "https://img.vietqr.io/image/" + bin + "-" + acct + "-compact2.png?amount=" + amount + "&addInfo="
            + URLEncoder.encode(info, StandardCharsets.UTF_8) + "&accountName=" + URLEncoder.encode(name == null ? "" : name, StandardCharsets.UTF_8);
    }

    private static String cut(String s, int max) {
        if (s == null) return null;
        String t = s.trim();
        return t.length() > max ? t.substring(0, max) : t;
    }
}
