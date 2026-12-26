package com.anhhuybed.modules.crm.api;

import com.anhhuybed.common.web.ApiResponse;
import com.anhhuybed.modules.crm.application.CustomerAuthService;
import com.anhhuybed.modules.crm.application.CustomerAuthService.AuthResult;
import com.anhhuybed.modules.crm.application.CustomerDtos.AuthTokenResponse;
import com.anhhuybed.modules.crm.application.CustomerDtos.LoginRequest;
import com.anhhuybed.modules.crm.application.CustomerDtos.RegisterRequest;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth/customers")
public class CustomerAuthController {

    private static final String REFRESH_COOKIE_NAME = "anhhuy_customer_rt";

    private final CustomerAuthService authService;

    public CustomerAuthController(CustomerAuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AuthTokenResponse> register(
        @Valid @RequestBody RegisterRequest request,
        HttpServletResponse httpRes
    ) {
        AuthResult result = authService.register(request);
        setRefreshCookie(httpRes, result.refreshToken(), 1209600);
        return ApiResponse.ok(new AuthTokenResponse(result.accessToken(), result.expiresInSeconds(), result.user()));
    }

    @PostMapping("/login")
    public ApiResponse<AuthTokenResponse> login(
        @Valid @RequestBody LoginRequest request,
        HttpServletResponse httpRes
    ) {
        AuthResult result = authService.login(request.email(), request.password());
        setRefreshCookie(httpRes, result.refreshToken(), 1209600);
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

    // Secure cookie whenever the API is served over https (prod behind Caddy); plain http stays usable on the laptop.
    private static final boolean SECURE_COOKIE =
        String.valueOf(System.getenv("API_PUBLIC_URL")).startsWith("https://")
            || "true".equalsIgnoreCase(System.getenv("COOKIE_SECURE"));

    private static void setRefreshCookie(HttpServletResponse response, String value, long maxAgeSeconds) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, value)
            .httpOnly(true)
            .secure(SECURE_COOKIE)
            .sameSite("Lax")
            .path("/api/v1/auth/customers")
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
