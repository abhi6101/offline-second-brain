package com.secondbrain.dto;

import java.util.List;

public class QueryResponse {
    private String queryId;
    private String answer;
    private List<CitationDto> citations;
    private double retrievalMs;
    private double generationMs;
    private double totalLatencyMs;
    private boolean refused;
    private double topSimilarityScore;
    private String studyMode;
    private String threadId;
    private String threadTitle;
    private String resolvedMode;
    private boolean autoFallbackUsed;
    private String offlineNote;
    private boolean onlineApiKeyConfigured;
    private String usedProvider;
    private String usedModel;
    private String fallbackFrom;

    public QueryResponse() {}
    public QueryResponse(String queryId, String answer, List<CitationDto> citations, double retrievalMs, double generationMs) {
        this(queryId, answer, citations, retrievalMs, generationMs, false, 0.0, "STANDARD");
    }

    public QueryResponse(String queryId, String answer, List<CitationDto> citations, double retrievalMs, double generationMs, boolean refused, double topSimilarityScore, String studyMode) {
        this.queryId = queryId;
        this.answer = answer;
        this.citations = citations;
        this.retrievalMs = retrievalMs;
        this.generationMs = generationMs;
        this.totalLatencyMs = Math.round((retrievalMs + generationMs) * 10.0) / 10.0;
        this.refused = refused;
        this.topSimilarityScore = topSimilarityScore;
        this.studyMode = studyMode != null ? studyMode : "STANDARD";
    }

    public String getQueryId() { return queryId; }
    public void setQueryId(String queryId) { this.queryId = queryId; }

    public String getAnswer() { return answer; }
    public void setAnswer(String answer) { this.answer = answer; }

    public List<CitationDto> getCitations() { return citations; }
    public void setCitations(List<CitationDto> citations) { this.citations = citations; }

    public double getRetrievalMs() { return retrievalMs; }
    public void setRetrievalMs(double retrievalMs) { this.retrievalMs = retrievalMs; }

    public double getGenerationMs() { return generationMs; }
    public void setGenerationMs(double generationMs) { this.generationMs = generationMs; }

    public double getTotalLatencyMs() { return totalLatencyMs; }
    public void setTotalLatencyMs(double totalLatencyMs) { this.totalLatencyMs = totalLatencyMs; }

    public boolean isRefused() { return refused; }
    public void setRefused(boolean refused) { this.refused = refused; }

    public double getTopSimilarityScore() { return topSimilarityScore; }
    public void setTopSimilarityScore(double topSimilarityScore) { this.topSimilarityScore = topSimilarityScore; }

    public String getStudyMode() { return studyMode; }
    public void setStudyMode(String studyMode) { this.studyMode = studyMode; }

    public String getThreadId() { return threadId; }
    public void setThreadId(String threadId) { this.threadId = threadId; }

    public String getThreadTitle() { return threadTitle; }
    public void setThreadTitle(String threadTitle) { this.threadTitle = threadTitle; }

    public String getResolvedMode() { return resolvedMode; }
    public void setResolvedMode(String resolvedMode) { this.resolvedMode = resolvedMode; }

    public boolean isAutoFallbackUsed() { return autoFallbackUsed; }
    public void setAutoFallbackUsed(boolean autoFallbackUsed) { this.autoFallbackUsed = autoFallbackUsed; }

    public String getOfflineNote() { return offlineNote; }
    public void setOfflineNote(String offlineNote) { this.offlineNote = offlineNote; }

    public boolean isOnlineApiKeyConfigured() { return onlineApiKeyConfigured; }
    public void setOnlineApiKeyConfigured(boolean onlineApiKeyConfigured) { this.onlineApiKeyConfigured = onlineApiKeyConfigured; }

    public String getUsedProvider() { return usedProvider; }
    public void setUsedProvider(String usedProvider) { this.usedProvider = usedProvider; }

    public String getUsedModel() { return usedModel; }
    public void setUsedModel(String usedModel) { this.usedModel = usedModel; }

    public String getFallbackFrom() { return fallbackFrom; }
    public void setFallbackFrom(String fallbackFrom) { this.fallbackFrom = fallbackFrom; }
}
