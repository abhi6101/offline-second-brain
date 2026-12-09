package com.secondbrain.dto;

public class PageResponseDto {
    private String docId;
    private String fileName;
    private int pageNumber;
    private String pageText;

    public PageResponseDto() {}
    public PageResponseDto(String docId, String fileName, int pageNumber, String pageText) {
        this.docId = docId;
        this.fileName = fileName;
        this.pageNumber = pageNumber;
        this.pageText = pageText;
    }

    public String getDocId() { return docId; }
    public void setDocId(String docId) { this.docId = docId; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public int getPageNumber() { return pageNumber; }
    public void setPageNumber(int pageNumber) { this.pageNumber = pageNumber; }

    public String getPageText() { return pageText; }
    public void setPageText(String pageText) { this.pageText = pageText; }
}
