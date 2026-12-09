package com.secondbrain.dto;

import java.util.List;

public class EvalRunResponseDto {
    private int totalTests;
    private int hits;
    private double hitAtKRate;
    private int k;
    private double mrr;
    private double precisionAtK;
    private double avgRetrievalMs;
    private List<EvalResultItemDto> results;

    public EvalRunResponseDto() {}
    public EvalRunResponseDto(int totalTests, int hits, double hitAtKRate, int k, double avgRetrievalMs, List<EvalResultItemDto> results) {
        this(totalTests, hits, hitAtKRate, k, 0.0, 0.0, avgRetrievalMs, results);
    }

    public EvalRunResponseDto(int totalTests, int hits, double hitAtKRate, int k, double mrr, double precisionAtK, double avgRetrievalMs, List<EvalResultItemDto> results) {
        this.totalTests = totalTests;
        this.hits = hits;
        this.hitAtKRate = hitAtKRate;
        this.k = k;
        this.mrr = mrr;
        this.precisionAtK = precisionAtK;
        this.avgRetrievalMs = avgRetrievalMs;
        this.results = results;
    }

    public int getTotalTests() { return totalTests; }
    public void setTotalTests(int totalTests) { this.totalTests = totalTests; }

    public int getHits() { return hits; }
    public void setHits(int hits) { this.hits = hits; }

    public double getHitAtKRate() { return hitAtKRate; }
    public void setHitAtKRate(double hitAtKRate) { this.hitAtKRate = hitAtKRate; }

    public int getK() { return k; }
    public void setK(int k) { this.k = k; }

    public double getMrr() { return mrr; }
    public void setMrr(double mrr) { this.mrr = mrr; }

    public double getPrecisionAtK() { return precisionAtK; }
    public void setPrecisionAtK(double precisionAtK) { this.precisionAtK = precisionAtK; }

    public double getAvgRetrievalMs() { return avgRetrievalMs; }
    public void setAvgRetrievalMs(double avgRetrievalMs) { this.avgRetrievalMs = avgRetrievalMs; }

    public List<EvalResultItemDto> getResults() { return results; }
    public void setResults(List<EvalResultItemDto> results) { this.results = results; }

    public static class EvalResultItemDto {
        private String pairId;
        private String query;
        private String targetFileName;
        private String targetDocId;
        private int targetPage;
        private boolean hit;
        private Integer hitRank;
        private double reciprocalRank;
        private double retrievalMs;

        public EvalResultItemDto() {}
        public EvalResultItemDto(String pairId, String query, String targetFileName, String targetDocId, int targetPage, boolean hit, Integer hitRank, double retrievalMs) {
            this(pairId, query, targetFileName, targetDocId, targetPage, hit, hitRank, hitRank != null && hitRank > 0 ? Math.round((1.0 / hitRank) * 1000.0) / 1000.0 : 0.0, retrievalMs);
        }

        public EvalResultItemDto(String pairId, String query, String targetFileName, String targetDocId, int targetPage, boolean hit, Integer hitRank, double reciprocalRank, double retrievalMs) {
            this.pairId = pairId;
            this.query = query;
            this.targetFileName = targetFileName;
            this.targetDocId = targetDocId;
            this.targetPage = targetPage;
            this.hit = hit;
            this.hitRank = hitRank;
            this.reciprocalRank = reciprocalRank;
            this.retrievalMs = retrievalMs;
        }

        public String getPairId() { return pairId; }
        public void setPairId(String pairId) { this.pairId = pairId; }

        public String getQuery() { return query; }
        public void setQuery(String query) { this.query = query; }

        public String getTargetFileName() { return targetFileName; }
        public void setTargetFileName(String targetFileName) { this.targetFileName = targetFileName; }

        public String getTargetDocId() { return targetDocId; }
        public void setTargetDocId(String targetDocId) { this.targetDocId = targetDocId; }

        public int getTargetPage() { return targetPage; }
        public void setTargetPage(int targetPage) { this.targetPage = targetPage; }

        public boolean isHit() { return hit; }
        public void setHit(boolean hit) { this.hit = hit; }

        public Integer getHitRank() { return hitRank; }
        public void setHitRank(Integer hitRank) { this.hitRank = hitRank; }

        public double getReciprocalRank() { return reciprocalRank; }
        public void setReciprocalRank(double reciprocalRank) { this.reciprocalRank = reciprocalRank; }

        public double getRetrievalMs() { return retrievalMs; }
        public void setRetrievalMs(double retrievalMs) { this.retrievalMs = retrievalMs; }
    }
}
