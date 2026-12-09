package com.secondbrain.repository;

import com.secondbrain.model.VectorChunkEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Repository
public interface VectorChunkRepository extends JpaRepository<VectorChunkEntity, String> {
    List<VectorChunkEntity> findByUserId(Long userId);

    @Transactional
    @Modifying
    void deleteByDocId(String docId);

    @Transactional
    @Modifying
    void deleteByUserId(Long userId);

    @Transactional
    @Modifying
    void deleteByThreadId(String threadId);

    @Transactional
    @Modifying
    void deleteByUserIdAndSourceType(Long userId, String sourceType);
}
