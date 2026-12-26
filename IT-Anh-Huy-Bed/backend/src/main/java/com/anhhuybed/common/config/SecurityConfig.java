package com.anhhuybed.common.config;

import com.anhhuybed.common.security.JwtAuthenticationFilter;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.security.web.util.matcher.NegatedRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Value("${app.cors.allowed-origins}")
    private String allowedOrigins;

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    /** Trang Swagger (chỉ bật ở dev) cần chạy script của nó nên có CSP riêng, vẫn cấm nhúng iframe. */
    private static final RequestMatcher SWAGGER = new OrRequestMatcher(
        new AntPathRequestMatcher("/swagger-ui/**"), new AntPathRequestMatcher("/swagger-ui.html"), new AntPathRequestMatcher("/v3/api-docs/**"));

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        // Stateless Bearer JWT API + HttpOnly SameSite=Lax refresh cookie
        http
            .cors(Customizer.withDefaults())
            // Chống clickjacking + XSS: API chỉ trả JSON/ảnh, không trang nào được nhúng nó vào iframe,
            // và nếu trình duyệt lỡ mở một phản hồi như trang web thì cũng không chạy được script nào.
            .headers(h -> h
                .frameOptions(f -> f.deny())
                .contentTypeOptions(Customizer.withDefaults())
                .referrerPolicy(r -> r.policy(ReferrerPolicy.NO_REFERRER))
                .addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(new NegatedRequestMatcher(SWAGGER),
                    new StaticHeadersWriter("Content-Security-Policy",
                        "default-src 'none'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")))
                .addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(SWAGGER,
                    new StaticHeadersWriter("Content-Security-Policy", "frame-ancestors 'none'; object-src 'none'; base-uri 'self'")))
            )
            .csrf(AbstractHttpConfigurer::disable)
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(eh -> eh
                .authenticationEntryPoint((req, res, ex) -> {
                    res.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    res.setCharacterEncoding("UTF-8");
                    res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
                    res.getWriter().write("{\"status\":401,\"detail\":\"Chưa xác thực hoặc token không hợp lệ\"}");
                })
                .accessDeniedHandler((req, res, ex) -> {
                    res.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    res.setCharacterEncoding("UTF-8");
                    res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
                    res.getWriter().write("{\"status\":403,\"detail\":\"Bạn không có quyền truy cập tài nguyên này\"}");
                })
            )
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health", "/api/v1/health").permitAll()
                .requestMatchers(HttpMethod.GET, "/media/**").permitAll()
                .requestMatchers("/swagger-ui/**", "/v3/api-docs/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/categories/**", "/api/v1/products/**", "/api/v1/orders/lookup", "/api/v1/orders/payment", "/api/v1/payment/options", "/api/v1/warranties/lookup", "/api/v1/store-info", "/api/v1/vouchers").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/orders", "/api/v1/quotes").permitAll()
                .requestMatchers(HttpMethod.POST,
                    "/api/v1/auth/admin/login",
                    "/api/v1/auth/admin/refresh",
                    "/api/v1/auth/admin/logout",
                    "/api/v1/auth/admin/forgot-password",
                    "/api/v1/auth/admin/reset-password",
                    "/api/v1/auth/customers/register",
                    "/api/v1/auth/customers/login",
                    "/api/v1/auth/customers/refresh",
                    "/api/v1/auth/customers/logout"
                ).permitAll()
                .requestMatchers("/api/v1/webhooks/**").permitAll()
                // Chat trên web: khách vãng lai dùng mã bí mật của cuộc trò chuyện; khách đăng nhập được nhận ra qua JWT nếu có.
                .requestMatchers("/api/v1/chat/**").permitAll()
                .requestMatchers("/api/v1/me/**").hasRole("CUSTOMER")
                .requestMatchers("/api/v1/admin/**", "/api/v1/auth/admin/me", "/api/v1/auth/admin/change-password").hasRole("STAFF")
                .anyRequest().authenticated()
            )
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .toList();
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Idempotency-Key", "X-CSRF-Token"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}
