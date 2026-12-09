package com.secondbrain.dto;

public class CitationDto {
    private String docId;
    private String fileName;
    private int pageNumber;
    private double score;
    private String snippet;

    public CitationDto() {}
    public CitationDto(String docId, String fileName, int pageNumber, double score, String snippet) {
        this.docId = docId;
        this.fileName = fileName;
        this.pageNumber = pageNumber;
        this.score = score;
        this.snippet = snippet;
    }

    public String getDocId() { return docId; }
    public void setDocId(String docId) { this.docId = docId; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public int getPageNumber() { return pageNumber; }
    public void setPageNumber(int pageNumber) { this.pageNumber = pageNumber; }

    public double getScore() { return score; }
    public void setScore(double score) { this.score = score; }

    public String getSnippet() { return snippet; }
    public void setSnippet(String snippet) { this.snippet = snippet; }
}
