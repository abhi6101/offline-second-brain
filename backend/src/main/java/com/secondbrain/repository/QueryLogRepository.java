package com.secondbrain.repository;

import com.secondbrain.model.QueryLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface QueryLogRepository extends JpaRepository<QueryLog, String> {
    List<QueryLog> findByUserIdOrderByCreatedAtDesc(Long userId);

    List<QueryLog> findByUserIdAndThreadIdOrderByCreatedAtAsc(Long userId, String threadId);

    long countByUserIdAndThreadId(Long userId, String threadId);

    Optional<QueryLog> findByIdAndUserId(String id, Long userId);

    long countByUserId(Long userId);

    @Transactional
    @Modifying
    void deleteByIdAndUserId(String id, Long userId);

    @Transactional
    @Modifying
    void deleteByUserIdAndThreadId(Long userId, String threadId);

    @Transactional
    @Modifying
    void deleteByUserId(Long userId);

    @Query("SELECT AVG(q.retrievalMs) FROM QueryLog q WHERE q.userId = :userId")
    Double avgRetrievalMsByUserId(Long userId);

    @Query("SELECT AVG(q.generationMs) FROM QueryLog q WHERE q.userId = :userId")
    Double avgGenerationMsByUserId(Long userId);

    long countByUserIdAndFeedback(Long userId, int feedback);

    @Query("SELECT COUNT(q) FROM QueryLog q WHERE q.userId = :userId AND q.refused = true")
    long countByUserIdAndRefusedTrue(Long userId);

    @Query("SELECT AVG(q.topSimilarityScore) FROM QueryLog q WHERE q.userId = :userId")
    Double avgTopSimilarityScoreByUserId(Long userId);

    @Query("SELECT q FROM QueryLog q WHERE q.userId = :userId AND (" +
           "LOWER(q.queryText) LIKE LOWER(CONCAT('%', :q, '%')) OR " +
           "LOWER(q.responseText) LIKE LOWER(CONCAT('%', :q, '%')) OR " +
           "LOWER(q.citationsJson) LIKE LOWER(CONCAT('%', :q, '%'))) " +
           "ORDER BY q.createdAt DESC")
    List<QueryLog> searchUserHistory(@Param("userId") Long userId, @Param("q") String q);

    // Global Admin Aggregates
    @Query("SELECT AVG(q.retrievalMs) FROM QueryLog q")
    Double avgGlobalRetrievalMs();

    @Query("SELECT AVG(q.generationMs) FROM QueryLog q")
    Double avgGlobalGenerationMs();

    long countByFeedback(int feedback);

    @Query("SELECT COUNT(q) FROM QueryLog q WHERE q.refused = true")
    long countByRefusedTrue();

    @Query("SELECT AVG(q.topSimilarityScore) FROM QueryLog q")
    Double avgGlobalTopSimilarityScore();
}
