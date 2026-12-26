package com.anhhuybed.modules.auth.api;

import com.anhhuybed.common.security.AuthPrincipal;
import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.auth.application.AdminAuthService;
import com.anhhuybed.modules.auth.application.AdminAuthService.AuthResult;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth/admin")
public class AdminAuthController {

    private static final String REFRESH_COOKIE_NAME = "anhhuy_admin_rt";

    private final AdminAuthService authService;
    private final com.anhhuybed.modules.auth.application.StaffAdminService staffAdminService;

    public AdminAuthController(AdminAuthService authService,
        com.anhhuybed.modules.auth.application.StaffAdminService staffAdminService) {
        this.authService = authService;
        this.staffAdminService = staffAdminService;
    }

    public record LoginRequest(
        @NotBlank @jakarta.validation.constraints.Size(max = 160) String email,
        @NotBlank String password
    ) {}

    public record AuthTokenResponse(
        String accessToken,
        long expiresInSeconds,
        AuthPrincipal user
    ) {}

    @PostMapping("/login")
    public ApiResponse<AuthTokenResponse> login(
        @Valid @RequestBody LoginRequest request,
        HttpServletRequest httpReq,
        HttpServletResponse httpRes
    ) {
        AuthResult result = authService.login(request.email(), request.password(), httpReq.getRemoteAddr());
        setRefreshCookie(httpRes, result.refreshToken(), 1209600);
        staffAdminService.notifyOwnerOfLogin(result.user().email(), result.user().fullName(), httpReq.getRemoteAddr());
        return ApiResponse.ok(new AuthTokenResponse(result.accessToken(), result.expiresInSeconds(), result.user()));
    }

    @PostMapping("/refresh")
    public ApiResponse<AuthTokenResponse> refresh(HttpServletRequest httpReq, HttpServletResponse httpRes) {
        String rawRefresh = extractCookie(httpReq, REFRESH_COOKIE_NAME);
        AuthResult result = authService.refresh(rawRefresh);
        setRefreshCookie(httpRes, result.refreshToken(), 1209600);
        return ApiResponse.ok(new AuthTokenResponse(result.accessToken(), result.expiresInSeconds(), result.user()));
    }

    @PostMapping("/logout")
    public ApiResponse<String> logout(HttpServletRequest httpReq, HttpServletResponse httpRes) {
        String rawRefresh = extractCookie(httpReq, REFRESH_COOKIE_NAME);
        authService.logout(rawRefresh);
        setRefreshCookie(httpRes, "", 0);
        return ApiResponse.ok("Đăng xuất thành công");
    }

    @GetMapping("/me")
    public ApiResponse<AuthPrincipal> me(@AuthenticationPrincipal AuthPrincipal principal) {
        return ApiResponse.ok(principal);
    }

    // Secure cookie whenever the API is served over https (prod behind Caddy); plain http stays usable on the laptop.
    private static final boolean SECURE_COOKIE =
        String.valueOf(System.getenv("API_PUBLIC_URL")).startsWith("https://")
            || "true".equalsIgnoreCase(System.getenv("COOKIE_SECURE"));

    private static void setRefreshCookie(HttpServletResponse response, String value, long maxAgeSeconds) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, value)
            .httpOnly(true)
            .secure(SECURE_COOKIE)
            .sameSite("Lax")
            .path("/api/v1/auth/admin")
            .maxAge(maxAgeSeconds)
            .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private static String extractCookie(HttpServletRequest request, String name) {
        if (request.getCookies() == null) {
            return null;
        }
        for (Cookie cookie : request.getCookies()) {
            if (name.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}
