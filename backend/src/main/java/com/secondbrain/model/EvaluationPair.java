package com.secondbrain.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "eval_pairs")
public class EvaluationPair {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false)
    private Long userId;

    @Column(nullable = false, length = 64)
    private String docId;

    @Column(nullable = false)
    private int expectedPage;

    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String queryText;

    @Column(columnDefinition = "LONGTEXT")
    private String expectedAnswer;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public EvaluationPair() {}

    public EvaluationPair(String id, Long userId, String docId, int expectedPage, String queryText, String expectedAnswer) {
        this.id = id;
        this.userId = userId;
        this.docId = docId;
        this.expectedPage = expectedPage;
        this.queryText = queryText;
        this.expectedAnswer = expectedAnswer;
        this.createdAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getDocId() { return docId; }
    public void setDocId(String docId) { this.docId = docId; }

    public int getExpectedPage() { return expectedPage; }
    public void setExpectedPage(int expectedPage) { this.expectedPage = expectedPage; }

    public String getQueryText() { return queryText; }
    public void setQueryText(String queryText) { this.queryText = queryText; }

    public String getExpectedAnswer() { return expectedAnswer; }
    public void setExpectedAnswer(String expectedAnswer) { this.expectedAnswer = expectedAnswer; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
