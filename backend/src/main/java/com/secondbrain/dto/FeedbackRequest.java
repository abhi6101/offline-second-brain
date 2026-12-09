package com.secondbrain.dto;

public class FeedbackRequest {
    private String queryId;
    private int feedback; // 1 or -1

    public FeedbackRequest() {}
    public FeedbackRequest(String queryId, int feedback) {
        this.queryId = queryId;
        this.feedback = feedback;
    }

    public String getQueryId() { return queryId; }
    public void setQueryId(String queryId) { this.queryId = queryId; }

    public int getFeedback() { return feedback; }
    public void setFeedback(int feedback) { this.feedback = feedback; }
}
