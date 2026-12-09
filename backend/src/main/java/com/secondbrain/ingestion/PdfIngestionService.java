package com.secondbrain.ingestion;

import com.secondbrain.config.PersistentVectorStore;
import com.secondbrain.dto.DocumentDto;
import com.secondbrain.model.Document;
import com.secondbrain.model.DocumentPage;
import com.secondbrain.repository.DocumentPageRepository;
import com.secondbrain.repository.DocumentRepository;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;

@Service
public class PdfIngestionService {
    private static final Logger logger = LoggerFactory.getLogger(PdfIngestionService.class);
    private static final Set<String> IMAGE_EXTENSIONS = Set.of(".png", ".jpg", ".jpeg", ".webp");

    private final DocumentRepository documentRepository;
    private final DocumentPageRepository documentPageRepository;
    private final TextChunker textChunker;
    private final PersistentVectorStore persistentVectorStore;
    private final OfflineOcrService offlineOcrService;

    @Value("${app.uploads-dir:./data/uploads}")
    private String uploadsDir;

    @Value("${app.quotas.max-documents-per-user:2}")
    private int maxDocsPerUser;

    @Value("${app.quotas.max-chunks-per-user:1000}")
    private int maxChunksPerUser;

    @Value("${app.ocr.min-digital-chars:25}")
    private int minDigitalChars;

    public PdfIngestionService(DocumentRepository documentRepository,
                               DocumentPageRepository documentPageRepository,
                               TextChunker textChunker,
                               PersistentVectorStore persistentVectorStore,
                               OfflineOcrService offlineOcrService) {
        this.documentRepository = documentRepository;
        this.documentPageRepository = documentPageRepository;
        this.textChunker = textChunker;
        this.persistentVectorStore = persistentVectorStore;
        this.offlineOcrService = offlineOcrService;
    }

    @Transactional
    public DocumentDto ingestPdf(MultipartFile file, Long userId) throws IOException {
        return ingestPdf(file, userId, false, "AUTO", null, null, null);
    }

    @Transactional
    public DocumentDto ingestPdf(MultipartFile file, Long userId, boolean forceReindex) throws IOException {
        return ingestPdf(file, userId, forceReindex, "AUTO", null, null, null);
    }

    @Transactional
    public DocumentDto ingestPdf(MultipartFile file,
                                 Long userId,
                                 boolean forceReindex,
                                 String ocrMode,
                                 String onlineBaseUrl,
                                 String onlineModel,
                                 String onlineApiKey) throws IOException {
        String originalFilename = file.getOriginalFilename();
        if (originalFilename == null) {
            throw new IllegalArgumentException("Filename is required.");
        }

        String lowerName = originalFilename.toLowerCase(Locale.ROOT);
        boolean isPdf = lowerName.endsWith(".pdf");
        boolean isImage = IMAGE_EXTENSIONS.stream().anyMatch(lowerName::endsWith);

        if (!isPdf && !isImage) {
            throw new IllegalArgumentException("Only PDF documents or note images (PNG, JPG, WEBP) are supported.");
        }

        String normalizedMode = (ocrMode == null || ocrMode.isBlank())
                ? "AUTO"
                : ocrMode.trim().toUpperCase(Locale.ROOT);
        boolean hasOnlineKey = onlineApiKey != null && !onlineApiKey.isBlank();
        boolean tryOnline = ("ONLINE".equals(normalizedMode) || "AUTO".equals(normalizedMode)) && hasOnlineKey;

        byte[] fileBytes = file.getBytes();

        // 1. Calculate SHA-256 hash
        String fileHash;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = md.digest(fileBytes);
            StringBuilder sb = new StringBuilder();
            for (byte b : hashBytes) {
                sb.append(String.format("%02x", b));
            }
            fileHash = sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("SHA-256 algorithm unavailable", e);
        }

        // 2. Duplicate Detection
        Optional<Document> existingOpt = documentRepository.findByUserIdAndFileHash(userId, fileHash);
        if (existingOpt.isPresent()) {
            Document existing = existingOpt.get();
            if (!forceReindex) {
                logger.warn("Duplicate document detected for user {}: '{}' (hash: {})", userId, originalFilename, fileHash);
                throw new DuplicateDocumentException(existing);
            } else {
                logger.info("forceReindex=true: Removing previous document {} before re-indexing", existing.getId());
                documentPageRepository.deleteByDocId(existing.getId());
                documentRepository.delete(existing);
                persistentVectorStore.deleteByDocId(existing.getId());
            }
        }

        // 3. User Storage & Chunk Quota Check
        long userDocCount = documentRepository.countByUserId(userId);
        if (userDocCount >= maxDocsPerUser) {
            throw new IllegalStateException("Document limit reached (" + maxDocsPerUser + " documents max). Please delete old documents to upload new ones.");
        }

        long userChunkCount = documentRepository.sumChunksByUserId(userId);
        if (userChunkCount >= maxChunksPerUser) {
            throw new IllegalStateException("Storage chunk quota exceeded (" + maxChunksPerUser + " chunks max). Please remove unused documents.");
        }

        String docId = UUID.randomUUID().toString();
        File uploadFolder = new File(uploadsDir);
        if (!uploadFolder.exists()) {
            uploadFolder.mkdirs();
        }

        File targetFile = new File(uploadFolder, docId + "_" + originalFilename);
        try (FileOutputStream fos = new FileOutputStream(targetFile)) {
            fos.write(fileBytes);
        }

        boolean completed = false;
        try {
            List<DocumentPage> pagesToSave = new ArrayList<>();
            List<org.springframework.ai.document.Document> aiDocuments = new ArrayList<>();
            Boolean visionAvailable = null;
            boolean usedDigital = false;
            boolean usedOnlineOcr = false;
            boolean usedOfflineOcr = false;
            boolean onlineFallbackUsed = false;

            int pageCount;
            if (isImage) {
                pageCount = 1;
                String mimeType = guessImageMimeType(lowerName);
                OcrOutcome outcome = runImageOcr(
                        fileBytes, mimeType, tryOnline, normalizedMode,
                        onlineBaseUrl, onlineModel, onlineApiKey, visionAvailable
                );
                visionAvailable = outcome.visionAvailable;
                usedOnlineOcr |= outcome.usedOnline;
                usedOfflineOcr |= outcome.usedOffline;
                onlineFallbackUsed |= outcome.fallbackToOffline;

                pagesToSave.add(new DocumentPage(docId, 1, outcome.text));
                addChunksForPage(aiDocuments, outcome.text, userId, docId, originalFilename, 1);
            } else {
                try (PDDocument pdDocument = Loader.loadPDF(fileBytes)) {
                    pageCount = pdDocument.getNumberOfPages();
                    PDFTextStripper stripper = new PDFTextStripper();
                    PDFRenderer renderer = null;

                    for (int p = 1; p <= pageCount; p++) {
                        if (Thread.currentThread().isInterrupted()) {
                            throw new IOException("Document ingestion was interrupted.");
                        }
                        stripper.setStartPage(p);
                        stripper.setEndPage(p);
                        String pageText = stripper.getText(pdDocument).trim();

                        if (pageText.length() >= minDigitalChars) {
                            usedDigital = true;
                        } else {
                            // Low-text or handwritten/scanned page -> run Online/Offline Vision OCR
                            if (renderer == null) {
                                renderer = new PDFRenderer(pdDocument);
                            }
                            logger.info("Page {} of '{}' has {} chars (< {}); running Vision OCR (mode={})",
                                    p, originalFilename, pageText.length(), minDigitalChars, normalizedMode);
                            BufferedImage bim = renderer.renderImageWithDPI(p - 1, 150f, ImageType.RGB);
                            ByteArrayOutputStream baos = new ByteArrayOutputStream();
                            ImageIO.write(bim, "png", baos);

                            OcrOutcome outcome = runImageOcr(
                                    baos.toByteArray(), "image/png", tryOnline, normalizedMode,
                                    onlineBaseUrl, onlineModel, onlineApiKey, visionAvailable
                            );
                            visionAvailable = outcome.visionAvailable;
                            usedOnlineOcr |= outcome.usedOnline;
                            usedOfflineOcr |= outcome.usedOffline;
                            onlineFallbackUsed |= outcome.fallbackToOffline;

                            if (!outcome.text.isBlank()) {
                                pageText = pageText.isEmpty() ? outcome.text : (pageText + "\n" + outcome.text);
                            }
                        }

                        pagesToSave.add(new DocumentPage(docId, p, pageText));
                        addChunksForPage(aiDocuments, pageText, userId, docId, originalFilename, p);
                    }
                }
            }

            // Prevent silently storing empty 0-chunk handwritten/scanned files
            if (aiDocuments.isEmpty()) {
                boolean hasVision = Boolean.TRUE.equals(visionAvailable);
                if (!hasVision && !tryOnline) {
                    throw new IllegalArgumentException(
                            "No readable text found (this looks like a handwritten or scanned file). " +
                            "To enable 100% offline handwriting OCR, pull the local vision model: ollama pull " +
                            offlineOcrService.getVisionModel()
                    );
                }
                throw new IllegalArgumentException(
                        "No readable text could be extracted from this handwritten/scanned file. Please upload a clearer scan or typed PDF."
                );
            }

            // Save raw pages for citation inspector
            documentPageRepository.saveAll(pagesToSave);

            // Vectorize and embed with Ollama (nomic-embed-text) into persistent SimpleVectorStore
            persistentVectorStore.add(aiDocuments);
            logger.info("Indexed {} chunks for doc '{}' into persistent SimpleVectorStore", aiDocuments.size(), originalFilename);

            // Save document metadata with fileHash
            Document document = new Document(
                    docId,
                    userId,
                    originalFilename,
                    targetFile.getAbsolutePath(),
                    pageCount,
                    aiDocuments.size(),
                    file.getSize(),
                    fileHash
            );
            documentRepository.save(document);

            DocumentDto dto = new DocumentDto(
                    document.getId(),
                    document.getFileName(),
                    document.getPageCount(),
                    document.getChunkCount(),
                    document.getFileSize(),
                    document.getUploadedAt()
            );
            dto.setExtractionMethod(buildExtractionLabel(usedDigital, usedOnlineOcr, usedOfflineOcr, onlineFallbackUsed, normalizedMode, hasOnlineKey));
            completed = true;
            return dto;
        } finally {
            if (!completed && targetFile.exists()) {
                targetFile.delete();
                logger.info("Cleaned up incomplete upload file '{}'", targetFile.getName());
            }
        }
    }

    private OcrOutcome runImageOcr(byte[] imageBytes,
                                   String mimeType,
                                   boolean tryOnline,
                                   String normalizedMode,
                                   String onlineBaseUrl,
                                   String onlineModel,
                                   String onlineApiKey,
                                   Boolean cachedVisionAvailable) {
        String text = "";
        boolean usedOnline = false;
        boolean usedOffline = false;
        boolean fallbackToOffline = false;
        Boolean visionAvailable = cachedVisionAvailable;

        if (tryOnline) {
            text = offlineOcrService.transcribeImageOnline(imageBytes, mimeType, onlineBaseUrl, onlineModel, onlineApiKey);
            if (!text.isBlank()) {
                usedOnline = true;
                return new OcrOutcome(text, true, false, false, visionAvailable);
            }
            fallbackToOffline = true;
        } else if ("ONLINE".equals(normalizedMode)) {
            // Online requested without saved API key -> fallback to offline
            fallbackToOffline = true;
        }

        if (visionAvailable == null) {
            visionAvailable = offlineOcrService.isVisionModelAvailable();
        }
        if (visionAvailable) {
            text = offlineOcrService.transcribeImage(imageBytes);
            if (!text.isBlank()) {
                usedOffline = true;
            }
        }

        return new OcrOutcome(text, usedOnline, usedOffline, fallbackToOffline, visionAvailable);
    }

    private String buildExtractionLabel(boolean usedDigital,
                                        boolean usedOnlineOcr,
                                        boolean usedOfflineOcr,
                                        boolean onlineFallbackUsed,
                                        String normalizedMode,
                                        boolean hasOnlineKey) {
        List<String> parts = new ArrayList<>();
        if (usedDigital) parts.add("PDFTextStripper");
        if (usedOnlineOcr) parts.add("Online AI Vision");
        if (usedOfflineOcr) {
            String offlineLabel = "Offline Vision (" + offlineOcrService.getVisionModel() + ")";
            if (onlineFallbackUsed && ("ONLINE".equals(normalizedMode) || hasOnlineKey)) {
                offlineLabel += " [fallback from Online]";
            }
            parts.add(offlineLabel);
        }
        return parts.isEmpty() ? "PDFTextStripper" : String.join(" + ", parts);
    }

    private String guessImageMimeType(String lowerName) {
        if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) return "image/jpeg";
        if (lowerName.endsWith(".webp")) return "image/webp";
        return "image/png";
    }

    private void addChunksForPage(List<org.springframework.ai.document.Document> aiDocuments,
                                  String pageText,
                                  Long userId,
                                  String docId,
                                  String fileName,
                                  int pageNumber) {
        if (pageText == null || pageText.trim().isEmpty()) {
            return;
        }
        List<String> chunks = textChunker.chunkText(pageText);
        for (int cIdx = 0; cIdx < chunks.size(); cIdx++) {
            String chunkText = chunks.get(cIdx);
            Map<String, Object> metadata = new HashMap<>();
            metadata.put("userId", userId.toString());
            metadata.put("sourceType", "PDF");
            metadata.put("docId", docId);
            metadata.put("fileName", fileName);
            metadata.put("pageNumber", pageNumber);
            metadata.put("chunkIndex", cIdx);

            aiDocuments.add(new org.springframework.ai.document.Document(chunkText, metadata));
        }
    }

    /**
     * Stateless extraction for User Side (browser IndexedDB) documents.
     * Nothing is persisted to MySQL, disk, or server vector store.
     */
    public Map<String, Object> extractPagesStateless(MultipartFile file,
                                                     String ocrMode,
                                                     String onlineBaseUrl,
                                                     String onlineModel,
                                                     String onlineApiKey) throws IOException {
        String originalFilename = file.getOriginalFilename();
        if (originalFilename == null) {
            throw new IllegalArgumentException("Filename is required.");
        }

        String lowerName = originalFilename.toLowerCase(Locale.ROOT);
        boolean isPdf = lowerName.endsWith(".pdf");
        boolean isImage = IMAGE_EXTENSIONS.stream().anyMatch(lowerName::endsWith);
        if (!isPdf && !isImage) {
            throw new IllegalArgumentException("Only PDF documents or note images (PNG, JPG, WEBP) are supported.");
        }

        String normalizedMode = (ocrMode == null || ocrMode.isBlank()) ? "AUTO" : ocrMode.trim().toUpperCase(Locale.ROOT);
        boolean hasOnlineKey = onlineApiKey != null && !onlineApiKey.isBlank();
        boolean tryOnline = ("ONLINE".equals(normalizedMode) || "AUTO".equals(normalizedMode)) && hasOnlineKey;

        byte[] fileBytes = file.getBytes();
        List<Map<String, Object>> pages = new ArrayList<>();
        Boolean visionAvailable = null;
        boolean usedDigital = false;
        boolean usedOnlineOcr = false;
        boolean usedOfflineOcr = false;
        boolean onlineFallbackUsed = false;
        int totalChunks = 0;

        if (isImage) {
            OcrOutcome outcome = runImageOcr(
                    fileBytes, guessImageMimeType(lowerName), tryOnline, normalizedMode,
                    onlineBaseUrl, onlineModel, onlineApiKey, visionAvailable
            );
            usedOnlineOcr |= outcome.usedOnline;
            usedOfflineOcr |= outcome.usedOffline;
            onlineFallbackUsed |= outcome.fallbackToOffline;
            if (!outcome.text.isBlank()) {
                pages.add(Map.of("pageNumber", 1, "text", outcome.text));
                totalChunks += textChunker.chunkText(outcome.text).size();
            }
        } else {
            try (PDDocument pdDocument = Loader.loadPDF(fileBytes)) {
                int pageCount = pdDocument.getNumberOfPages();
                PDFTextStripper stripper = new PDFTextStripper();
                PDFRenderer renderer = null;

                for (int p = 1; p <= pageCount; p++) {
                    if (Thread.currentThread().isInterrupted()) {
                        throw new IOException("Extraction interrupted.");
                    }
                    stripper.setStartPage(p);
                    stripper.setEndPage(p);
                    String pageText = stripper.getText(pdDocument).trim();

                    if (pageText.length() >= minDigitalChars) {
                        usedDigital = true;
                    } else {
                        if (renderer == null) {
                            renderer = new PDFRenderer(pdDocument);
                        }
                        BufferedImage bim = renderer.renderImageWithDPI(p - 1, 150f, ImageType.RGB);
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        ImageIO.write(bim, "png", baos);
                        OcrOutcome outcome = runImageOcr(
                                baos.toByteArray(), "image/png", tryOnline, normalizedMode,
                                onlineBaseUrl, onlineModel, onlineApiKey, visionAvailable
                        );
                        visionAvailable = outcome.visionAvailable;
                        usedOnlineOcr |= outcome.usedOnline;
                        usedOfflineOcr |= outcome.usedOffline;
                        onlineFallbackUsed |= outcome.fallbackToOffline;
                        if (!outcome.text.isBlank()) {
                            pageText = pageText.isEmpty() ? outcome.text : (pageText + "\n" + outcome.text);
                        }
                    }

                    if (!pageText.isBlank()) {
                        pages.add(Map.of("pageNumber", p, "text", pageText));
                        totalChunks += textChunker.chunkText(pageText).size();
                    }
                }
            }
        }

        if (pages.isEmpty()) {
            throw new IllegalArgumentException("No readable text could be extracted from this file.");
        }

        Map<String, Object> result = new HashMap<>();
        result.put("fileName", originalFilename);
        result.put("pageCount", pages.size());
        result.put("chunkCount", totalChunks);
        result.put("fileSize", file.getSize());
        result.put("extractionMethod", buildExtractionLabel(usedDigital, usedOnlineOcr, usedOfflineOcr, onlineFallbackUsed, normalizedMode, hasOnlineKey));
        result.put("pages", pages);
        return result;
    }

    private record OcrOutcome(String text, boolean usedOnline, boolean usedOffline, boolean fallbackToOffline, Boolean visionAvailable) {}
}
