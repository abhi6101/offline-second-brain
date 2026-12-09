package com.secondbrain.dto;

public class EvalPairDto {
    private String id;
    private String docId;
    private String fileName;
    private int expectedPage;
    private String queryText;
    private String expectedAnswer;

    public EvalPairDto() {}
    public EvalPairDto(String id, String docId, String fileName, int expectedPage, String queryText, String expectedAnswer) {
        this.id = id;
        this.docId = docId;
        this.fileName = fileName;
        this.expectedPage = expectedPage;
        this.queryText = queryText;
        this.expectedAnswer = expectedAnswer;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getDocId() { return docId; }
    public void setDocId(String docId) { this.docId = docId; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public int getExpectedPage() { return expectedPage; }
    public void setExpectedPage(int expectedPage) { this.expectedPage = expectedPage; }

    public String getQueryText() { return queryText; }
    public void setQueryText(String queryText) { this.queryText = queryText; }

    public String getExpectedAnswer() { return expectedAnswer; }
    public void setExpectedAnswer(String expectedAnswer) { this.expectedAnswer = expectedAnswer; }
}
