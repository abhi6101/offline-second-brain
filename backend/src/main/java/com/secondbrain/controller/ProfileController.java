package com.secondbrain.controller;

import com.secondbrain.dto.UserDto;
import com.secondbrain.model.User;
import com.secondbrain.repository.ChatThreadRepository;
import com.secondbrain.repository.DocumentRepository;
import com.secondbrain.repository.QueryLogRepository;
import com.secondbrain.repository.UserRepository;
import com.secondbrain.security.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

    private final UserRepository userRepository;
    private final DocumentRepository documentRepository;
    private final ChatThreadRepository chatThreadRepository;
    private final QueryLogRepository queryLogRepository;
    private final PasswordEncoder passwordEncoder;

    public ProfileController(UserRepository userRepository,
                             DocumentRepository documentRepository,
                             ChatThreadRepository chatThreadRepository,
                             QueryLogRepository queryLogRepository,
                             PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.documentRepository = documentRepository;
        this.chatThreadRepository = chatThreadRepository;
        this.queryLogRepository = queryLogRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping
    public ResponseEntity<?> getProfile(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        User user = userRepository.findById(userPrincipal.getId())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        long documentCount = documentRepository.countByUserId(user.getId());
        long totalPages = documentRepository.sumPagesByUserId(user.getId());
        long threadCount = chatThreadRepository.countByUserId(user.getId());
        long queryCount = queryLogRepository.countByUserId(user.getId());

        return ResponseEntity.ok(Map.of(
                "user", UserDto.fromUser(user),
                "stats", Map.of(
                        "documentCount", documentCount,
                        "totalPages", totalPages,
                        "threadCount", threadCount,
                        "queryCount", queryCount
                )
        ));
    }

    @PutMapping
    public ResponseEntity<?> updateProfile(@AuthenticationPrincipal UserPrincipal userPrincipal,
                                           @RequestBody Map<String, String> body) {
        User user = userRepository.findById(userPrincipal.getId())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        user.setDisplayName(trimToLength(body.get("displayName"), 80));
        user.setEmail(trimToLength(body.get("email"), 120));
        user.setInstitution(trimToLength(body.get("institution"), 120));
        user.setStudyFocus(trimToLength(body.get("studyFocus"), 120));
        user.setBio(trimToLength(body.get("bio"), 300));

        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "user", UserDto.fromUser(user),
                "message", "Profile details updated successfully."
        ));
    }

    @PutMapping("/password")
    public ResponseEntity<?> changePassword(@AuthenticationPrincipal UserPrincipal userPrincipal,
                                            @RequestBody Map<String, String> body) {
        String currentPassword = body.get("currentPassword");
        String newPassword = body.get("newPassword");

        if (currentPassword == null || currentPassword.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Current password is required."));
        }
        if (newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("message", "New password must be at least 6 characters."));
        }

        User user = userRepository.findById(userPrincipal.getId())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Current password is incorrect."));
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        return ResponseEntity.ok(Map.of("message", "Password updated successfully."));
    }

    private String trimToLength(String val, int maxLen) {
        if (val == null) return null;
        String trimmed = val.trim();
        if (trimmed.isEmpty()) return null;
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }
}
