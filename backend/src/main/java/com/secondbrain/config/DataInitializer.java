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

import java.io.File;

@Component
public class DataInitializer implements CommandLineRunner {
    private static final Logger logger = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.security.admin.username:admin@.com}")
    private String adminUsername;

    @Value("${app.security.admin.password:admin@com}")
    private String adminPassword;

    @Value("${app.uploads-dir:./data/uploads}")
    private String uploadsDir;

    public DataInitializer(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        // Ensure uploads directory exists
        File uploadFolder = new File(uploadsDir);
        if (!uploadFolder.exists()) {
            boolean created = uploadFolder.mkdirs();
            logger.info("Uploads directory created: {} (success: {})", uploadsDir, created);
        }

        // Seed or migrate default admin
        String cleanUsername = adminUsername.toLowerCase().trim();
        if (!userRepository.existsByUsername(cleanUsername)) {
            User legacyAdmin = userRepository.findByUsername("admin").orElse(null);
            if (legacyAdmin != null) {
                legacyAdmin.setUsername(cleanUsername);
                legacyAdmin.setPasswordHash(passwordEncoder.encode(adminPassword));
                legacyAdmin.setRole(Role.ROLE_ADMIN);
                userRepository.save(legacyAdmin);
                logger.info("Migrated default administrator to '{}' with updated credentials.", cleanUsername);
            } else {
                User admin = new User(cleanUsername, passwordEncoder.encode(adminPassword), Role.ROLE_ADMIN);
                userRepository.save(admin);
                logger.info("Default administrator seeded: '{}' with role ROLE_ADMIN", cleanUsername);
            }
        } else {
            logger.info("Administrator '{}' already exists in database.", cleanUsername);
        }
    }
}
