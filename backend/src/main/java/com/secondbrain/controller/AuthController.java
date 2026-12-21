package com.secondbrain.controller;

import com.secondbrain.dto.AuthRequest;
import com.secondbrain.dto.AuthResponse;
import com.secondbrain.dto.RegisterRequest;
import com.secondbrain.dto.RequestOtpRequest;
import com.secondbrain.dto.UserDto;
import com.secondbrain.dto.VerifyOtpRequest;
import com.secondbrain.model.Role;
import com.secondbrain.model.User;
import com.secondbrain.repository.UserRepository;
import com.secondbrain.security.JwtUtils;
import com.secondbrain.security.UserPrincipal;
import com.secondbrain.service.EmailService;
import com.secondbrain.service.OtpService;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtils jwtUtils;
    private final OtpService otpService;

    public AuthController(AuthenticationManager authenticationManager,
                          UserRepository userRepository,
                          PasswordEncoder passwordEncoder,
                          JwtUtils jwtUtils,
                          OtpService otpService) {
        this.authenticationManager = authenticationManager;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtils = jwtUtils;
        this.otpService = otpService;
    }

    @GetMapping("/signup-status")
    public ResponseEntity<?> signupStatus(@RequestParam String email) {
        try {
            return ResponseEntity.ok(otpService.getSignupStatus(email));
        } catch (OtpService.BadRequestException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/request-otp")
    public ResponseEntity<?> requestOtp(@Valid @RequestBody RequestOtpRequest request) {
        try {
            return ResponseEntity.ok(otpService.requestOtp(request.getEmail()));
        } catch (OtpService.ConflictException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", ex.getMessage()));
        } catch (OtpService.CooldownException ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of(
                "message", ex.getMessage(),
                "retryAfterSeconds", ex.getRetryAfterSeconds()
            ));
        } catch (OtpService.BadRequestException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (EmailService.MailDeliveryException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "code", "MAIL_SERVICE_UNAVAILABLE",
                "message", ex.getMessage()
            ));
        }
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<?> verifyOtp(@Valid @RequestBody VerifyOtpRequest request) {
        try {
            String verificationToken = otpService.verifyOtp(request.getEmail(), request.getOtp());
            long expiresAt = System.currentTimeMillis() + (15 * 60 * 1000L);
            return ResponseEntity.ok(Map.of(
                "verificationToken", verificationToken,
                "email", otpService.normalizeEmail(request.getEmail()),
                "expiresAt", expiresAt,
                "message", "Email verified successfully."
            ));
        } catch (OtpService.TooManyAttemptsException ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("message", ex.getMessage()));
        } catch (OtpService.BadRequestException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request) {
        try {
            AuthResponse response = otpService.registerWithVerifiedEmail(
                request.getVerificationToken(),
                request.getUsername(),
                request.getPassword()
            );
            return ResponseEntity.ok(response);
        } catch (OtpService.ConflictException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", ex.getMessage()));
        } catch (OtpService.BadRequestException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "message", "An account with this email or username already exists."
            ));
        }
    }

    @PostMapping("/signup")
    public ResponseEntity<?> signup(@Valid @RequestBody AuthRequest request) {
        String username = request.getUsername().toLowerCase().trim();
        if (userRepository.existsByUsername(username)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Username is already taken."));
        }

        User user = new User(username, passwordEncoder.encode(request.getPassword()), Role.ROLE_USER);
        userRepository.save(user);

        String token = jwtUtils.generateToken(user.getId(), user.getUsername(), user.getRole().name());
        UserDto userDto = UserDto.fromUser(user);

        return ResponseEntity.ok(new AuthResponse(token, userDto));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody AuthRequest request) {
        String username = request.getUsername().toLowerCase().trim();

        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(username, request.getPassword())
        );

        UserPrincipal userPrincipal = (UserPrincipal) authentication.getPrincipal();
        if (!userPrincipal.isEnabled()) {
            return ResponseEntity.status(403).body(Map.of("message", "Account is disabled. Please contact administrator."));
        }

        String token = jwtUtils.generateToken(authentication);
        UserDto userDto = userRepository.findById(userPrincipal.getId())
                .map(UserDto::fromUser)
                .orElse(new UserDto(userPrincipal.getId(), userPrincipal.getUsername(), userPrincipal.getRole(), userPrincipal.isEnabled()));

        return ResponseEntity.ok(new AuthResponse(token, userDto));
    }

    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        if (userPrincipal == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Not authenticated"));
        }
        UserDto userDto = userRepository.findById(userPrincipal.getId())
                .map(UserDto::fromUser)
                .orElse(new UserDto(userPrincipal.getId(), userPrincipal.getUsername(), userPrincipal.getRole(), userPrincipal.isEnabled()));
        return ResponseEntity.ok(Map.of("user", userDto));
    }
}
