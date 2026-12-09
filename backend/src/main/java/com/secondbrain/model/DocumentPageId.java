package com.secondbrain.model;

import java.io.Serializable;
import java.util.Objects;

public class DocumentPageId implements Serializable {
    private String docId;
    private int pageNumber;

    public DocumentPageId() {}

    public DocumentPageId(String docId, int pageNumber) {
        this.docId = docId;
        this.pageNumber = pageNumber;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        DocumentPageId that = (DocumentPageId) o;
        return pageNumber == that.pageNumber && Objects.equals(docId, that.docId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(docId, pageNumber);
    }
}
