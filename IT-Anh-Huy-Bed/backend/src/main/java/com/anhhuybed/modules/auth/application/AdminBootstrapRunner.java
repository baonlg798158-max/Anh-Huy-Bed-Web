package com.anhhuybed.modules.auth.application;

import com.anhhuybed.modules.auth.domain.Permission;
import com.anhhuybed.modules.auth.domain.Role;
import com.anhhuybed.modules.auth.domain.StaffUser;
import com.anhhuybed.modules.auth.infrastructure.PermissionRepository;
import com.anhhuybed.modules.auth.infrastructure.RoleRepository;
import com.anhhuybed.modules.auth.infrastructure.StaffUserRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AdminBootstrapRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapRunner.class);

    private static final List<String[]> SYSTEM_PERMISSIONS = List.of(
            new String[] { "CATALOG_READ", "catalog", "Xem danh mục, sản phẩm, SKU" },
            new String[] { "CATALOG_WRITE", "catalog", "Tạo/sửa/xóa danh mục, sản phẩm, SKU, ảnh" },
            new String[] { "INVENTORY_READ", "inventory", "Xem chi nhánh, kho, tồn kho và lịch sử movement" },
            new String[] { "INVENTORY_WRITE", "inventory", "Ghi nhận nhập/xuất/điều chỉnh tồn kho" },
            new String[] { "ORDER_READ", "order", "Xem danh sách và chi tiết đơn hàng" },
            new String[] { "ORDER_WRITE", "order", "Cập nhật trạng thái đơn hàng" },
            new String[] { "FULFILLMENT_WRITE", "fulfillment", "Soạn hàng, đóng gói, bàn giao vận đơn" },
            new String[] { "CUSTOMER_READ", "crm", "Xem danh sách, hồ sơ và lịch sử mua của khách hàng" },
            new String[] { "CUSTOMER_WRITE", "crm", "Quản lý nhóm khách hàng và cập nhật hồ sơ khách" },
            new String[] { "AUDIT_READ", "auth", "Xem nhật ký thao tác quản trị" },
            new String[] { "SETTINGS_WRITE", "settings", "Quản trị phân quyền và cấu hình hệ thống" },
            new String[] { "PROMOTION_WRITE", "promotion", "Tạo/sửa chương trình khuyến mại" },
            new String[] { "FINANCE_READ", "finance", "Xem sổ quỹ, báo cáo doanh thu và lợi nhuận" },
            new String[] { "FINANCE_WRITE", "finance", "Lập phiếu thu/chi trong sổ quỹ" });

    private static final Map<String, List<String>> ROLE_PERMISSION_MAP = Map.of(
            "SUPER_ADMIN", List.of(
                    "CATALOG_READ", "CATALOG_WRITE", "INVENTORY_READ", "INVENTORY_WRITE",
                    "ORDER_READ", "ORDER_WRITE", "FULFILLMENT_WRITE",
                    "CUSTOMER_READ", "CUSTOMER_WRITE", "AUDIT_READ", "SETTINGS_WRITE", "PROMOTION_WRITE",
                    "FINANCE_READ", "FINANCE_WRITE"),
            "BRANCH_MANAGER", List.of(
                    "CATALOG_READ", "CATALOG_WRITE", "INVENTORY_READ", "INVENTORY_WRITE",
                    "ORDER_READ", "ORDER_WRITE", "FULFILLMENT_WRITE", "CUSTOMER_READ", "CUSTOMER_WRITE", "PROMOTION_WRITE",
                    "FINANCE_READ"),
            "WAREHOUSE_STAFF", List.of(
                    "CATALOG_READ", "INVENTORY_READ", "INVENTORY_WRITE", "ORDER_READ", "FULFILLMENT_WRITE"),
            "SALES_STAFF", List.of(
                    "CATALOG_READ", "INVENTORY_READ", "ORDER_READ", "ORDER_WRITE", "FULFILLMENT_WRITE",
                    "CUSTOMER_READ", "CUSTOMER_WRITE"));

    private static final Map<String, String[]> ROLE_LABELS = Map.of(
            "SUPER_ADMIN", new String[] { "Chủ cửa hàng", "Toàn quyền, cấp tài khoản nhân viên" },
            "BRANCH_MANAGER", new String[] { "Quản lý", "Quản lý đơn, kho, sản phẩm, khuyến mại trong chi nhánh" },
            "WAREHOUSE_STAFF", new String[] { "Nhân viên kho", "Nhập/xuất kho, đóng gói, giao vận" },
            "SALES_STAFF", new String[] { "Nhân viên bán hàng", "Trả lời tin nhắn, xử lý đơn, đóng gói, vận chuyển, chăm sóc khách hàng" });

    private final PermissionRepository permissionRepository;
    private final RoleRepository roleRepository;
    private final StaffUserRepository staffUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final Environment environment;

    @Value("${app.owner-email}")
    private String ownerEmail;

    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.jdbc.core.simple.JdbcClient jdbc;

    @org.springframework.beans.factory.annotation.Autowired
    private StaffAdminService staffAdminService;

    @Value("${BOOTSTRAP_ADMIN_EMAIL:}")
    private String bootstrapEmail;

    @Value("${BOOTSTRAP_ADMIN_PASSWORD:}")
    private String bootstrapPassword;

    public AdminBootstrapRunner(
            PermissionRepository permissionRepository,
            RoleRepository roleRepository,
            StaffUserRepository staffUserRepository,
            PasswordEncoder passwordEncoder,
            Environment environment) {
        this.permissionRepository = permissionRepository;
        this.roleRepository = roleRepository;
        this.staffUserRepository = staffUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.environment = environment;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        // 1. Seed system permissions
        for (String[] def : SYSTEM_PERMISSIONS) {
            permissionRepository.findByCode(def[0]).orElseGet(() -> {
                Permission p = new Permission();
                p.setCode(def[0]);
                p.setModule(def[1]);
                p.setDescription(def[2]);
                return permissionRepository.save(p);
            });
        }

        // 2. Ensure roles exist & attach permissions
        ROLE_PERMISSION_MAP.forEach((roleCode, permCodes) -> {
            Role role = roleRepository.findByCode(roleCode).orElseGet(() -> {
                Role r = new Role();
                r.setCode(roleCode);
                r.setName(ROLE_LABELS.get(roleCode)[0]);
                r.setDescription(ROLE_LABELS.get(roleCode)[1]);
                r.setSystemRole(true);
                return roleRepository.save(r);
            });
            if (role.getName().equals(roleCode) || role.isSystemRole()) {
                role.setName(ROLE_LABELS.get(roleCode)[0]);
                role.setDescription(ROLE_LABELS.get(roleCode)[1]);
            }
            Set<Permission> perms = new HashSet<>(role.getPermissions());
            for (String code : permCodes) {
                permissionRepository.findByCode(code).ifPresent(perms::add);
            }
            role.setPermissions(perms);
            roleRepository.save(role);
        });

        // 3. One branch + one warehouse must exist (the shop has a single warehouse).
        if (jdbc.sql("SELECT count(*) FROM branches").query(Long.class).single() == 0) {
            jdbc.sql("INSERT INTO branches (code, name, is_default) VALUES ('MAIN', 'Cửa hàng chính', TRUE)").update();
        }
        if (jdbc.sql("SELECT count(*) FROM warehouses").query(Long.class).single() == 0) {
            jdbc.sql("INSERT INTO warehouses (branch_id, code, name) SELECT id, 'KHO-CHINH', 'Kho chính' FROM branches ORDER BY is_default DESC, id LIMIT 1").update();
        }

        // 4. Owner account (SUPER_ADMIN). Without a preset password the owner gets a one-time setup link.
        boolean isDev = List.of(environment.getActiveProfiles()).contains("dev");
        String email = !bootstrapEmail.isBlank() ? bootstrapEmail.trim() : ownerEmail.trim();
        String password = !bootstrapPassword.isBlank() ? bootstrapPassword : (isDev ? "Anhhuy2026" : "");
        if (email.isBlank()) {
            return;
        }

        boolean[] created = { false };
        StaffUser admin = staffUserRepository.findByEmailIgnoreCase(email).orElseGet(() -> {
            StaffUser u = new StaffUser();
            u.setEmail(email.toLowerCase(java.util.Locale.ROOT));
            u.setFullName("Chủ cửa hàng Ánh Huy Bed");
            u.setStaffCode(staffAdminService.nextStaffCode());
            u.setPasswordHash(passwordEncoder.encode(password.isBlank() ? java.util.UUID.randomUUID().toString() + java.util.UUID.randomUUID() : password));
            u.setStatus("ACTIVE");
            created[0] = true;
            log.info("Bootstrapped owner SUPER_ADMIN account for {}", email);
            return staffUserRepository.save(u);
        });

        roleRepository.findByCode("SUPER_ADMIN")
            .ifPresent(role -> staffUserRepository.assignRole(admin.getId(), role.getId(), null));

        if (created[0] && password.isBlank()) {
            String link = staffAdminService.ownerSetupLink(admin.getId());
            log.warn("\n\n=== ĐẶT MẬT KHẨU CHỦ CỬA HÀNG (dùng 1 lần, 72 giờ) ===\n{}\n===\n", link);
        }
    }
}
