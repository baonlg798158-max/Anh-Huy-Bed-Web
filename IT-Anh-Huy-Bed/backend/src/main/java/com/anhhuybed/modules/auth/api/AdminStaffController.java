package com.anhhuybed.modules.auth.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.auth.application.StaffAdminService;
import com.anhhuybed.modules.auth.application.StaffAdminService.RoleOption;
import com.anhhuybed.modules.auth.application.StaffAdminService.Staff;
import com.anhhuybed.modules.auth.application.StaffAdminService.StaffRequest;
import com.anhhuybed.modules.auth.application.StaffAdminService.StaffWithLink;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AdminStaffController {

    private final StaffAdminService staff;

    public AdminStaffController(StaffAdminService staff) {
        this.staff = staff;
    }

    public record ForgotRequest(String email) {}
    public record ResetRequest(String token, String newPassword) {}
    public record ChangePasswordRequest(String currentPassword, String newPassword) {}
    public record SetPasswordRequest(String newPassword) {}

    @GetMapping("/admin/staff")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<List<Staff>> list() {
        return ApiResponse.ok(staff.list());
    }

    @GetMapping("/admin/roles")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<List<RoleOption>> roles() {
        return ApiResponse.ok(staff.roles());
    }

    @PostMapping("/admin/staff")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<StaffWithLink> create(@AuthenticationPrincipal AuthPrincipal p, @RequestBody StaffRequest body, HttpServletRequest req) {
        return ApiResponse.ok(staff.create(p, body, req.getRemoteAddr()));
    }

    @PutMapping("/admin/staff/{id}")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<Staff> update(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody StaffRequest body, HttpServletRequest req) {
        return ApiResponse.ok(staff.update(p, id, body, req.getRemoteAddr()));
    }

    @PostMapping("/admin/staff/{id}/password")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<Staff> setPassword(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, @RequestBody SetPasswordRequest body, HttpServletRequest req) {
        return ApiResponse.ok(staff.setPassword(p, id, body.newPassword(), req.getRemoteAddr()));
    }

    @PostMapping("/admin/staff/{id}/reset-link")
    @PreAuthorize("hasAuthority('SETTINGS_WRITE')")
    public ApiResponse<StaffWithLink> resetLink(@AuthenticationPrincipal AuthPrincipal p, @PathVariable Long id, HttpServletRequest req) {
        return ApiResponse.ok(staff.resetLink(p, id, req.getRemoteAddr()));
    }

    @PostMapping("/auth/admin/change-password")
    public ApiResponse<String> changePassword(@AuthenticationPrincipal AuthPrincipal p, @RequestBody ChangePasswordRequest body, HttpServletRequest req) {
        staff.changeOwnPassword(p, body.currentPassword(), body.newPassword(), req.getRemoteAddr());
        return ApiResponse.ok("Đã đổi mật khẩu");
    }

    @PostMapping("/auth/admin/forgot-password")
    public ApiResponse<String> forgot(@RequestBody ForgotRequest body, HttpServletRequest req) {
        staff.forgotPassword(body.email(), req.getRemoteAddr());
        return ApiResponse.ok("Nếu email thuộc tài khoản nhân viên, liên kết đặt lại mật khẩu đã được gửi");
    }

    @PostMapping("/auth/admin/reset-password")
    public ApiResponse<String> reset(@RequestBody ResetRequest body, HttpServletRequest req) {
        staff.resetPassword(body.token(), body.newPassword(), req.getRemoteAddr());
        return ApiResponse.ok("Đã đặt mật khẩu mới, hãy đăng nhập lại");
    }
}
