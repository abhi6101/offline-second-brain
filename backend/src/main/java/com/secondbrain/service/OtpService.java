package com.secondbrain.service;

import com.secondbrain.dto.AuthResponse;
import com.secondbrain.dto.UserDto;
import com.secondbrain.model.EmailVerification;
import com.secondbrain.model.Role;
import com.secondbrain.model.User;
import com.secondbrain.repository.EmailVerificationRepository;
import com.secondbrain.repository.UserRepository;
import com.secondbrain.security.JwtUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class OtpService {

    public static final int OTP_TTL_MINUTES = 10;
    public static final int RESEND_COOLDOWN_SECONDS = 60;
    public static final int MAX_ATTEMPTS = 5;

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final EmailVerificationRepository emailVerificationRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final JwtUtils jwtUtils;

    public OtpService(EmailVerificationRepository emailVerificationRepository,
                      UserRepository userRepository,
                      PasswordEncoder passwordEncoder,
                      EmailService emailService,
                      JwtUtils jwtUtils) {
        this.emailVerificationRepository = emailVerificationRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.emailService = emailService;
        this.jwtUtils = jwtUtils;
    }

    public String normalizeEmail(String rawEmail) {
        return rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
    }

    @Transactional(readOnly = true)
    public java.util.Map<String, Object> getSignupStatus(String rawEmail) {
        String emailNormalized = normalizeEmail(rawEmail);
        if (emailNormalized.isEmpty() || !EMAIL_PATTERN.matcher(emailNormalized).matches()) {
            throw new BadRequestException("Please enter a valid email address.");
        }

        User existingUser = userRepository.findByEmailIgnoreCase(emailNormalized).orElse(null);
        if (existingUser != null && existingUser.getPasswordHash() != null && !existingUser.getPasswordHash().isBlank()) {
            return java.util.Map.of(
                "status", "REGISTERED",
                "email", emailNormalized
            );
        }

        Instant now = Instant.now();
        EmailVerification verification = emailVerificationRepository.findByEmailNormalized(emailNormalized).orElse(null);
        if (verification != null && verification.getVerifiedAt() != null
                && verification.getExpiresAt() != null && verification.getExpiresAt().isAfter(now)) {
            String verificationToken = jwtUtils.generateEmailVerificationToken(emailNormalized);
            long expiresAtMs = now.plus(Duration.ofMinutes(15)).toEpochMilli();
            return java.util.Map.of(
                "status", "VERIFIED_PENDING_PASSWORD",
                "email", emailNormalized,
                "verificationToken", verificationToken,
                "expiresAt", expiresAtMs
            );
        }

        if (verification != null && verification.getExpiresAt() != null && verification.getExpiresAt().isAfter(now)) {
            return java.util.Map.of(
                "status", "OTP_PENDING",
                "email", emailNormalized
            );
        }

        return java.util.Map.of(
            "status", "NEW",
            "email", emailNormalized
        );
    }

    @Transactional
    public java.util.Map<String, Object> requestOtp(String rawEmail) {
        String emailNormalized = normalizeEmail(rawEmail);
        if (emailNormalized.isEmpty() || !EMAIL_PATTERN.matcher(emailNormalized).matches()) {
            throw new BadRequestException("Please enter a valid email address.");
        }

        User existingUser = userRepository.findByEmailIgnoreCase(emailNormalized).orElse(null);
        if (existingUser != null && existingUser.getPasswordHash() != null && !existingUser.getPasswordHash().isBlank()) {
            throw new ConflictException("An account with this email is already registered.");
        }

        Instant now = Instant.now();
        EmailVerification existing = emailVerificationRepository.findByEmailNormalized(emailNormalized).orElse(null);
        if (existing != null && existing.getVerifiedAt() != null
                && existing.getExpiresAt() != null && existing.getExpiresAt().isAfter(now)) {
            String verificationToken = jwtUtils.generateEmailVerificationToken(emailNormalized);
            long expiresAtMs = now.plus(Duration.ofMinutes(15)).toEpochMilli();
            return java.util.Map.of(
                "status", "VERIFIED_PENDING_PASSWORD",
                "email", emailNormalized,
                "verificationToken", verificationToken,
                "expiresAt", expiresAtMs,
                "message", "Email already verified. Set your password to finish creating your account."
            );
        }

        if (existing != null && existing.getCreatedAt() != null) {
            long elapsedSeconds = Duration.between(existing.getCreatedAt(), now).getSeconds();
            if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
                long remaining = RESEND_COOLDOWN_SECONDS - Math.max(0, elapsedSeconds);
                throw new CooldownException(
                    "Please wait " + remaining + "s before requesting another OTP.",
                    remaining
                );
            }
        }

        String otp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        String otpHash = passwordEncoder.encode(otp);

        EmailVerification record = existing != null ? existing : new EmailVerification();
        record.setEmailNormalized(emailNormalized);
        record.setOtpHash(otpHash);
        record.setCreatedAt(now);
        record.setExpiresAt(now.plus(Duration.ofMinutes(OTP_TTL_MINUTES)));
        record.setAttempts(0);
        record.setVerifiedAt(null);

        emailVerificationRepository.save(record);
        emailService.sendOtpEmail(emailNormalized, otp);

        return java.util.Map.of(
            "status", "OTP_SENT",
            "message", "Verification code sent. Please check your inbox.",
            "cooldownSeconds", RESEND_COOLDOWN_SECONDS
        );
    }

    @Transactional(noRollbackFor = {BadRequestException.class, TooManyAttemptsException.class})
    public String verifyOtp(String rawEmail, String rawOtp) {
        String emailNormalized = normalizeEmail(rawEmail);
        String otp = rawOtp == null ? "" : rawOtp.trim();

        if (emailNormalized.isEmpty() || !EMAIL_PATTERN.matcher(emailNormalized).matches()) {
            throw new BadRequestException("Please enter a valid email address.");
        }
        if (!otp.matches("^\\d{6}$")) {
            throw new BadRequestException("OTP must be a 6-digit numeric code.");
        }

        EmailVerification record = emailVerificationRepository.findByEmailNormalized(emailNormalized)
                .orElseThrow(() -> new BadRequestException("No verification code found for this email. Please request a new OTP."));

        Instant now = Instant.now();
        if (record.getExpiresAt().isBefore(now)) {
            throw new BadRequestException("Verification code has expired. Please request a new OTP.");
        }

        if (record.getAttempts() >= MAX_ATTEMPTS) {
            throw new TooManyAttemptsException("Too many failed attempts. Please request a new OTP.");
        }

        if (!passwordEncoder.matches(otp, record.getOtpHash())) {
            int nextAttempts = record.getAttempts() + 1;
            record.setAttempts(nextAttempts);
            emailVerificationRepository.save(record);

            if (nextAttempts >= MAX_ATTEMPTS) {
                throw new TooManyAttemptsException("Too many failed attempts. Please request a new OTP.");
            }
            int remaining = MAX_ATTEMPTS - nextAttempts;
            throw new BadRequestException("Invalid verification code. " + remaining + " attempt" + (remaining == 1 ? "" : "s") + " remaining.");
        }

        record.setVerifiedAt(now);
        emailVerificationRepository.save(record);

        return jwtUtils.generateEmailVerificationToken(emailNormalized);
    }

    @Transactional
    public AuthResponse registerWithVerifiedEmail(String verificationToken, String rawUsername, String password) {
        String emailNormalized;
        try {
            emailNormalized = normalizeEmail(jwtUtils.extractVerifiedEmail(verificationToken));
        } catch (Exception ex) {
            throw new BadRequestException("Email verification has expired or is invalid. Please verify your email again.");
        }

        if (password == null || password.length() < 6) {
            throw new BadRequestException("Password must be at least 6 characters.");
        }

        if (userRepository.existsByEmailIgnoreCase(emailNormalized)) {
            throw new ConflictException("An account with this email is already registered.");
        }

        String username;
        boolean hasExplicitUsername = rawUsername != null && !rawUsername.trim().isEmpty();
        if (hasExplicitUsername) {
            username = rawUsername.trim().toLowerCase(Locale.ROOT);
            if (username.length() < 3 || username.length() > 50) {
                throw new BadRequestException("Username must be between 3 and 50 characters.");
            }
            if (userRepository.existsByUsername(username)) {
                throw new ConflictException("Username is already taken.");
            }
        } else {
            username = generateUniqueDefaultUsername(emailNormalized);
        }

        User user = new User(username, passwordEncoder.encode(password), Role.ROLE_USER);
        user.setEmail(emailNormalized);
        user.setEmailVerified(true);
        user.setProfileCompleted(false);
        userRepository.save(user);

        emailVerificationRepository.deleteByEmailNormalized(emailNormalized);

        String token = jwtUtils.generateToken(user.getId(), user.getUsername(), user.getRole().name());
        return new AuthResponse(token, UserDto.fromUser(user));
    }

    private String generateUniqueDefaultUsername(String emailNormalized) {
        String localPart = emailNormalized.contains("@")
                ? emailNormalized.substring(0, emailNormalized.indexOf('@'))
                : emailNormalized;
        String base = localPart.replaceAll("[^a-z0-9_-]", "");
        if (base.length() < 3) {
            base = (base + "user").substring(0, Math.min(8, base.length() + 4));
        }
        if (base.length() > 40) {
            base = base.substring(0, 40);
        }

        for (int attempt = 0; attempt < 10; attempt++) {
            String suffix = Integer.toHexString(0x1000 + SECURE_RANDOM.nextInt(0xEFFF));
            String candidate = base + "_" + suffix;
            if (!userRepository.existsByUsername(candidate)) {
                return candidate;
            }
        }
        return base + "_" + System.currentTimeMillis() % 100000;
    }

    public static class BadRequestException extends RuntimeException {
        public BadRequestException(String message) { super(message); }
    }

    public static class ConflictException extends RuntimeException {
        public ConflictException(String message) { super(message); }
    }

    public static class CooldownException extends RuntimeException {
        private final long retryAfterSeconds;

        public CooldownException(String message, long retryAfterSeconds) {
            super(message);
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public long getRetryAfterSeconds() { return retryAfterSeconds; }
    }

    public static class TooManyAttemptsException extends RuntimeException {
        public TooManyAttemptsException(String message) { super(message); }
    }
}
