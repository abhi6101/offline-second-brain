package com.secondbrain.repository;

import com.secondbrain.model.EvaluationPair;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface EvaluationPairRepository extends JpaRepository<EvaluationPair, String> {
    List<EvaluationPair> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<EvaluationPair> findByIdAndUserId(String id, Long userId);

    @Transactional
    @Modifying
    void deleteByIdAndUserId(String id, Long userId);

    @Transactional
    @Modifying
    void deleteByUserId(Long userId);

    @Transactional
    @Modifying
    void deleteByDocId(String docId);
}
