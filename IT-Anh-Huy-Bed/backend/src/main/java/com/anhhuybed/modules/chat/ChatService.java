package com.anhhuybed.modules.chat;

import com.anhhuybed.common.security.ActorType;
import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Chat trên web bán hàng. Khách mở cuộc trò chuyện (khách vãng lai để lại tên + SĐT, khách đăng nhập dùng
 * hồ sơ của mình), nhân viên đọc và trả lời trong Admin "Tin nhắn". Khách chỉ thấy tên cửa hàng, không thấy
 * nhân viên nào trả lời. Cập nhật bằng cách hỏi lại định kỳ (polling), không cần máy chủ thời gian thực.
 */
@Service
public class ChatService {

    static final int MAX_BODY = 2000;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcClient jdbc;

    public ChatService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---------------------------------------------------------------- DTOs

    /** Tin nhắn cho khách: không có thông tin nhân viên. */
    public record PublicMessage(Long id, String sender, String body, Instant createdAt) {}

    public record PublicConversation(String token, String name, String phone, String status, int unread,
        List<PublicMessage> messages) {}

    public record StartRequest(String name, String phone, String message, String pageUrl) {}

    public record SendRequest(String body) {}

    public record AdminConversation(Long id, String name, String phone, Long customerId, String status,
        Instant lastMessageAt, String lastPreview, String lastSender, int unread, String pageUrl, Instant createdAt) {}

    public record AdminMessage(Long id, String sender, String body, Long staffId, String staffName, Instant createdAt) {}

    public record AdminThread(AdminConversation conversation, List<AdminMessage> messages) {}

    public record UnreadSummary(int conversations, int messages) {}

    private record Conv(Long id, String accessToken, Long customerId, String guestName, String guestPhone,
        String status, int unreadCustomer) {}

    // ---------------------------------------------------------------- Khách

    @Transactional
    public PublicConversation start(AuthPrincipal principal, StartRequest req) {
        String body = cleanBody(req == null ? null : req.message());
        String name;
        String phone;
        Long customerId = null;
        if (principal != null && principal.actorType() == ActorType.CUSTOMER) {
            customerId = principal.id();
            var c = jdbc.sql("SELECT full_name, phone FROM customers WHERE id = ?").param(customerId)
                .query((rs, n) -> new String[] { rs.getString(1), rs.getString(2) }).optional()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản khách hàng"));
            name = trimTo(c[0], 100);
            phone = normalizePhone(c[1]);
            // Khách đăng nhập: nối tiếp cuộc trò chuyện đang mở thay vì tạo mới.
            Optional<Conv> open = jdbc.sql(convSelect() + " WHERE customer_id = ? AND status = 'OPEN' ORDER BY last_message_at DESC LIMIT 1")
                .param(customerId).query(this::mapConv).optional();
            if (open.isPresent()) {
                addMessage(open.get().id(), "CUSTOMER", null, body);
                return view(open.get().accessToken(), null);
            }
        } else {
            name = req == null || req.name() == null ? "" : req.name().trim().replaceAll("\\s+", " ");
            if (name.isEmpty()) throw new BusinessRuleException("Vui lòng nhập tên của bạn");
            if (name.length() > 100) throw new BusinessRuleException("Tên quá dài");
            phone = normalizePhone(req.phone());
            if (phone == null) throw new BusinessRuleException("Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)");
            Integer recent = jdbc.sql("SELECT count(*) FROM chat_conversations WHERE guest_phone = ? AND created_at > now() - interval '1 hour'")
                .param(phone).query(Integer.class).single();
            if (recent != null && recent >= 5) {
                throw new BusinessRuleException("Bạn đã mở nhiều cuộc trò chuyện, vui lòng đợi shop trả lời nhé");
            }
        }
        if (phone == null) phone = "00000000";
        String token = newToken();
        String pageUrl = req == null ? null : trimTo(req.pageUrl(), 300);
        Long id = jdbc.sql("""
            INSERT INTO chat_conversations (access_token, customer_id, guest_name, guest_phone, page_url)
            VALUES (?, ?, ?, ?, ?) RETURNING id
            """).params(token, customerId, name, phone, pageUrl).query(Long.class).single();
        addMessage(id, "CUSTOMER", null, body);
        return view(token, null);
    }

    /** Khách đăng nhập: cuộc trò chuyện gần nhất của họ (để mở lại trên máy khác). */
    public Optional<PublicConversation> latestForCustomer(AuthPrincipal principal) {
        if (principal == null || principal.actorType() != ActorType.CUSTOMER) return Optional.empty();
        return jdbc.sql("SELECT access_token FROM chat_conversations WHERE customer_id = ? ORDER BY last_message_at DESC LIMIT 1")
            .param(principal.id()).query(String.class).optional().map(t -> view(t, null));
    }

    /** Khách xem cuộc trò chuyện; afterId để chỉ lấy tin mới. Đánh dấu đã đọc tin của shop. */
    @Transactional
    public PublicConversation view(String token, Long afterId) {
        Conv c = byToken(token);
        List<PublicMessage> msgs = jdbc.sql("""
            SELECT id, sender, body, created_at FROM chat_messages
            WHERE conversation_id = ? AND id > ? ORDER BY id
            """).params(c.id(), afterId == null ? 0L : afterId)
            .query((rs, n) -> new PublicMessage(rs.getLong(1), rs.getString(2), rs.getString(3),
                rs.getTimestamp(4).toInstant())).list();
        if (msgs.size() > 300) msgs = msgs.subList(msgs.size() - 300, msgs.size());
        if (c.unreadCustomer() > 0) {
            jdbc.sql("UPDATE chat_conversations SET unread_customer = 0 WHERE id = ?").param(c.id()).update();
        }
        return new PublicConversation(c.accessToken(), c.guestName(), maskPhone(c.guestPhone()), c.status(),
            c.unreadCustomer(), msgs);
    }

    /** Chỉ đếm tin chưa đọc (cho chấm đỏ trên nút chat), không đánh dấu đã đọc. */
    public int unreadForCustomer(String token) {
        return byToken(token).unreadCustomer();
    }

    @Transactional
    public PublicConversation customerSend(String token, SendRequest req) {
        Conv c = byToken(token);
        String body = cleanBody(req == null ? null : req.body());
        Integer burst = jdbc.sql("""
            SELECT count(*) FROM chat_messages WHERE conversation_id = ? AND sender = 'CUSTOMER'
            AND created_at > now() - interval '1 minute'
            """).param(c.id()).query(Integer.class).single();
        if (burst != null && burst >= 10) throw new BusinessRuleException("Bạn gửi hơi nhanh, đợi một chút rồi gửi tiếp nhé");
        Long lastId = jdbc.sql("SELECT coalesce(max(id), 0) FROM chat_messages WHERE conversation_id = ?")
            .param(c.id()).query(Long.class).single();
        addMessage(c.id(), "CUSTOMER", null, body);
        return view(token, lastId);
    }

    // ---------------------------------------------------------------- Nhân viên

    public List<AdminConversation> list(String status, String q) {
        StringBuilder sql = new StringBuilder(adminSelect()).append(" WHERE 1=1");
        java.util.ArrayList<Object> params = new java.util.ArrayList<>();
        if ("OPEN".equals(status) || "CLOSED".equals(status)) {
            sql.append(" AND status = ?");
            params.add(status);
        } else if ("UNREAD".equals(status)) {
            sql.append(" AND unread_staff > 0");
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase().replace("%", "").replace("_", "") + "%";
            sql.append(" AND (lower(guest_name) LIKE ? OR guest_phone LIKE ? OR lower(coalesce(last_preview, '')) LIKE ?)");
            params.add(like);
            params.add(like);
            params.add(like);
        }
        sql.append(" ORDER BY (unread_staff > 0) DESC, last_message_at DESC LIMIT 200");
        return jdbc.sql(sql.toString()).params(params).query(this::mapAdmin).list();
    }

    @Transactional
    public AdminThread thread(Long id) {
        AdminConversation c = adminConv(id);
        List<AdminMessage> msgs = jdbc.sql("""
            SELECT m.id, m.sender, m.body, m.staff_id, s.full_name, m.created_at
            FROM chat_messages m LEFT JOIN staff_users s ON s.id = m.staff_id
            WHERE m.conversation_id = ? ORDER BY m.id
            """).param(id).query((rs, n) -> new AdminMessage(rs.getLong(1), rs.getString(2), rs.getString(3),
                (Long) rs.getObject(4), rs.getString(5), rs.getTimestamp(6).toInstant())).list();
        if (c.unread() > 0) {
            jdbc.sql("UPDATE chat_conversations SET unread_staff = 0 WHERE id = ?").param(id).update();
        }
        return new AdminThread(c, msgs);
    }

    @Transactional
    public AdminThread reply(AuthPrincipal staff, Long id, SendRequest req) {
        adminConv(id);
        addMessage(id, "STAFF", staff.id(), cleanBody(req == null ? null : req.body()));
        return thread(id);
    }

    @Transactional
    public AdminConversation setStatus(Long id, String status) {
        if (!"OPEN".equals(status) && !"CLOSED".equals(status)) throw new BusinessRuleException("Trạng thái không hợp lệ");
        if (jdbc.sql("UPDATE chat_conversations SET status = ?, updated_at = now() WHERE id = ?").params(status, id).update() == 0) {
            throw new ResourceNotFoundException("Không tìm thấy cuộc trò chuyện");
        }
        return adminConv(id);
    }

    public UnreadSummary unreadForStaff() {
        return jdbc.sql("SELECT count(*) FILTER (WHERE unread_staff > 0), coalesce(sum(unread_staff), 0) FROM chat_conversations")
            .query((rs, n) -> new UnreadSummary(rs.getInt(1), rs.getInt(2))).single();
    }

    // ---------------------------------------------------------------- helpers

    private void addMessage(Long convId, String sender, Long staffId, String body) {
        jdbc.sql("INSERT INTO chat_messages (conversation_id, sender, staff_id, body) VALUES (?, ?, ?, ?)")
            .params(convId, sender, staffId, body).update();
        String preview = trimTo(body.replaceAll("\\s+", " "), 160);
        if ("CUSTOMER".equals(sender)) {
            jdbc.sql("""
                UPDATE chat_conversations SET last_message_at = now(), last_preview = ?, last_sender = 'CUSTOMER',
                unread_staff = unread_staff + 1, status = 'OPEN', updated_at = now() WHERE id = ?
                """).params(preview, convId).update();
        } else {
            jdbc.sql("""
                UPDATE chat_conversations SET last_message_at = now(), last_preview = ?, last_sender = 'STAFF',
                unread_customer = unread_customer + 1, unread_staff = 0, updated_at = now() WHERE id = ?
                """).params(preview, convId).update();
        }
    }

    private Conv byToken(String token) {
        if (token == null || !token.matches("[0-9a-f]{48}")) throw new ResourceNotFoundException("Không tìm thấy cuộc trò chuyện");
        return jdbc.sql(convSelect() + " WHERE access_token = ?").param(token).query(this::mapConv).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc trò chuyện"));
    }

    private String convSelect() {
        return "SELECT id, access_token, customer_id, guest_name, guest_phone, status, unread_customer FROM chat_conversations";
    }

    private Conv mapConv(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Conv(rs.getLong(1), rs.getString(2), (Long) rs.getObject(3), rs.getString(4), rs.getString(5),
            rs.getString(6), rs.getInt(7));
    }

    private String adminSelect() {
        return """
            SELECT id, guest_name, guest_phone, customer_id, status, last_message_at, last_preview, last_sender,
            unread_staff, page_url, created_at FROM chat_conversations""";
    }

    private AdminConversation mapAdmin(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new AdminConversation(rs.getLong(1), rs.getString(2), rs.getString(3), (Long) rs.getObject(4),
            rs.getString(5), rs.getTimestamp(6).toInstant(), rs.getString(7), rs.getString(8), rs.getInt(9),
            rs.getString(10), rs.getTimestamp(11).toInstant());
    }

    private AdminConversation adminConv(Long id) {
        return jdbc.sql(adminSelect() + " WHERE id = ?").param(id).query(this::mapAdmin).optional()
            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc trò chuyện"));
    }

    static String cleanBody(String body) {
        String b = body == null ? "" : body.replace("\r\n", "\n").strip();
        if (b.isEmpty()) throw new BusinessRuleException("Tin nhắn đang trống");
        if (b.length() > MAX_BODY) throw new BusinessRuleException("Tin nhắn dài quá " + MAX_BODY + " ký tự");
        return b;
    }

    /** Chuẩn hóa SĐT Việt Nam về dạng 0xxxxxxxxx; trả null nếu không hợp lệ. */
    static String normalizePhone(String raw) {
        if (raw == null) return null;
        String d = raw.replaceAll("[^0-9+]", "");
        if (d.startsWith("+84")) d = "0" + d.substring(3);
        else if (d.startsWith("84") && d.length() == 11) d = "0" + d.substring(2);
        return d.matches("0[0-9]{9,10}") ? d : null;
    }

    /** Khách chỉ thấy lại SĐT dạng che (không lộ nếu ai đó có được mã). */
    static String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return phone;
        return phone.substring(0, 3) + "****" + phone.substring(phone.length() - 3);
    }

    private static String trimTo(String s, int max) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static String newToken() {
        byte[] b = new byte[24];
        RANDOM.nextBytes(b);
        return HexFormat.of().formatHex(b);
    }
}
