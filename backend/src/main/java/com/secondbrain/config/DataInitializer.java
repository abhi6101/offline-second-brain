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

    @Value("${app.security.admin.username:admin}")
    private String adminUsername;

    @Value("${app.security.admin.email:hack2hired.official@gmail.com}")
    private String adminEmail;

    @Value("${app.security.admin.password:abhiq1w2}")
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

        // Seed or update default admin credentials
        String cleanUsername = adminUsername.toLowerCase().trim();
        String cleanEmail = adminEmail.toLowerCase().trim();
        User existing = userRepository.findByEmailIgnoreCase(cleanEmail)
                .or(() -> userRepository.findByUsername(cleanUsername))
                .orElseGet(() -> userRepository.findByUsername("admin@.com").orElse(null));
        if (existing != null) {
            existing.setUsername(cleanUsername);
            existing.setEmail(cleanEmail);
            existing.setEmailVerified(true);
            existing.setProfileCompleted(true);
            existing.setPasswordHash(passwordEncoder.encode(adminPassword));
            existing.setRole(Role.ROLE_ADMIN);
            userRepository.save(existing);
            logger.info("Updated administrator '{}' ({}) credentials.", cleanUsername, cleanEmail);
        } else {
            User admin = new User(cleanUsername, passwordEncoder.encode(adminPassword), Role.ROLE_ADMIN);
            admin.setEmail(cleanEmail);
            admin.setEmailVerified(true);
            admin.setProfileCompleted(true);
            userRepository.save(admin);
            logger.info("Default administrator seeded: '{}' ({}) with role ROLE_ADMIN", cleanUsername, cleanEmail);
        }
    }
}
