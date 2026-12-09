package com.secondbrain.repository;

import com.secondbrain.model.Document;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface DocumentRepository extends JpaRepository<Document, String> {
    List<Document> findByUserIdOrderByUploadedAtDesc(Long userId);
    List<Document> findByUploadedAtBefore(LocalDateTime cutoff);
    Optional<Document> findByIdAndUserId(String id, Long userId);
    Optional<Document> findByUserIdAndFileHash(Long userId, String fileHash);
    long countByUserId(Long userId);
    void deleteByUserId(Long userId);

    @Query("SELECT COALESCE(SUM(d.pageCount), 0) FROM Document d WHERE d.userId = :userId")
    long sumPagesByUserId(Long userId);

    @Query("SELECT COALESCE(SUM(d.chunkCount), 0) FROM Document d WHERE d.userId = :userId")
    long sumChunksByUserId(Long userId);

    @Query("SELECT COALESCE(SUM(d.chunkCount), 0) FROM Document d")
    long sumTotalChunks();

    @Query("SELECT COALESCE(SUM(d.pageCount), 0) FROM Document d")
    long sumTotalPages();
}
