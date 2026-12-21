package com.secondbrain.repository;

import com.secondbrain.model.EmailVerification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface EmailVerificationRepository extends JpaRepository<EmailVerification, Long> {
    Optional<EmailVerification> findByEmailNormalized(String emailNormalized);
    void deleteByEmailNormalized(String emailNormalized);
}
