package com.secondbrain.service;

import com.secondbrain.dto.AuthResponse;
import com.secondbrain.model.EmailVerification;
import com.secondbrain.model.Role;
import com.secondbrain.model.User;
import com.secondbrain.repository.EmailVerificationRepository;
import com.secondbrain.repository.UserRepository;
import com.secondbrain.security.JwtUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OtpServiceTest {

    @Mock
    private EmailVerificationRepository emailVerificationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private EmailService emailService;
    @Mock
    private JwtUtils jwtUtils;

    private PasswordEncoder passwordEncoder;
    private OtpService otpService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        otpService = new OtpService(
                emailVerificationRepository,
                userRepository,
                passwordEncoder,
                emailService,
                jwtUtils
        );
    }

    @Test
    void requestOtp_duplicateEmail_throwsConflict() {
        User existing = new User("abhi", "hashed-pw", Role.ROLE_USER);
        existing.setEmail("user@example.com");
        when(userRepository.findByEmailIgnoreCase("user@example.com")).thenReturn(Optional.of(existing));

        assertThrows(OtpService.ConflictException.class,
                () -> otpService.requestOtp("  User@Example.com "));

        verify(emailService, never()).sendOtpEmail(any(), any());
    }

    @Test
    void getSignupStatus_verifiedPendingPassword_returnsTokenWithoutRequiringOtp() {
        when(userRepository.findByEmailIgnoreCase("student@college.edu")).thenReturn(Optional.empty());
        EmailVerification verified = new EmailVerification();
        verified.setEmailNormalized("student@college.edu");
        verified.setVerifiedAt(Instant.now().minusSeconds(15));
        verified.setExpiresAt(Instant.now().plusSeconds(400));
        when(emailVerificationRepository.findByEmailNormalized("student@college.edu"))
                .thenReturn(Optional.of(verified));
        when(jwtUtils.generateEmailVerificationToken("student@college.edu")).thenReturn("fresh-verif-jwt");

        java.util.Map<String, Object> status = otpService.getSignupStatus("Student@College.edu");

        assertEquals("VERIFIED_PENDING_PASSWORD", status.get("status"));
        assertEquals("fresh-verif-jwt", status.get("verificationToken"));
        assertEquals("student@college.edu", status.get("email"));
    }

    @Test
    void verifyOtp_expiredOtp_throwsBadRequest() {
        EmailVerification expired = new EmailVerification();
        expired.setEmailNormalized("student@college.edu");
        expired.setOtpHash(passwordEncoder.encode("123456"));
        expired.setCreatedAt(Instant.now().minusSeconds(700));
        expired.setExpiresAt(Instant.now().minusSeconds(60));
        expired.setAttempts(0);

        when(emailVerificationRepository.findByEmailNormalized("student@college.edu"))
                .thenReturn(Optional.of(expired));

        OtpService.BadRequestException ex = assertThrows(
                OtpService.BadRequestException.class,
                () -> otpService.verifyOtp("student@college.edu", "123456")
        );
        assertTrue(ex.getMessage().toLowerCase().contains("expired"));
    }

    @Test
    void verifyOtp_wrongOtpLocksOutOnFifthAttempt() {
        EmailVerification record = new EmailVerification();
        record.setEmailNormalized("student@college.edu");
        record.setOtpHash(passwordEncoder.encode("654321"));
        record.setCreatedAt(Instant.now().minusSeconds(30));
        record.setExpiresAt(Instant.now().plusSeconds(500));
        record.setAttempts(4);

        when(emailVerificationRepository.findByEmailNormalized("student@college.edu"))
                .thenReturn(Optional.of(record));

        assertThrows(OtpService.TooManyAttemptsException.class,
                () -> otpService.verifyOtp("student@college.edu", "111111"));

        assertEquals(5, record.getAttempts());
        verify(emailVerificationRepository).save(record);
    }

    @Test
    void registerWithVerifiedEmail_happyPath_createsVerifiedUserAndConsumesOtp() {
        when(jwtUtils.extractVerifiedEmail("verif-jwt")).thenReturn("student@college.edu");
        when(userRepository.existsByEmailIgnoreCase("student@college.edu")).thenReturn(false);
        when(userRepository.existsByUsername("abhi")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });
        when(jwtUtils.generateToken(42L, "abhi", Role.ROLE_USER.name())).thenReturn("login-jwt");

        AuthResponse response = otpService.registerWithVerifiedEmail("verif-jwt", " Abhi ", "StrongPass1!");

        assertEquals("login-jwt", response.getToken());
        assertNotNull(response.getUser());
        assertEquals("abhi", response.getUser().getUsername());
        assertEquals("student@college.edu", response.getUser().getEmail());
        assertTrue(response.getUser().isEmailVerified());

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        assertTrue(passwordEncoder.matches("StrongPass1!", userCaptor.getValue().getPasswordHash()));
        verify(emailVerificationRepository).deleteByEmailNormalized("student@college.edu");
    }

    @Test
    void registerWithVerifiedEmail_withoutUsername_autoGeneratesUsernameAndMarksProfileIncomplete() {
        when(jwtUtils.extractVerifiedEmail("verif-jwt")).thenReturn("student@college.edu");
        when(userRepository.existsByEmailIgnoreCase("student@college.edu")).thenReturn(false);
        when(userRepository.existsByUsername(anyString())).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(43L);
            return u;
        });
        when(jwtUtils.generateToken(eq(43L), anyString(), eq(Role.ROLE_USER.name()))).thenReturn("login-jwt");

        AuthResponse response = otpService.registerWithVerifiedEmail("verif-jwt", null, "StrongPass1!");

        assertEquals("login-jwt", response.getToken());
        assertNotNull(response.getUser());
        assertTrue(response.getUser().getUsername().startsWith("student_"));
        assertFalse(response.getUser().isProfileCompleted());
        assertTrue(response.getUser().isEmailVerified());
        verify(emailVerificationRepository).deleteByEmailNormalized("student@college.edu");
    }
}
