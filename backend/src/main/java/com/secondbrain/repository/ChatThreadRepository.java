package com.secondbrain.repository;

import com.secondbrain.model.ChatThread;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChatThreadRepository extends JpaRepository<ChatThread, String> {
    List<ChatThread> findByUserIdOrderByPinnedDescUpdatedAtDesc(Long userId);

    Optional<ChatThread> findByIdAndUserId(String id, Long userId);

    long countByUserId(Long userId);

    @Transactional
    @Modifying
    void deleteByIdAndUserId(String id, Long userId);

    @Transactional
    @Modifying
    void deleteByUserId(Long userId);
}
