package com.secondbrain.dto;

public class AdminStatsDto {
    private long totalUsers;
    private long activeUsers;
    private long totalDocuments;
    private long totalPages;
    private long totalChunks;
    private long totalQueries;
    private double avgRetrievalMs;
    private double avgGenerationMs;
    private double avgTotalLatencyMs;
    private long positiveFeedback;
    private long negativeFeedback;
    private double satisfactionRate;
    private double refusalRate;
    private double avgConfidenceScore;

    public AdminStatsDto() {}

    public long getTotalUsers() { return totalUsers; }
    public void setTotalUsers(long totalUsers) { this.totalUsers = totalUsers; }

    public long getActiveUsers() { return activeUsers; }
    public void setActiveUsers(long activeUsers) { this.activeUsers = activeUsers; }

    public long getTotalDocuments() { return totalDocuments; }
    public void setTotalDocuments(long totalDocuments) { this.totalDocuments = totalDocuments; }

    public long getTotalPages() { return totalPages; }
    public void setTotalPages(long totalPages) { this.totalPages = totalPages; }

    public long getTotalChunks() { return totalChunks; }
    public void setTotalChunks(long totalChunks) { this.totalChunks = totalChunks; }

    public long getTotalQueries() { return totalQueries; }
    public void setTotalQueries(long totalQueries) { this.totalQueries = totalQueries; }

    public double getAvgRetrievalMs() { return avgRetrievalMs; }
    public void setAvgRetrievalMs(double avgRetrievalMs) { this.avgRetrievalMs = avgRetrievalMs; }

    public double getAvgGenerationMs() { return avgGenerationMs; }
    public void setAvgGenerationMs(double avgGenerationMs) { this.avgGenerationMs = avgGenerationMs; }

    public double getAvgTotalLatencyMs() { return avgTotalLatencyMs; }
    public void setAvgTotalLatencyMs(double avgTotalLatencyMs) { this.avgTotalLatencyMs = avgTotalLatencyMs; }

    public long getPositiveFeedback() { return positiveFeedback; }
    public void setPositiveFeedback(long positiveFeedback) { this.positiveFeedback = positiveFeedback; }

    public long getNegativeFeedback() { return negativeFeedback; }
    public void setNegativeFeedback(long negativeFeedback) { this.negativeFeedback = negativeFeedback; }

    public double getSatisfactionRate() { return satisfactionRate; }
    public void setSatisfactionRate(double satisfactionRate) { this.satisfactionRate = satisfactionRate; }

    public double getRefusalRate() { return refusalRate; }
    public void setRefusalRate(double refusalRate) { this.refusalRate = refusalRate; }

    public double getAvgConfidenceScore() { return avgConfidenceScore; }
    public void setAvgConfidenceScore(double avgConfidenceScore) { this.avgConfidenceScore = avgConfidenceScore; }
}
