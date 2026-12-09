package com.secondbrain.model;

import jakarta.persistence.*;

@Entity
@Table(name = "document_pages")
@IdClass(DocumentPageId.class)
public class DocumentPage {
    @Id
    @Column(length = 64)
    private String docId;

    @Id
    private int pageNumber;

    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String pageText;

    public DocumentPage() {}

    public DocumentPage(String docId, int pageNumber, String pageText) {
        this.docId = docId;
        this.pageNumber = pageNumber;
        this.pageText = pageText;
    }

    public String getDocId() { return docId; }
    public void setDocId(String docId) { this.docId = docId; }

    public int getPageNumber() { return pageNumber; }
    public void setPageNumber(int pageNumber) { this.pageNumber = pageNumber; }

    public String getPageText() { return pageText; }
    public void setPageText(String pageText) { this.pageText = pageText; }
}
