package com.secondbrain.dto;

public class StatsDto {
    private long totalQueries;
    private double avgRetrievalMs;
    private double avgGenerationMs;
    private double avgTotalLatencyMs;
    private long positiveFeedback;
    private long negativeFeedback;
    private double satisfactionRate;
    private double refusalRate;
    private double avgConfidenceScore;

    public StatsDto() {}
    public StatsDto(long totalQueries, double avgRetrievalMs, double avgGenerationMs, long positiveFeedback, long negativeFeedback, double satisfactionRate) {
        this(totalQueries, avgRetrievalMs, avgGenerationMs, positiveFeedback, negativeFeedback, satisfactionRate, 0.0, 0.0);
    }

    public StatsDto(long totalQueries, double avgRetrievalMs, double avgGenerationMs, long positiveFeedback, long negativeFeedback, double satisfactionRate, double refusalRate, double avgConfidenceScore) {
        this.totalQueries = totalQueries;
        this.avgRetrievalMs = avgRetrievalMs;
        this.avgGenerationMs = avgGenerationMs;
        this.avgTotalLatencyMs = Math.round((avgRetrievalMs + avgGenerationMs) * 10.0) / 10.0;
        this.positiveFeedback = positiveFeedback;
        this.negativeFeedback = negativeFeedback;
        this.satisfactionRate = satisfactionRate;
        this.refusalRate = refusalRate;
        this.avgConfidenceScore = avgConfidenceScore;
    }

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
