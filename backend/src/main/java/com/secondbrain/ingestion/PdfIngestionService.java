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

    @Value("${app.quotas.max-documents-per-user:25}")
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
        return ingestPdf(file, userId, false);
    }

    @Transactional
    public DocumentDto ingestPdf(MultipartFile file, Long userId, boolean forceReindex) throws IOException {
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

        List<DocumentPage> pagesToSave = new ArrayList<>();
        List<org.springframework.ai.document.Document> aiDocuments = new ArrayList<>();
        Boolean visionAvailable = null;

        int pageCount;
        if (isImage) {
            pageCount = 1;
            visionAvailable = offlineOcrService.isVisionModelAvailable();
            if (visionAvailable) {
                logger.info("Running offline Vision OCR ({}) on uploaded image '{}'", offlineOcrService.getVisionModel(), originalFilename);
                String ocrText = offlineOcrService.transcribeImage(fileBytes);
                pagesToSave.add(new DocumentPage(docId, 1, ocrText));
                addChunksForPage(aiDocuments, ocrText, userId, docId, originalFilename, 1);
            }
        } else {
            try (PDDocument pdDocument = Loader.loadPDF(fileBytes)) {
                pageCount = pdDocument.getNumberOfPages();
                PDFTextStripper stripper = new PDFTextStripper();
                PDFRenderer renderer = null;

                for (int p = 1; p <= pageCount; p++) {
                    stripper.setStartPage(p);
                    stripper.setEndPage(p);
                    String pageText = stripper.getText(pdDocument).trim();

                    // Fallback to 100% Offline Vision OCR when a page has little/no digital text (handwritten or scanned)
                    if (pageText.length() < minDigitalChars) {
                        if (visionAvailable == null) {
                            visionAvailable = offlineOcrService.isVisionModelAvailable();
                        }
                        if (visionAvailable) {
                            if (renderer == null) {
                                renderer = new PDFRenderer(pdDocument);
                            }
                            logger.info("Page {} of '{}' has {} chars; running offline Vision OCR ({})",
                                    p, originalFilename, pageText.length(), offlineOcrService.getVisionModel());
                            BufferedImage bim = renderer.renderImageWithDPI(p - 1, 150f, ImageType.RGB);
                            ByteArrayOutputStream baos = new ByteArrayOutputStream();
                            ImageIO.write(bim, "png", baos);
                            String ocrText = offlineOcrService.transcribeImage(baos.toByteArray());
                            if (!ocrText.isBlank()) {
                                pageText = pageText.isEmpty() ? ocrText : (pageText + "\n" + ocrText);
                            }
                        }
                    }

                    pagesToSave.add(new DocumentPage(docId, p, pageText));
                    addChunksForPage(aiDocuments, pageText, userId, docId, originalFilename, p);
                }
            }
        }

        // Prevent silently storing empty 0-chunk handwritten/scanned files
        if (aiDocuments.isEmpty()) {
            targetFile.delete();
            boolean hasVision = Boolean.TRUE.equals(visionAvailable);
            if (!hasVision) {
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

        return new DocumentDto(
                document.getId(),
                document.getFileName(),
                document.getPageCount(),
                document.getChunkCount(),
                document.getFileSize(),
                document.getUploadedAt()
        );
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
            metadata.put("docId", docId);
            metadata.put("fileName", fileName);
            metadata.put("pageNumber", pageNumber);
            metadata.put("chunkIndex", cIdx);

            aiDocuments.add(new org.springframework.ai.document.Document(chunkText, metadata));
        }
    }
}
