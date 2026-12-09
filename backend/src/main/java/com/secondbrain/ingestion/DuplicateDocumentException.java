package com.secondbrain.ingestion;

import com.secondbrain.model.Document;

public class DuplicateDocumentException extends RuntimeException {
    private final Document existingDocument;

    public DuplicateDocumentException(Document existingDocument) {
        super("Duplicate PDF detected: " + existingDocument.getFileName());
        this.existingDocument = existingDocument;
    }

    public Document getExistingDocument() {
        return existingDocument;
    }
}
