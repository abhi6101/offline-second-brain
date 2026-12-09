package com.secondbrain.controller;

import com.secondbrain.config.PersistentVectorStore;
import com.secondbrain.dto.DocumentDto;
import com.secondbrain.dto.PageResponseDto;
import com.secondbrain.ingestion.DuplicateDocumentException;
import com.secondbrain.ingestion.PdfIngestionService;
import com.secondbrain.model.Document;
import com.secondbrain.model.DocumentPage;
import com.secondbrain.repository.DocumentPageRepository;
import com.secondbrain.repository.DocumentRepository;
import com.secondbrain.security.UserPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {
    private static final Logger logger = LoggerFactory.getLogger(DocumentController.class);

    private final PdfIngestionService pdfIngestionService;
    private final DocumentRepository documentRepository;
    private final DocumentPageRepository documentPageRepository;
    private final PersistentVectorStore persistentVectorStore;

    public DocumentController(PdfIngestionService pdfIngestionService,
                              DocumentRepository documentRepository,
                              DocumentPageRepository documentPageRepository,
                              PersistentVectorStore persistentVectorStore) {
        this.pdfIngestionService = pdfIngestionService;
        this.documentRepository = documentRepository;
        this.documentPageRepository = documentPageRepository;
        this.persistentVectorStore = persistentVectorStore;
    }

    @PostMapping("/upload")
    public ResponseEntity<?> uploadDocument(@RequestParam("file") MultipartFile file,
                                            @RequestParam(value = "forceReindex", defaultValue = "false") boolean forceReindex,
                                            @RequestParam(value = "ocrMode", defaultValue = "AUTO") String ocrMode,
                                            @RequestParam(value = "onlineBaseUrl", required = false) String onlineBaseUrl,
                                            @RequestParam(value = "onlineModel", required = false) String onlineModel,
                                            @RequestParam(value = "onlineApiKey", required = false) String onlineApiKey,
                                            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "File cannot be empty."));
        }

        try {
            DocumentDto dto = pdfIngestionService.ingestPdf(
                    file, userPrincipal.getId(), forceReindex, ocrMode, onlineBaseUrl, onlineModel, onlineApiKey);
            return ResponseEntity.ok(Map.of("status", "ok", "document", dto));
        } catch (DuplicateDocumentException e) {
            return ResponseEntity.status(409).body(Map.of(
                    "duplicate", true,
                    "message", "This document has already been uploaded and indexed.",
                    "existingDocId", e.getExistingDocument().getId(),
                    "fileName", e.getExistingDocument().getFileName(),
                    "uploadedAt", e.getExistingDocument().getUploadedAt()
            ));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(400).body(Map.of("message", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (IOException e) {
            logger.error("Upload IO error: {}", e.getMessage());
            return ResponseEntity.status(500).body(Map.of("message", "Failed to process PDF: " + e.getMessage()));
        }
    }

    @PostMapping("/extract-preview")
    public ResponseEntity<?> extractForLocalStorage(@RequestParam("file") MultipartFile file,
                                                    @RequestParam(value = "ocrMode", defaultValue = "AUTO") String ocrMode,
                                                    @RequestParam(value = "onlineBaseUrl", required = false) String onlineBaseUrl,
                                                    @RequestParam(value = "onlineModel", required = false) String onlineModel,
                                                    @RequestParam(value = "onlineApiKey", required = false) String onlineApiKey) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "File cannot be empty."));
        }
        try {
            Map<String, Object> extracted = pdfIngestionService.extractPagesStateless(
                    file, ocrMode, onlineBaseUrl, onlineModel, onlineApiKey);
            return ResponseEntity.ok(extracted);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (IOException e) {
            logger.error("Local extract IO error: {}", e.getMessage());
            return ResponseEntity.status(500).body(Map.of("message", "Failed to extract document: " + e.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<?> listDocuments(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        List<Document> docs = documentRepository.findByUserIdOrderByUploadedAtDesc(userPrincipal.getId());
        List<DocumentDto> dtos = docs.stream().map(d -> new DocumentDto(
                d.getId(),
                d.getFileName(),
                d.getPageCount(),
                d.getChunkCount(),
                d.getFileSize(),
                d.getUploadedAt()
        )).toList();

        return ResponseEntity.ok(Map.of("documents", dtos));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteDocument(@PathVariable String id,
                                            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Document doc = documentRepository.findByIdAndUserId(id, userPrincipal.getId())
                .orElse(null);

        if (doc == null) {
            return ResponseEntity.status(404).body(Map.of("message", "Document not found"));
        }

        try {
            File f = new File(doc.getFilePath());
            if (f.exists()) {
                f.delete();
            }
        } catch (Exception e) {
            logger.warn("Could not delete file from disk: {}", e.getMessage());
        }

        documentPageRepository.deleteByDocId(id);
        documentRepository.delete(doc);

        // Remove chunks from persistent SimpleVectorStore
        try {
            persistentVectorStore.deleteByDocId(id);
        } catch (Exception e) {
            logger.warn("Error deleting vectors: {}", e.getMessage());
        }

        return ResponseEntity.ok(Map.of("status", "ok", "deletedDocId", id));
    }

    @GetMapping("/{docId}/page/{pageNumber}")
    public ResponseEntity<?> getPageContent(@PathVariable String docId,
                                            @PathVariable int pageNumber,
                                            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Document doc = documentRepository.findByIdAndUserId(docId, userPrincipal.getId())
                .orElse(null);

        if (doc == null) {
            return ResponseEntity.status(404).body(Map.of("message", "Document not found"));
        }

        DocumentPage page = documentPageRepository.findByDocIdAndPageNumber(docId, pageNumber)
                .orElse(null);

        if (page == null) {
            return ResponseEntity.status(404).body(Map.of("message", "Page content not found"));
        }

        PageResponseDto pageDto = new PageResponseDto(docId, doc.getFileName(), pageNumber, page.getPageText());
        return ResponseEntity.ok(Map.of("page", pageDto));
    }
}
