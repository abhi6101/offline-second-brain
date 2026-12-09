package com.secondbrain.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.List;

public class QueryRequest {
    @NotBlank(message = "Query cannot be empty")
    private String query;

    private String docFilter;

    private String studyMode = "STANDARD";

    private Integer topK;

    private Double similarityThreshold;

    private String threadId;

    private String mode = "OFFLINE"; // OFFLINE (Strict Local PDF RAG) or ONLINE (ChatGPT + Web)

    private Boolean useWebSearch = true;

    private String onlineApiKey;

    private String onlineBaseUrl;

    private String onlineModel;

    private List<LocalChunkDto> localContextChunks;

    public static class LocalChunkDto {
        private String docId;
        private String fileName;
        private int pageNumber = 1;
        private double score = 0.80;
        private String text;

        public String getDocId() { return docId; }
        public void setDocId(String docId) { this.docId = docId; }
        public String getFileName() { return fileName; }
        public void setFileName(String fileName) { this.fileName = fileName; }
        public int getPageNumber() { return pageNumber; }
        public void setPageNumber(int pageNumber) { this.pageNumber = pageNumber; }
        public double getScore() { return score; }
        public void setScore(double score) { this.score = score; }
        public String getText() { return text; }
        public void setText(String text) { this.text = text; }
    }

    public QueryRequest() {}

    public QueryRequest(String query, String docFilter) {
        this.query = query;
        this.docFilter = docFilter;
        this.studyMode = "STANDARD";
    }

    public QueryRequest(String query, String docFilter, String studyMode, Integer topK, Double similarityThreshold) {
        this.query = query;
        this.docFilter = docFilter;
        this.studyMode = studyMode != null ? studyMode : "STANDARD";
        this.topK = topK;
        this.similarityThreshold = similarityThreshold;
    }

    public String getQuery() { return query; }
    public void setQuery(String query) { this.query = query; }

    public String getDocFilter() { return docFilter; }
    public void setDocFilter(String docFilter) { this.docFilter = docFilter; }

    public String getStudyMode() { return studyMode; }
    public void setStudyMode(String studyMode) { this.studyMode = studyMode; }

    public Integer getTopK() { return topK; }
    public void setTopK(Integer topK) { this.topK = topK; }

    public Double getSimilarityThreshold() { return similarityThreshold; }
    public void setSimilarityThreshold(Double similarityThreshold) { this.similarityThreshold = similarityThreshold; }

    public String getThreadId() { return threadId; }
    public void setThreadId(String threadId) { this.threadId = threadId; }

    public String getMode() { return mode; }
    public void setMode(String mode) { this.mode = mode; }

    public Boolean getUseWebSearch() { return useWebSearch; }
    public void setUseWebSearch(Boolean useWebSearch) { this.useWebSearch = useWebSearch; }

    public String getOnlineApiKey() { return onlineApiKey; }
    public void setOnlineApiKey(String onlineApiKey) { this.onlineApiKey = onlineApiKey; }

    public String getOnlineBaseUrl() { return onlineBaseUrl; }
    public void setOnlineBaseUrl(String onlineBaseUrl) { this.onlineBaseUrl = onlineBaseUrl; }

    public String getOnlineModel() { return onlineModel; }
    public void setOnlineModel(String onlineModel) { this.onlineModel = onlineModel; }

    public List<LocalChunkDto> getLocalContextChunks() { return localContextChunks; }
    public void setLocalContextChunks(List<LocalChunkDto> localContextChunks) { this.localContextChunks = localContextChunks; }
}
