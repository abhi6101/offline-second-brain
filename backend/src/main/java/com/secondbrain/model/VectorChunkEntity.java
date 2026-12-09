package com.secondbrain.model;

import jakarta.persistence.*;

@Entity
@Table(
        name = "vector_chunks",
        indexes = {
                @Index(name = "idx_vc_user", columnList = "userId"),
                @Index(name = "idx_vc_doc", columnList = "docId"),
                @Index(name = "idx_vc_thread", columnList = "threadId")
        }
)
public class VectorChunkEntity {

    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false)
    private Long userId;

    @Column(length = 120)
    private String docId;

    @Column(length = 20)
    private String sourceType;

    @Column(length = 120)
    private String threadId;

    @Column(length = 255)
    private String fileName;

    @Column(nullable = false)
    private int pageNumber;

    @Lob
    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String content;

    @Lob
    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String embeddingJson;

    @Column(columnDefinition = "TEXT")
    private String metadataJson;

    public VectorChunkEntity() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getDocId() { return docId; }
    public void setDocId(String docId) { this.docId = docId; }

    public String getSourceType() { return sourceType; }
    public void setSourceType(String sourceType) { this.sourceType = sourceType; }

    public String getThreadId() { return threadId; }
    public void setThreadId(String threadId) { this.threadId = threadId; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public int getPageNumber() { return pageNumber; }
    public void setPageNumber(int pageNumber) { this.pageNumber = pageNumber; }

    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }

    public String getEmbeddingJson() { return embeddingJson; }
    public void setEmbeddingJson(String embeddingJson) { this.embeddingJson = embeddingJson; }

    public String getMetadataJson() { return metadataJson; }
    public void setMetadataJson(String metadataJson) { this.metadataJson = metadataJson; }
}
