package com.secondbrain.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Date;

@Component
public class JwtUtils {
    private static final Logger logger = LoggerFactory.getLogger(JwtUtils.class);

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Value("${app.jwt.expiration-ms:604800000}")
    private long jwtExpirationMs;

    private SecretKey getSigningKey() {
        byte[] keyBytes = Decoders.BASE64.decode(jwtSecret);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateToken(Authentication authentication) {
        UserPrincipal userPrincipal = (UserPrincipal) authentication.getPrincipal();
        return generateToken(userPrincipal.getId(), userPrincipal.getUsername(), userPrincipal.getRole().name());
    }

    public String generateToken(Long userId, String username, String role) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + jwtExpirationMs);

        return Jwts.builder()
                .subject(username)
                .claim("userId", userId)
                .claim("role", role)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(getSigningKey(), Jwts.SIG.HS256)
                .compact();
    }

    public String getUsernameFromToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
        return claims.getSubject();
    }

    public Long getUserIdFromToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
        return claims.get("userId", Long.class);
    }

    private static final long EMAIL_VERIFICATION_EXPIRATION_MS = 15 * 60 * 1000L; // 15 minutes
    public static final String PURPOSE_EMAIL_VERIFICATION = "EMAIL_VERIFICATION";

    public String generateEmailVerificationToken(String emailNormalized) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + EMAIL_VERIFICATION_EXPIRATION_MS);

        return Jwts.builder()
                .subject(emailNormalized)
                .claim("purpose", PURPOSE_EMAIL_VERIFICATION)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(getSigningKey(), Jwts.SIG.HS256)
                .compact();
    }

    public String extractVerifiedEmail(String verificationToken) {
        Claims claims = Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(verificationToken)
                .getPayload();
        String purpose = claims.get("purpose", String.class);
        if (!PURPOSE_EMAIL_VERIFICATION.equals(purpose)) {
            throw new IllegalArgumentException("Invalid verification token purpose");
        }
        String email = claims.getSubject();
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Verification token missing email subject");
        }
        return email;
    }

    public boolean validateToken(String authToken) {
        try {
            Claims claims = Jwts.parser().verifyWith(getSigningKey()).build().parseSignedClaims(authToken).getPayload();
            if (PURPOSE_EMAIL_VERIFICATION.equals(claims.get("purpose", String.class))) {
                return false;
            }
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            logger.error("Invalid JWT token: {}", e.getMessage());
        }
        return false;
    }
}
