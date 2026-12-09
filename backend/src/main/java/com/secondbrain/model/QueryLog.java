package com.secondbrain.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "queries")
public class QueryLog {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false)
    private Long userId;

    @Column(length = 64)
    private String threadId;

    private String docFilter;

    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String queryText;

    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String responseText;

    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String citationsJson;

    private double retrievalMs;
    private double generationMs;

    private int feedback = 0; // 1 = thumbs up, -1 = thumbs down, 0 = unrated

    private Boolean refused = false;

    private Double topSimilarityScore = 0.0;

    @Column(length = 32)
    private String studyMode = "STANDARD";

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public QueryLog() {}

    public QueryLog(String id, Long userId, String docFilter, String queryText, String responseText, String citationsJson, double retrievalMs, double generationMs) {
        this.id = id;
        this.userId = userId;
        this.docFilter = docFilter;
        this.queryText = queryText;
        this.responseText = responseText;
        this.citationsJson = citationsJson;
        this.retrievalMs = retrievalMs;
        this.generationMs = generationMs;
        this.feedback = 0;
        this.refused = false;
        this.topSimilarityScore = 0.0;
        this.studyMode = "STANDARD";
        this.createdAt = LocalDateTime.now();
    }

    public QueryLog(String id, Long userId, String docFilter, String queryText, String responseText, String citationsJson, double retrievalMs, double generationMs, boolean refused, double topSimilarityScore, String studyMode) {
        this.id = id;
        this.userId = userId;
        this.docFilter = docFilter;
        this.queryText = queryText;
        this.responseText = responseText;
        this.citationsJson = citationsJson;
        this.retrievalMs = retrievalMs;
        this.generationMs = generationMs;
        this.feedback = 0;
        this.refused = refused;
        this.topSimilarityScore = topSimilarityScore;
        this.studyMode = studyMode != null ? studyMode : "STANDARD";
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getThreadId() { return threadId; }
    public void setThreadId(String threadId) { this.threadId = threadId; }

    public String getDocFilter() { return docFilter; }
    public void setDocFilter(String docFilter) { this.docFilter = docFilter; }

    public String getQueryText() { return queryText; }
    public void setQueryText(String queryText) { this.queryText = queryText; }

    public String getResponseText() { return responseText; }
    public void setResponseText(String responseText) { this.responseText = responseText; }

    public String getCitationsJson() { return citationsJson; }
    public void setCitationsJson(String citationsJson) { this.citationsJson = citationsJson; }

    public double getRetrievalMs() { return retrievalMs; }
    public void setRetrievalMs(double retrievalMs) { this.retrievalMs = retrievalMs; }

    public double getGenerationMs() { return generationMs; }
    public void setGenerationMs(double generationMs) { this.generationMs = generationMs; }

    public int getFeedback() { return feedback; }
    public void setFeedback(int feedback) { this.feedback = feedback; }

    public boolean isRefused() { return Boolean.TRUE.equals(refused); }
    public void setRefused(Boolean refused) { this.refused = (refused != null && refused); }

    public double getTopSimilarityScore() { return topSimilarityScore != null ? topSimilarityScore : 0.0; }
    public void setTopSimilarityScore(Double topSimilarityScore) { this.topSimilarityScore = (topSimilarityScore != null ? topSimilarityScore : 0.0); }

    public String getStudyMode() { return studyMode; }
    public void setStudyMode(String studyMode) { this.studyMode = studyMode; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
