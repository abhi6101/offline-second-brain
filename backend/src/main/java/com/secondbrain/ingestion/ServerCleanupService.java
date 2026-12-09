package com.secondbrain.ingestion;

import com.secondbrain.config.PersistentVectorStore;
import com.secondbrain.model.Document;
import com.secondbrain.repository.DocumentPageRepository;
import com.secondbrain.repository.DocumentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.File;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Automatically removes stale Server Side documents (and their pages/vectors/files)
 * older than the configured retention window (default: 7 days) so cloud storage stays lean.
 * User Side (browser IndexedDB) documents are never touched by this server cleanup.
 */
@Service
public class ServerCleanupService {
    private static final Logger logger = LoggerFactory.getLogger(ServerCleanupService.class);

    private final DocumentRepository documentRepository;
    private final DocumentPageRepository documentPageRepository;
    private final PersistentVectorStore persistentVectorStore;

    @Value("${app.cleanup.retention-days:7}")
    private int retentionDays;

    public ServerCleanupService(DocumentRepository documentRepository,
                                DocumentPageRepository documentPageRepository,
                                PersistentVectorStore persistentVectorStore) {
        this.documentRepository = documentRepository;
        this.documentPageRepository = documentPageRepository;
        this.persistentVectorStore = persistentVectorStore;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void cleanupOnStartup() {
        purgeExpiredServerDocuments();
    }

    @Scheduled(fixedRate = 3_600_000L)
    @Transactional
    public void purgeExpiredServerDocuments() {
        int days = Math.max(1, retentionDays);
        LocalDateTime cutoff = LocalDateTime.now().minusDays(days);
        List<Document> expired = documentRepository.findByUploadedAtBefore(cutoff);
        if (expired.isEmpty()) {
            return;
        }

        int removed = 0;
        for (Document doc : expired) {
            try {
                if (doc.getFilePath() != null) {
                    File f = new File(doc.getFilePath());
                    if (f.exists()) {
                        f.delete();
                    }
                }
                documentPageRepository.deleteByDocId(doc.getId());
                persistentVectorStore.deleteByDocId(doc.getId());
                documentRepository.delete(doc);
                removed++;
            } catch (Exception e) {
                logger.warn("Failed to purge expired server document {}: {}", doc.getId(), e.getMessage());
            }
        }
        logger.info("7-day Server Side cleanup purged {} expired documents (cutoff={})", removed, cutoff);
    }
}
