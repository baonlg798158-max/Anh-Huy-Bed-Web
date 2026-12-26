package com.anhhuybed.common.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Collection;
import java.util.Date;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private final SecretKey secretKey;
    private final long accessTtlSeconds;
    private final long refreshTtlSeconds;
    private final SecureRandom secureRandom = new SecureRandom();

    public JwtService(
        @Value("${app.security.jwt-secret}") String secret,
        @Value("${app.security.access-ttl-seconds:900}") long accessTtlSeconds,
        @Value("${app.security.refresh-ttl-seconds:1209600}") long refreshTtlSeconds
    ) {
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            keyBytes = sha256Bytes(secret);
        }
        this.secretKey = Keys.hmacShaKeyFor(keyBytes);
        this.accessTtlSeconds = accessTtlSeconds;
        this.refreshTtlSeconds = refreshTtlSeconds;
    }

    public String createAccessToken(AuthPrincipal principal) {
        Instant now = Instant.now();
        Instant exp = now.plusSeconds(accessTtlSeconds);
        return Jwts.builder()
            .subject(String.valueOf(principal.id()))
            .claim("actorType", principal.actorType().name())
            .claim("email", principal.email())
            .claim("fullName", principal.fullName())
            .claim("roles", principal.roles())
            .claim("permissions", principal.permissions())
            .claim("branchIds", principal.branchIds())
            .issuedAt(Date.from(now))
            .expiration(Date.from(exp))
            .signWith(secretKey)
            .compact();
    }

    public AuthPrincipal parseAccessToken(String token) {
        Claims claims = Jwts.parser()
            .verifyWith(secretKey)
            .build()
            .parseSignedClaims(token)
            .getPayload();

        Long id = Long.valueOf(claims.getSubject());
        ActorType actorType = ActorType.valueOf(claims.get("actorType", String.class));
        String email = claims.get("email", String.class);
        String fullName = claims.get("fullName", String.class);
        Set<String> roles = toStringSet(claims.get("roles"));
        Set<String> permissions = toStringSet(claims.get("permissions"));
        Set<Long> branchIds = toLongSet(claims.get("branchIds"));

        return new AuthPrincipal(id, actorType, email, fullName, roles, permissions, branchIds);
    }

    public String generateOpaqueRefreshToken() {
        byte[] bytes = new byte[48];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String hashRefreshToken(String rawToken) {
        return HexFormat.of().formatHex(sha256Bytes(rawToken));
    }

    public long getAccessTtlSeconds() {
        return accessTtlSeconds;
    }

    public long getRefreshTtlSeconds() {
        return refreshTtlSeconds;
    }

    private static byte[] sha256Bytes(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return md.digest(input.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    private static Set<String> toStringSet(Object raw) {
        Set<String> result = new HashSet<>();
        if (raw instanceof Collection<?> col) {
            for (Object item : col) {
                if (item != null) {
                    result.add(String.valueOf(item));
                }
            }
        }
        return result;
    }

    private static Set<Long> toLongSet(Object raw) {
        Set<Long> result = new HashSet<>();
        if (raw instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Number n) {
                    result.add(n.longValue());
                } else if (item != null) {
                    result.add(Long.valueOf(String.valueOf(item)));
                }
            }
        }
        return result;
    }
}
