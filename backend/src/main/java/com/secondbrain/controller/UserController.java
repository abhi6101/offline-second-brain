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
}
