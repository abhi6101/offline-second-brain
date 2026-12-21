package com.secondbrain.controller;

import com.secondbrain.dto.UserDto;
import com.secondbrain.model.User;
import com.secondbrain.repository.UserRepository;
import com.secondbrain.security.JwtUtils;
import com.secondbrain.security.UserPrincipal;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserRepository userRepository;
    private final JwtUtils jwtUtils;

    public UserController(UserRepository userRepository, JwtUtils jwtUtils) {
        this.userRepository = userRepository;
        this.jwtUtils = jwtUtils;
    }

    @PatchMapping("/me/profile")
    public ResponseEntity<?> updateMyProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, String> payload
    ) {
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Not authenticated"));
        }

        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        boolean usernameChanged = false;
        String rawUsername = payload.get("username");
        if (rawUsername != null && !rawUsername.trim().isEmpty()) {
            String nextUsername = rawUsername.trim().toLowerCase(Locale.ROOT);
            if (nextUsername.length() < 3 || nextUsername.length() > 50 || !nextUsername.matches("^[a-z0-9_-]+$")) {
                return ResponseEntity.badRequest().body(Map.of(
                        "message", "Username must be 3-50 characters and contain only letters, numbers, _ or -."
                ));
            }
            if (!nextUsername.equals(user.getUsername())) {
                if (userRepository.existsByUsername(nextUsername)) {
                    return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                            "message", "Username is already taken."
                    ));
                }
                user.setUsername(nextUsername);
                usernameChanged = true;
            }
        }

        String rawName = payload.containsKey("displayName")
                ? payload.get("displayName")
                : payload.get("fullName");
        if (rawName != null) {
            String trimmedName = rawName.trim();
            if (trimmedName.length() > 80) {
                trimmedName = trimmedName.substring(0, 80);
            }
            user.setDisplayName(trimmedName.isEmpty() ? null : trimmedName);
        }

        user.setProfileCompleted(true);
        try {
            userRepository.save(user);
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "message", "Username is already taken."
            ));
        }

        Map<String, Object> body = new HashMap<>();
        body.put("user", UserDto.fromUser(user));
        body.put("message", "Profile saved.");
        if (usernameChanged) {
            body.put("token", jwtUtils.generateToken(user.getId(), user.getUsername(), user.getRole().name()));
        }
        return ResponseEntity.ok(body);
    }

    @PostMapping("/me/profile/skip")
    public ResponseEntity<?> skipMyProfile(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Not authenticated"));
        }

        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        user.setProfileCompleted(true);
        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "user", UserDto.fromUser(user),
                "message", "Profile setup skipped."
        ));
    }

    @PatchMapping("/me/username")
    public ResponseEntity<?> updateMyUsername(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, String> payload
    ) {
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Not authenticated"));
        }

        String rawUsername = payload.get("username");
        String nextUsername = rawUsername == null ? "" : rawUsername.trim().toLowerCase(Locale.ROOT);
        if (!nextUsername.matches("^[a-z0-9._]{3,30}$")) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Username must be 3-30 characters and contain only letters, numbers, underscores, and dots."
            ));
        }

        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));

        if (nextUsername.equalsIgnoreCase(user.getUsername())) {
            return ResponseEntity.ok(Map.of(
                    "user", UserDto.fromUser(user),
                    "message", "Username unchanged."
            ));
        }

        Instant now = Instant.now();
        if (user.getUsernameChangedAt() != null) {
            Instant nextAllowed = user.getUsernameChangedAt().plus(Duration.ofDays(15));
            if (now.isBefore(nextAllowed)) {
                Duration remaining = Duration.between(now, nextAllowed);
                long remainingDays = Math.max(1L, (long) Math.ceil(remaining.toMinutes() / (60.0 * 24.0)));
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of(
                        "message", "You can change your username again in " + remainingDays + " day" + (remainingDays == 1 ? "" : "s") + ".",
                        "nextChangeAllowedAt", nextAllowed.toString(),
                        "remainingDays", remainingDays
                ));
            }
        }

        if (userRepository.existsByUsername(nextUsername)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "message", "That username is already taken."
            ));
        }

        user.setUsername(nextUsername);
        user.setUsernameChangedAt(now);
        try {
            userRepository.save(user);
        } catch (DataIntegrityViolationException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "message", "That username is already taken."
            ));
        }

        String refreshedToken = jwtUtils.generateToken(user.getId(), user.getUsername(), user.getRole().name());
        return ResponseEntity.ok(Map.of(
                "user", UserDto.fromUser(user),
                "token", refreshedToken,
                "message", "Username updated."
        ));
    }
}
