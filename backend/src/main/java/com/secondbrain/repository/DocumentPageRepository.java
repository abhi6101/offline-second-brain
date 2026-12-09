package com.secondbrain.repository;

import com.secondbrain.model.DocumentPage;
import com.secondbrain.model.DocumentPageId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface DocumentPageRepository extends JpaRepository<DocumentPage, DocumentPageId> {
    Optional<DocumentPage> findByDocIdAndPageNumber(String docId, int pageNumber);
    List<DocumentPage> findByDocIdOrderByPageNumberAsc(String docId);

    @Modifying
    @Transactional
    @Query("DELETE FROM DocumentPage dp WHERE dp.docId = :docId")
    void deleteByDocId(@Param("docId") String docId);
}
