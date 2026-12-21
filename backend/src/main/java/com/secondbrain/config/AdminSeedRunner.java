package com.secondbrain.config;

import com.secondbrain.model.Role;
import com.secondbrain.model.User;
import com.secondbrain.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.Locale;

@Component
public class AdminSeedRunner implements CommandLineRunner {

    private static final Logger logger = LoggerFactory.getLogger(AdminSeedRunner.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin.email:}")
    private String adminEmail;

    @Value("${app.admin.password:}")
    private String adminPassword;

    public AdminSeedRunner(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (adminEmail == null || adminEmail.isBlank() || adminPassword == null || adminPassword.isBlank()) {
            logger.info("APP_ADMIN_EMAIL or APP_ADMIN_PASSWORD not set; skipping AdminSeedRunner.");
            return;
        }

        try {
            String normalizedEmail = adminEmail.trim().toLowerCase(Locale.ROOT);
            User existing = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);

            if (existing == null) {
                String username = resolveSeedUsername(normalizedEmail);
                User admin = new User(username, passwordEncoder.encode(adminPassword), Role.ROLE_ADMIN);
                admin.setEmail(normalizedEmail);
                admin.setEmailVerified(true);
                admin.setProfileCompleted(true);
                admin.setEnabled(true);
                userRepository.save(admin);
                logger.info("AdminSeedRunner seeded admin account for {}", normalizedEmail);
            } else {
                boolean updated = false;
                if (existing.getRole() != Role.ROLE_ADMIN) {
                    existing.setRole(Role.ROLE_ADMIN);
                    updated = true;
                }
                if (!existing.isEmailVerified()) {
                    existing.setEmailVerified(true);
                    updated = true;
                }
                if (!existing.isProfileCompleted()) {
                    existing.setProfileCompleted(true);
                    updated = true;
                }
                if (updated) {
                    userRepository.save(existing);
                }
                logger.info("AdminSeedRunner verified existing admin account for {} (password unchanged)", normalizedEmail);
            }
        } catch (Exception ex) {
            logger.warn("AdminSeedRunner skipped due to error: {}", ex.getMessage());
        }
    }

    private String resolveSeedUsername(String email) {
        String local = email.contains("@") ? email.substring(0, email.indexOf('@')) : email;
        String base = local.replaceAll("[^a-z0-9_-]", "");
        if (base.length() < 3) {
            base = "admin";
        }
        if (base.length() > 40) {
            base = base.substring(0, 40);
        }
        if (!userRepository.existsByUsername(base)) {
            return base;
        }
        return base + "_" + Integer.toHexString(0x1000 + RANDOM.nextInt(0xEFFF));
    }
}
