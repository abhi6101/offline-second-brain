package com.secondbrain.retrieval;

import com.secondbrain.config.PersistentVectorStore;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class RetrievalService {
    private static final Logger logger = LoggerFactory.getLogger(RetrievalService.class);

    private final VectorStore vectorStore;

    @Value("${app.rag.top-k:5}")
    private int topK;

    @Value("${app.rag.similarity-threshold:0.40}")
    private double similarityThreshold;

    @Value("${app.rag.hybrid-vector-weight:0.70}")
    private double vectorWeight;

    @Value("${app.rag.hybrid-keyword-weight:0.30}")
    private double keywordWeight;

    public RetrievalService(VectorStore vectorStore) {
        this.vectorStore = vectorStore;
    }

    public List<Document> retrieveRelevantChunks(Long userId, String query, String docFilter) {
        return retrieveRelevantChunks(userId, query, docFilter, this.topK, this.similarityThreshold);
    }

    public List<Document> retrieveRelevantChunks(Long userId, String query, String docFilter, Integer customTopK, Double customThreshold) {
        if (query == null || query.isBlank()) {
            return Collections.emptyList();
        }

        int effectiveTopK = (customTopK != null && customTopK >= 1 && customTopK <= 20) ? customTopK : this.topK;
        double effectiveThreshold = (customThreshold != null && customThreshold >= 0.0 && customThreshold <= 1.0) ? customThreshold : this.similarityThreshold;
        int candidateK = Math.max(effectiveTopK * 2, 10);
        double candidateThreshold = Math.max(0.20, effectiveThreshold - 0.15);

        FilterExpressionBuilder b = new FilterExpressionBuilder();
        Filter.Expression filterExpression;

        // Strict per-user isolation: filter by userId
        if (docFilter != null && !docFilter.isBlank()) {
            filterExpression = b.and(
                    b.eq("userId", userId.toString()),
                    b.eq("docId", docFilter)
            ).build();
        } else {
            filterExpression = b.eq("userId", userId.toString()).build();
        }

        SearchRequest searchRequest = SearchRequest.builder()
                .query(query.trim())
                .topK(candidateK)
                .filterExpression(filterExpression)
                .similarityThreshold(candidateThreshold)
                .build();

        List<Document> vectorResults = Collections.emptyList();
        try {
            vectorResults = vectorStore.similaritySearch(searchRequest);
        } catch (Exception e) {
            logger.error("Error during vector similarity search for user {}: {}", userId, e.getMessage());
        }

        List<Document> keywordResults = Collections.emptyList();
        if (vectorStore instanceof PersistentVectorStore persistentStore) {
            try {
                keywordResults = persistentStore.keywordSearch(userId, docFilter, query.trim(), candidateK);
            } catch (Exception e) {
                logger.warn("Error during BM25 keyword search for user {}: {}", userId, e.getMessage());
            }
        }

        // Fuse vector + keyword scores per chunk ID
        Map<String, Document> docById = new LinkedHashMap<>();
        Map<String, Double> vecScores = new HashMap<>();
        Map<String, Double> kwScores = new HashMap<>();

        for (Document doc : vectorResults) {
            String id = doc.getId();
            docById.put(id, doc);
            double s = doc.getScore() != null ? doc.getScore() : 0.0;
            vecScores.put(id, s);
        }

        for (Document doc : keywordResults) {
            String id = doc.getId();
            docById.putIfAbsent(id, doc);
            double s = doc.getScore() != null ? doc.getScore() : 0.0;
            kwScores.put(id, s);
        }

        record FusedDoc(Document doc, double score) {}
        List<FusedDoc> fused = new ArrayList<>();

        boolean hasDocFilter = docFilter != null && !docFilter.isBlank();
        for (Map.Entry<String, Document> entry : docById.entrySet()) {
            String id = entry.getKey();
            double vScore = vecScores.getOrDefault(id, 0.0);
            double kScore = kwScores.getOrDefault(id, 0.0);

            double hybridScore;
            if (vScore > 0.0 && kScore > 0.0) {
                hybridScore = vectorWeight * vScore + keywordWeight * kScore;
            } else if (vScore > 0.0) {
                hybridScore = vScore;
            } else {
                // Strong exact keyword/acronym match rescued even if embeddings scored low
                hybridScore = kScore >= 0.45 ? kScore * 0.85 : keywordWeight * kScore;
            }

            // When searching across all notes + chats, give PDF chunks a slight priority boost over CHAT chunks
            Map<String, Object> meta = entry.getValue().getMetadata();
            String sourceType = meta != null ? String.valueOf(meta.getOrDefault("sourceType", "PDF")) : "PDF";
            if (!hasDocFilter && "CHAT".equalsIgnoreCase(sourceType)) {
                hybridScore *= 0.88;
            }

            if (hybridScore >= effectiveThreshold) {
                double rounded = Math.round(Math.min(1.0, hybridScore) * 1000.0) / 1000.0;
                Document updatedDoc = entry.getValue().mutate().score(rounded).build();
                fused.add(new FusedDoc(updatedDoc, rounded));
            }
        }

        fused.sort((a, c) -> Double.compare(c.score(), a.score()));

        List<Document> finalResults = new ArrayList<>();
        int limit = Math.min(effectiveTopK, fused.size());
        for (int i = 0; i < limit; i++) {
            finalResults.add(fused.get(i).doc());
        }

        logger.info("User {} hybrid retrieval: {} vector + {} keyword -> {} final chunks for '{}' (topK={}, threshold={})",
                userId, vectorResults.size(), keywordResults.size(), finalResults.size(), query, effectiveTopK, effectiveThreshold);

        return finalResults;
    }
}
