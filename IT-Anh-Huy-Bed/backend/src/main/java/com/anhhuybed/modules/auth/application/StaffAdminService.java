package com.anhhuybed.modules.auth.application;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.security.JwtService;
import com.anhhuybed.common.web.ApiExceptions.BusinessRuleException;
import com.anhhuybed.common.web.ApiExceptions.ConflictException;
import com.anhhuybed.common.web.ApiExceptions.ResourceNotFoundException;
import com.anhhuybed.modules.auth.domain.StaffUser;
import com.anhhuybed.modules.auth.infrastructure.StaffUserRepository;
import com.anhhuybed.modules.notification.application.EmailSender;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Staff accounts exist only when the owner creates them. A new account gets a one-time setup link
 * (emailed when SMTP is configured, and always returned to the owner so it can be sent over Zalo).
 */
@Service
public class StaffAdminService {

    private static final Set<String> STATUSES = Set.of("ACTIVE", "DISABLED");

    private final StaffUserRepository staffRepo;
    private final JdbcClient jdbc;
    private final PasswordEncoder encoder;
    private final JwtService jwtService;
    private final EmailSender email;
    private final AuditLogService audit;
    private final String adminUrl;
    private final String ownerEmail;

    public StaffAdminService(StaffUserRepository staffRepo, JdbcClient jdbc, PasswordEncoder encoder, JwtService jwtService,
        EmailSender email, AuditLogService audit, @Value("${app.admin-url}") String adminUrl, @Value("${app.owner-email}") String ownerEmail) {
        this.staffRepo = staffRepo;
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.jwtService = jwtService;
        this.email = email;
        this.audit = audit;
        this.adminUrl = adminUrl.replaceAll("/+$", "");
        this.ownerEmail = ownerEmail;
    }

    public record StaffRole(String roleCode, String roleName, Long branchId, String branchName) {}
    public record Staff(Long id, String staffCode, String email, String fullName, String phone, String status, Instant lastLoginAt,
        Instant createdAt, boolean owner, List<StaffRole> roles) {}
    public record RoleOption(String code, String name, String description, List<String> permissions) {}
    public record StaffRequest(String email, String fullName, String phone, String roleCode, Long branchId, String status,
        String staffCode, String password) {}
    public record StaffWithLink(Staff staff, String setupLink, boolean emailSent) {}

    public List<RoleOption> roles() {
        return jdbc.sql("""
            SELECT r.code, r.name, r.description, coalesce(string_agg(p.code, ',' ORDER BY p.code), '')
            FROM roles r LEFT JOIN role_permissions rp ON rp.role_id = r.id LEFT JOIN permissions p ON p.id = rp.permission_id
            GROUP BY r.id ORDER BY r.id""")
            .query((rs, i) -> new RoleOption(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getString(4).isEmpty() ? List.of() : List.of(rs.getString(4).split(",")))).list();
    }

    public List<Staff> list() {
        return staffRepo.findAll(org.springframework.data.domain.Sort.by("id")).stream().map(this::toDto).toList();
    }

    private Staff toDto(StaffUser u) {
        List<StaffRole> roles = jdbc.sql("""
            SELECT r.code, r.name, sur.branch_id, b.name FROM staff_user_roles sur
            JOIN roles r ON r.id = sur.role_id LEFT JOIN branches b ON b.id = sur.branch_id
            WHERE sur.staff_user_id = ? ORDER BY r.id""").param(u.getId())
            .query((rs, i) -> new StaffRole(rs.getString(1), rs.getString(2), (Long) rs.getObject(3), rs.getString(4))).list();
        Instant created = jdbc.sql("SELECT created_at FROM staff_users WHERE id = ?").param(u.getId())
            .query(java.sql.Timestamp.class).single().toInstant();
        return new Staff(u.getId(), u.getStaffCode(), u.getEmail(), u.getFullName(), u.getPhone(), u.getStatus(), u.getLastLoginAt(), created,
            u.getEmail().equalsIgnoreCase(ownerEmail), roles);
    }

    @Transactional
    public StaffWithLink create(AuthPrincipal owner, StaffRequest r, String ip) {
        String mail = normalizeEmail(r.email());
        if (staffRepo.findByEmailIgnoreCase(mail).isPresent()) throw new ConflictException("Email nhân viên đã tồn tại: " + mail);
        String name = r.fullName() == null ? "" : r.fullName().trim();
        if (name.isEmpty()) throw new BusinessRuleException("Cần họ tên nhân viên");
        boolean hasPassword = r.password() != null && !r.password().isEmpty();
        if (hasPassword) validatePassword(r.password());
        String code = blank(r.staffCode()) == null ? nextStaffCode() : checkCode(r.staffCode(), null);
        StaffUser u = new StaffUser();
        u.setEmail(mail);
        u.setStaffCode(code);
        u.setFullName(name);
        u.setPhone(blank(r.phone()));
        u.setStatus("ACTIVE");
        // Without a password from the owner: unusable random password until the staff member sets their own via the setup link.
        u.setPasswordHash(encoder.encode(hasPassword ? r.password() : UUID.randomUUID() + UUID.randomUUID().toString()));
        StaffUser saved = staffRepo.save(u);
        assignRole(saved.getId(), r.roleCode(), r.branchId(), true);
        String link = null;
        if (hasPassword) {
            email.send(mail, "[Ánh Huy Bed] Tài khoản quản trị của bạn", "<p>Xin chào " + EmailSender.escape(name)
                + ",</p><p>Chủ cửa hàng Ánh Huy Bed đã cấp cho bạn tài khoản quản trị. Mã nhân viên: <b>" + EmailSender.escape(code)
                + "</b>. Mật khẩu do chủ cửa hàng gửi riêng cho bạn.</p><p>Đăng nhập tại: <a href='" + adminUrl + "/login'>" + adminUrl + "/login</a></p>");
        } else {
            link = issueToken(saved.getId(), 48);
            String html = "<p>Xin chào " + EmailSender.escape(name) + ",</p><p>Chủ cửa hàng Ánh Huy Bed đã cấp cho bạn tài khoản quản trị (mã nhân viên "
                + EmailSender.escape(code) + ")."
                + " Bấm nút dưới đây để đặt mật khẩu (liên kết dùng 1 lần, hết hạn sau 48 giờ):</p>"
                + "<p><a href='" + link + "' style='background:#C0703F;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none'>Đặt mật khẩu</a></p>";
            email.send(mail, "[Ánh Huy Bed] Tài khoản quản trị của bạn", html);
        }
        audit.record("STAFF", owner.id(), r.branchId(), "STAFF_CREATE", "STAFF_USER", String.valueOf(saved.getId()), null,
            Map.of("email", mail, "staffCode", code, "role", r.roleCode() == null ? "" : r.roleCode(), "passwordSetByOwner", hasPassword), ip);
        return new StaffWithLink(toDto(saved), link, email.isConfigured());
    }

    @Transactional
    public Staff update(AuthPrincipal owner, Long id, StaffRequest r, String ip) {
        StaffUser u = staffRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên id=" + id));
        boolean isOwner = u.getEmail().equalsIgnoreCase(ownerEmail);
        if (r.fullName() != null && !r.fullName().isBlank()) u.setFullName(r.fullName().trim());
        if (blank(r.staffCode()) != null) u.setStaffCode(checkCode(r.staffCode(), id));
        if (r.phone() != null) u.setPhone(blank(r.phone()));
        if (r.status() != null && !r.status().isBlank()) {
            String st = r.status().trim().toUpperCase(Locale.ROOT);
            if (!STATUSES.contains(st)) throw new BusinessRuleException("Trạng thái phải là ACTIVE hoặc DISABLED");
            if (isOwner && !"ACTIVE".equals(st)) throw new BusinessRuleException("Không thể khóa tài khoản chủ cửa hàng");
            if (!st.equals(u.getStatus()) && "DISABLED".equals(st)) {
                jdbc.sql("UPDATE refresh_tokens SET revoked_at = now() WHERE actor_type = 'STAFF' AND actor_id = ? AND revoked_at IS NULL").param(id).update();
            }
            u.setStatus(st);
            if ("ACTIVE".equals(st)) { u.setFailedLoginCount(0); u.setLockedUntil(null); }
        }
        u.setUpdatedAt(Instant.now());
        staffRepo.save(u);
        if (r.roleCode() != null && !r.roleCode().isBlank()) {
            if (isOwner && !"SUPER_ADMIN".equals(r.roleCode())) throw new BusinessRuleException("Chủ cửa hàng luôn giữ quyền SUPER_ADMIN");
            assignRole(id, r.roleCode(), r.branchId(), false);
        }
        audit.record("STAFF", owner.id(), r.branchId(), "STAFF_UPDATE", "STAFF_USER", String.valueOf(id), null,
            Map.of("status", u.getStatus(), "role", r.roleCode() == null ? "" : r.roleCode()), ip);
        return toDto(u);
    }

    /** Owner sets a staff member's password directly (e.g. to tell them in person); their sessions are signed out. */
    @Transactional
    public Staff setPassword(AuthPrincipal owner, Long id, String newPassword, String ip) {
        StaffUser u = staffRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên id=" + id));
        if (u.getEmail().equalsIgnoreCase(ownerEmail)) throw new BusinessRuleException("Đổi mật khẩu chủ cửa hàng ở mục Đổi mật khẩu của bạn");
        validatePassword(newPassword);
        u.setPasswordHash(encoder.encode(newPassword));
        u.setFailedLoginCount(0);
        u.setLockedUntil(null);
        u.setUpdatedAt(Instant.now());
        staffRepo.save(u);
        jdbc.sql("UPDATE staff_password_tokens SET used_at = now() WHERE staff_user_id = ? AND used_at IS NULL").param(id).update();
        jdbc.sql("UPDATE refresh_tokens SET revoked_at = now() WHERE actor_type = 'STAFF' AND actor_id = ? AND revoked_at IS NULL").param(id).update();
        audit.record("STAFF", owner.id(), null, "STAFF_PASSWORD_SET_BY_OWNER", "STAFF_USER", String.valueOf(id), null, null, ip);
        return toDto(u);
    }

    /** Next free automatic code NV0001, NV0002, ... */
    public String nextStaffCode() {
        while (true) {
            long n = jdbc.sql("SELECT nextval('staff_code_seq')").query(Long.class).single();
            String code = String.format("NV%04d", n);
            if (staffRepo.findByStaffCode(code).isEmpty()) return code;
        }
    }

    private String checkCode(String raw, Long selfId) {
        String code = raw.trim().toUpperCase(Locale.ROOT);
        if (!code.matches("[A-Z0-9_-]{2,20}")) throw new BusinessRuleException("Mã nhân viên chỉ gồm chữ, số, - hoặc _, dài 2–20 ký tự");
        staffRepo.findByStaffCode(code).filter(o -> !o.getId().equals(selfId))
            .ifPresent(o -> { throw new ConflictException("Mã nhân viên đã được dùng: " + code); });
        return code;
    }

    @Transactional
    public StaffWithLink resetLink(AuthPrincipal owner, Long id, String ip) {
        StaffUser u = staffRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên id=" + id));
        if (u.getEmail().equalsIgnoreCase(ownerEmail) && !owner.email().equalsIgnoreCase(ownerEmail)) {
            throw new BusinessRuleException("Không được tạo liên kết đặt lại mật khẩu cho tài khoản chủ cửa hàng");
        }
        String link = issueToken(id, 48);
        email.send(u.getEmail(), "[Ánh Huy Bed] Đặt lại mật khẩu",
            "<p>Bấm để đặt lại mật khẩu (hết hạn sau 48 giờ):</p><p><a href='" + link + "'>Đặt lại mật khẩu</a></p>");
        audit.record("STAFF", owner.id(), null, "STAFF_RESET_LINK", "STAFF_USER", String.valueOf(id), null, null, ip);
        return new StaffWithLink(toDto(u), link, email.isConfigured());
    }

    /** Self-service: always answers the same way so it cannot be used to discover which emails are staff. */
    @Transactional
    public void forgotPassword(String rawEmail, String ip) {
        if (rawEmail == null || rawEmail.isBlank()) return;
        staffRepo.findByEmailIgnoreCase(rawEmail.trim()).filter(u -> "ACTIVE".equals(u.getStatus())).ifPresent(u -> {
            String link = issueToken(u.getId(), 1);
            email.send(u.getEmail(), "[Ánh Huy Bed] Đặt lại mật khẩu",
                "<p>Có yêu cầu đặt lại mật khẩu cho tài khoản quản trị của bạn. Liên kết hết hạn sau 1 giờ:</p><p><a href='"
                    + link + "'>Đặt lại mật khẩu</a></p><p>Nếu không phải bạn, hãy bỏ qua email này.</p>");
            audit.record("STAFF", u.getId(), null, "STAFF_FORGOT_PASSWORD", "STAFF_USER", String.valueOf(u.getId()), null, null, ip);
        });
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword, String ip) {
        if (rawToken == null || rawToken.isBlank()) throw new BusinessRuleException("Liên kết không hợp lệ");
        validatePassword(newPassword);
        String hash = jwtService.hashRefreshToken(rawToken.trim());
        Long staffId = jdbc.sql("""
            UPDATE staff_password_tokens SET used_at = now()
            WHERE token_hash = ? AND used_at IS NULL AND expires_at > now() RETURNING staff_user_id""")
            .param(hash).query(Long.class).optional()
            .orElseThrow(() -> new BusinessRuleException("Liên kết đã hết hạn hoặc đã được dùng"));
        StaffUser u = staffRepo.findById(staffId).orElseThrow();
        if (!"ACTIVE".equals(u.getStatus())) throw new BusinessRuleException("Tài khoản đã bị khóa");
        u.setPasswordHash(encoder.encode(newPassword));
        u.setFailedLoginCount(0);
        u.setLockedUntil(null);
        u.setUpdatedAt(Instant.now());
        staffRepo.save(u);
        jdbc.sql("UPDATE refresh_tokens SET revoked_at = now() WHERE actor_type = 'STAFF' AND actor_id = ? AND revoked_at IS NULL").param(staffId).update();
        audit.record("STAFF", staffId, null, "STAFF_PASSWORD_SET", "STAFF_USER", String.valueOf(staffId), null, null, ip);
    }

    @Transactional
    public void changeOwnPassword(AuthPrincipal me, String currentPassword, String newPassword, String ip) {
        if (me == null || me.actorType() != com.anhhuybed.common.security.ActorType.STAFF) {
            throw new com.anhhuybed.common.web.ApiExceptions.ForbiddenException("Chỉ nhân viên quản trị được đổi mật khẩu tại đây");
        }
        StaffUser u = staffRepo.findById(me.id()).orElseThrow();
        if (currentPassword == null || !encoder.matches(currentPassword, u.getPasswordHash())) {
            throw new BusinessRuleException("Mật khẩu hiện tại không đúng");
        }
        validatePassword(newPassword);
        u.setPasswordHash(encoder.encode(newPassword));
        u.setUpdatedAt(Instant.now());
        staffRepo.save(u);
        jdbc.sql("UPDATE refresh_tokens SET revoked_at = now() WHERE actor_type = 'STAFF' AND actor_id = ? AND revoked_at IS NULL").param(me.id()).update();
        audit.record("STAFF", me.id(), null, "STAFF_PASSWORD_CHANGE", "STAFF_USER", String.valueOf(me.id()), null, null, ip);
    }

    /** Owner oversight: every staff login (not the owner's own) is reported to the owner mailbox. */
    public void notifyOwnerOfLogin(String staffEmail, String staffName, String ip) {
        if (staffEmail.equalsIgnoreCase(ownerEmail)) return;
        email.send(ownerEmail, "[Ánh Huy Bed] " + staffName + " vừa đăng nhập Admin",
            "<p>Nhân viên <b>" + EmailSender.escape(staffName) + "</b> (" + EmailSender.escape(staffEmail) + ") vừa đăng nhập lúc "
                + java.time.ZonedDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).format(java.time.format.DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy"))
                + " từ IP " + EmailSender.escape(ip) + ".</p><p>Nếu bạn không cấp phép, hãy khóa tài khoản trong Admin → Nhân viên.</p>");
    }

    static void validatePassword(String pw) {
        if (pw == null || pw.length() < 10 || !pw.matches(".*[A-Za-z].*") || !pw.matches(".*\\d.*")) {
            throw new BusinessRuleException("Mật khẩu cần ít nhất 10 ký tự, gồm cả chữ và số");
        }
    }

    /** Used by bootstrap when the owner account is created without a preset password. */
    public String ownerSetupLink(Long staffId) {
        String link = issueToken(staffId, 72);
        email.send(ownerEmail, "[Ánh Huy Bed] Kích hoạt tài khoản chủ cửa hàng",
            "<p>Tài khoản Admin của bạn đã được tạo. Bấm để đặt mật khẩu (hết hạn sau 72 giờ):</p><p><a href='" + link + "'>Đặt mật khẩu</a></p>");
        return link;
    }

    private String issueToken(Long staffId, int hours) {
        String raw = jwtService.generateOpaqueRefreshToken();
        jdbc.sql("UPDATE staff_password_tokens SET used_at = now() WHERE staff_user_id = ? AND used_at IS NULL").param(staffId).update();
        jdbc.sql("INSERT INTO staff_password_tokens (staff_user_id, token_hash, expires_at) VALUES (?,?,?)")
            .params(staffId, jwtService.hashRefreshToken(raw), java.sql.Timestamp.from(Instant.now().plus(hours, ChronoUnit.HOURS))).update();
        return adminUrl + "/reset-password?token=" + raw;
    }

    private void assignRole(Long staffId, String roleCode, Long branchId, boolean isNew) {
        String code = roleCode == null ? "" : roleCode.trim().toUpperCase(Locale.ROOT);
        Long roleId = jdbc.sql("SELECT id FROM roles WHERE code = ?").param(code).query(Long.class).optional()
            .orElseThrow(() -> new BusinessRuleException("Vai trò không hợp lệ: " + roleCode));
        if (!"SUPER_ADMIN".equals(code) && branchId == null) {
            throw new BusinessRuleException("Nhân viên phải được gán vào một chi nhánh");
        }
        if (branchId != null && jdbc.sql("SELECT count(*) FROM branches WHERE id = ?").param(branchId).query(Long.class).single() == 0) {
            throw new BusinessRuleException("Chi nhánh không tồn tại");
        }
        if (!isNew) jdbc.sql("DELETE FROM staff_user_roles WHERE staff_user_id = ?").param(staffId).update();
        jdbc.sql("INSERT INTO staff_user_roles (staff_user_id, role_id, branch_id) VALUES (?,?,?)").params(staffId, roleId, branchId).update();
    }

    private static String normalizeEmail(String e) {
        String m = e == null ? "" : e.trim().toLowerCase(Locale.ROOT);
        if (!m.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") || m.length() > 160) throw new BusinessRuleException("Email không hợp lệ");
        return m;
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
