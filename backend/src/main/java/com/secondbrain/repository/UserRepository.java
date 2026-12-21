package com.secondbrain.repository;

import com.secondbrain.model.Role;
import com.secondbrain.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);
    boolean existsByUsername(String username);
    boolean existsByEmailIgnoreCase(String email);
    Optional<User> findByEmailIgnoreCase(String email);
    long countByEnabledTrue();
    long countByRoleAndEnabledTrue(Role role);
    long countByRole(Role role);
}
