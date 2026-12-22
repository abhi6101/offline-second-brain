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

    private Boolean onlineAutoFallback = false;

    private List<OnlineProviderConfig> onlineProviders;

    private List<AttachedTextDto> attachedTexts;

    private List<AttachedImageDto> attachedImages;

    private List<LocalChunkDto> localContextChunks;

    public static class AttachedTextDto {
        private String fileName;
        private String text;

        public String getFileName() { return fileName; }
        public void setFileName(String fileName) { this.fileName = fileName; }
        public String getText() { return text; }
        public void setText(String text) { this.text = text; }
    }

    public static class AttachedImageDto {
        private String fileName;
        private String mimeType;
        private String dataUrl;

        public String getFileName() { return fileName; }
        public void setFileName(String fileName) { this.fileName = fileName; }
        public String getMimeType() { return mimeType; }
        public void setMimeType(String mimeType) { this.mimeType = mimeType; }
        public String getDataUrl() { return dataUrl; }
        public void setDataUrl(String dataUrl) { this.dataUrl = dataUrl; }
    }

    public static class OnlineProviderConfig {
        private String id;
        private String provider;
        private String baseUrl;
        private String model;
        private String apiKey;
        private Boolean enabled = true;

        public String getId() { return id; }
        public void setId(String id) { this.id = id; }
        public String getProvider() { return provider; }
        public void setProvider(String provider) { this.provider = provider; }
        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }
        public String getModel() { return model; }
        public void setModel(String model) { this.model = model; }
        public String getApiKey() { return apiKey; }
        public void setApiKey(String apiKey) { this.apiKey = apiKey; }
        public Boolean getEnabled() { return enabled; }
        public void setEnabled(Boolean enabled) { this.enabled = enabled; }
    }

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

    public Boolean getOnlineAutoFallback() { return onlineAutoFallback; }
    public void setOnlineAutoFallback(Boolean onlineAutoFallback) { this.onlineAutoFallback = onlineAutoFallback; }

    public List<OnlineProviderConfig> getOnlineProviders() { return onlineProviders; }
    public void setOnlineProviders(List<OnlineProviderConfig> onlineProviders) { this.onlineProviders = onlineProviders; }

    public List<AttachedTextDto> getAttachedTexts() { return attachedTexts; }
    public void setAttachedTexts(List<AttachedTextDto> attachedTexts) { this.attachedTexts = attachedTexts; }

    public List<AttachedImageDto> getAttachedImages() { return attachedImages; }
    public void setAttachedImages(List<AttachedImageDto> attachedImages) { this.attachedImages = attachedImages; }

    public List<LocalChunkDto> getLocalContextChunks() { return localContextChunks; }
    public void setLocalContextChunks(List<LocalChunkDto> localContextChunks) { this.localContextChunks = localContextChunks; }
}
