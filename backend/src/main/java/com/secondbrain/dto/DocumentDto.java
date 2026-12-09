package com.secondbrain.dto;

import java.time.LocalDateTime;

public class DocumentDto {
    private String id;
    private String fileName;
    private int pageCount;
    private int chunkCount;
    private long fileSize;
    private LocalDateTime uploadedAt;
    private String extractionMethod;

    public DocumentDto() {}
    public DocumentDto(String id, String fileName, int pageCount, int chunkCount, long fileSize, LocalDateTime uploadedAt) {
        this.id = id;
        this.fileName = fileName;
        this.pageCount = pageCount;
        this.chunkCount = chunkCount;
        this.fileSize = fileSize;
        this.uploadedAt = uploadedAt;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public int getPageCount() { return pageCount; }
    public void setPageCount(int pageCount) { this.pageCount = pageCount; }

    public int getChunkCount() { return chunkCount; }
    public void setChunkCount(int chunkCount) { this.chunkCount = chunkCount; }

    public long getFileSize() { return fileSize; }
    public void setFileSize(long fileSize) { this.fileSize = fileSize; }

    public LocalDateTime getUploadedAt() { return uploadedAt; }
    public void setUploadedAt(LocalDateTime uploadedAt) { this.uploadedAt = uploadedAt; }

    public String getExtractionMethod() { return extractionMethod; }
    public void setExtractionMethod(String extractionMethod) { this.extractionMethod = extractionMethod; }
}
