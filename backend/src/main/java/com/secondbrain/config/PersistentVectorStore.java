package com.secondbrain.config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.secondbrain.model.VectorChunkEntity;
import com.secondbrain.repository.VectorChunkRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.vectorstore.SimpleVectorStore;
import org.springframework.ai.vectorstore.SimpleVectorStoreContent;

import java.io.File;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class PersistentVectorStore extends SimpleVectorStore {
    private static final Logger logger = LoggerFactory.getLogger(PersistentVectorStore.class);

    private final File vectorStoreFile;
    private final VectorChunkRepository vectorChunkRepository;
    private final ObjectMapper objectMapper;

    public PersistentVectorStore(EmbeddingModel embeddingModel,
                                 File vectorStoreFile,
                                 VectorChunkRepository vectorChunkRepository) {
        super(SimpleVectorStore.builder(embeddingModel));
        this.vectorStoreFile = vectorStoreFile;
        this.vectorChunkRepository = vectorChunkRepository;
        this.objectMapper = new ObjectMapper();
        loadFromDbOrDisk();
    }

    public synchronized void loadFromDbOrDisk() {
        try {
            if (vectorChunkRepository != null) {
                List<VectorChunkEntity> dbRows = vectorChunkRepository.findAll();
                if (!dbRows.isEmpty()) {
                    for (VectorChunkEntity row : dbRows) {
                        try {
                            float[] emb = objectMapper.readValue(row.getEmbeddingJson(), float[].class);
                            Map<String, Object> meta = row.getMetadataJson() != null && !row.getMetadataJson().isBlank()
                                    ? objectMapper.readValue(row.getMetadataJson(), new TypeReference<>() {})
                                    : new HashMap<>();
                            SimpleVectorStoreContent content = new SimpleVectorStoreContent(
                                    row.getId(),
                                    row.getContent(),
                                    meta,
                                    emb
                            );
                            this.store.put(row.getId(), content);
                        } catch (Exception ex) {
                            logger.warn("Skipping corrupted DB vector chunk {}: {}", row.getId(), ex.getMessage());
                        }
                    }
                    logger.info("Loaded {} vector chunks from MySQL database (vector_chunks)", this.store.size());
                    return;
                }
            }
        } catch (Exception e) {
            logger.warn("Could not load vector chunks from database ({}), falling back to disk", e.getMessage());
        }

        // Fallback / one-time migration from disk JSON if DB table is empty
        if (vectorStoreFile != null && vectorStoreFile.exists() && vectorStoreFile.length() > 0) {
            try {
                this.load(vectorStoreFile);
                logger.info("Loaded {} vectors from disk ({}); syncing to MySQL...", this.store.size(), vectorStoreFile.getAbsolutePath());
                syncAllToDb();
            } catch (Exception e) {
                logger.error("Failed to load vectors from {}: {}", vectorStoreFile.getAbsolutePath(), e.getMessage());
            }
        } else {
            logger.info("No vector chunks in DB or disk yet. Initialized empty vector store.");
        }
    }

    private void syncAllToDb() {
        if (vectorChunkRepository == null || this.store.isEmpty()) return;
        List<VectorChunkEntity> entities = new ArrayList<>();
        for (SimpleVectorStoreContent content : this.store.values()) {
            VectorChunkEntity entity = toEntity(content);
            if (entity != null) entities.add(entity);
        }
        if (!entities.isEmpty()) {
            vectorChunkRepository.saveAll(entities);
        }
    }

    private void saveNewDocsToDb(List<Document> documents) {
        if (vectorChunkRepository == null || documents == null || documents.isEmpty()) return;
        List<VectorChunkEntity> entities = new ArrayList<>();
        for (Document doc : documents) {
            SimpleVectorStoreContent content = this.store.get(doc.getId());
            if (content != null) {
                VectorChunkEntity entity = toEntity(content);
                if (entity != null) entities.add(entity);
            }
        }
        if (!entities.isEmpty()) {
            vectorChunkRepository.saveAll(entities);
        }
    }

    private VectorChunkEntity toEntity(SimpleVectorStoreContent content) {
        try {
            Map<String, Object> meta = content.getMetadata() != null ? content.getMetadata() : Collections.emptyMap();
            String uidStr = meta.containsKey("userId") ? String.valueOf(meta.get("userId")) : null;
            if (uidStr == null || uidStr.isBlank()) return null;

            VectorChunkEntity entity = new VectorChunkEntity();
            entity.setId(content.getId());
            entity.setUserId(Long.parseLong(uidStr));
            entity.setDocId(meta.get("docId") != null ? String.valueOf(meta.get("docId")) : null);
            entity.setSourceType(meta.get("sourceType") != null ? String.valueOf(meta.get("sourceType")) : "PDF");
            entity.setThreadId(meta.get("threadId") != null ? String.valueOf(meta.get("threadId")) : null);
            entity.setFileName(meta.get("fileName") != null ? String.valueOf(meta.get("fileName")) : null);
            int pageNum = meta.get("pageNumber") instanceof Number n ? n.intValue() : 1;
            entity.setPageNumber(pageNum);
            entity.setContent(content.getText() != null ? content.getText() : "");
            entity.setEmbeddingJson(objectMapper.writeValueAsString(content.getEmbedding()));
            entity.setMetadataJson(objectMapper.writeValueAsString(meta));
            return entity;
        } catch (Exception e) {
            logger.warn("Failed to serialize vector chunk {}: {}", content.getId(), e.getMessage());
            return null;
        }
    }

    public synchronized void persistToDisk() {
        if (vectorStoreFile == null) return;
        try {
            File parent = vectorStoreFile.getParentFile();
            if (parent != null && !parent.exists()) {
                parent.mkdirs();
            }
            this.save(vectorStoreFile);
        } catch (Exception e) {
            logger.debug("Optional disk vector backup skipped ({}): {}", vectorStoreFile.getAbsolutePath(), e.getMessage());
        }
    }

    @Override
    public void add(List<Document> documents) {
        super.add(documents);
        saveNewDocsToDb(documents);
        persistToDisk();
    }

    @Override
    public void delete(List<String> idList) {
        super.delete(idList);
        if (vectorChunkRepository != null && idList != null && !idList.isEmpty()) {
            vectorChunkRepository.deleteAllByIdInBatch(idList);
        }
        persistToDisk();
    }

    public synchronized void deleteByDocId(String docId) {
        if (docId == null) return;
        List<String> idsToDelete = new ArrayList<>();
        for (Map.Entry<String, SimpleVectorStoreContent> entry : this.store.entrySet()) {
            Map<String, Object> meta = entry.getValue().getMetadata();
            if (meta != null && docId.equals(meta.get("docId"))) {
                idsToDelete.add(entry.getKey());
            }
        }
        if (!idsToDelete.isEmpty()) {
            super.delete(idsToDelete);
        }
        if (vectorChunkRepository != null) {
            vectorChunkRepository.deleteByDocId(docId);
        }
        persistToDisk();
        logger.info("Deleted and purged {} vector chunks for docId: {}", idsToDelete.size(), docId);
    }

    public synchronized void deleteByUserId(Long userId) {
        if (userId == null) return;
        String uidStr = userId.toString();
        List<String> idsToDelete = new ArrayList<>();
        for (Map.Entry<String, SimpleVectorStoreContent> entry : this.store.entrySet()) {
            Map<String, Object> meta = entry.getValue().getMetadata();
            if (meta != null && uidStr.equals(String.valueOf(meta.get("userId")))) {
                idsToDelete.add(entry.getKey());
            }
        }
        if (!idsToDelete.isEmpty()) {
            super.delete(idsToDelete);
        }
        if (vectorChunkRepository != null) {
            vectorChunkRepository.deleteByUserId(userId);
        }
        persistToDisk();
        logger.info("Deleted and purged {} vector chunks for userId: {}", idsToDelete.size(), userId);
    }

    public synchronized void deleteByThreadId(String threadId) {
        if (threadId == null || threadId.isBlank()) return;
        List<String> idsToDelete = new ArrayList<>();
        for (Map.Entry<String, SimpleVectorStoreContent> entry : this.store.entrySet()) {
            Map<String, Object> meta = entry.getValue().getMetadata();
            if (meta != null && threadId.equals(String.valueOf(meta.get("threadId")))) {
                idsToDelete.add(entry.getKey());
            }
        }
        if (!idsToDelete.isEmpty()) {
            super.delete(idsToDelete);
        }
        if (vectorChunkRepository != null) {
            vectorChunkRepository.deleteByThreadId(threadId);
        }
        persistToDisk();
        logger.info("Deleted and purged {} CHAT vector chunks for threadId: {}", idsToDelete.size(), threadId);
    }

    public synchronized void deleteChatByUserId(Long userId) {
        if (userId == null) return;
        String uidStr = userId.toString();
        List<String> idsToDelete = new ArrayList<>();
        for (Map.Entry<String, SimpleVectorStoreContent> entry : this.store.entrySet()) {
            Map<String, Object> meta = entry.getValue().getMetadata();
            if (meta != null
                    && uidStr.equals(String.valueOf(meta.get("userId")))
                    && "CHAT".equalsIgnoreCase(String.valueOf(meta.get("sourceType")))) {
                idsToDelete.add(entry.getKey());
            }
        }
        if (!idsToDelete.isEmpty()) {
            super.delete(idsToDelete);
        }
        if (vectorChunkRepository != null) {
            vectorChunkRepository.deleteByUserIdAndSourceType(userId, "CHAT");
        }
        persistToDisk();
        logger.info("Deleted and purged {} CHAT vector chunks for userId: {}", idsToDelete.size(), userId);
    }

    public synchronized void indexChatTurn(Long userId,
                                            String threadId,
                                            String threadTitle,
                                            String queryId,
                                            String query,
                                            String answer) {
        if (userId == null || query == null || query.isBlank() || answer == null || answer.isBlank()) {
            return;
        }

        String trimmedAnswer = answer.trim();
        if (trimmedAnswer.length() > 1500) {
            trimmedAnswer = trimmedAnswer.substring(0, 1500) + "...";
        }
        String chunkText = "Question: " + query.trim() + "\nAnswer: " + trimmedAnswer;

        String docKey = "chat_" + (queryId != null && !queryId.isBlank() ? queryId : UUID.randomUUID().toString());
        if (this.store.containsKey(docKey)) {
            return;
        }

        Map<String, Object> metadata = new HashMap<>();
        metadata.put("userId", userId.toString());
        metadata.put("sourceType", "CHAT");
        metadata.put("threadId", threadId != null ? threadId : "");
        metadata.put("docId", "chat:" + (threadId != null ? threadId : docKey));
        metadata.put("fileName", (threadTitle != null && !threadTitle.isBlank()) ? threadTitle : "Earlier Chat");
        metadata.put("pageNumber", 0);
        metadata.put("queryId", queryId != null ? queryId : "");

        Document chatDoc = new Document(docKey, chunkText, metadata);
        try {
            List<Document> docs = List.of(chatDoc);
            super.add(docs);
            saveNewDocsToDb(docs);
            persistToDisk();
            logger.info("Indexed OFFLINE CHAT turn {} (thread={}) into DB-backed vector store", docKey, threadId);
        } catch (Exception e) {
            logger.warn("Failed to index chat turn {} into vector store: {}", docKey, e.getMessage());
        }
    }

    private static final Pattern TOKEN_PATTERN = Pattern.compile("[a-z0-9_+.#-]+");
    private static final Set<String> STOP_WORDS = Set.of(
            "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
            "in", "on", "at", "to", "for", "of", "with", "by", "from", "as",
            "and", "or", "but", "not", "this", "that", "these", "those", "it",
            "its", "what", "which", "who", "whom", "where", "when", "why", "how",
            "do", "does", "did", "can", "could", "would", "should", "will", "about",
            "into", "explain", "describe", "tell", "me", "please", "give"
    );

    /**
     * Lightweight in-memory BM25 keyword search strictly scoped to userId (and optional docFilter).
     * Zero extra RAM overhead; complements dense vector embeddings for exact terms, acronyms, and formulas.
     */
    public List<Document> keywordSearch(Long userId, String docFilter, String query, int topK) {
        if (userId == null || query == null || query.isBlank() || this.store == null || this.store.isEmpty()) {
            return Collections.emptyList();
        }

        List<String> queryTerms = tokenize(query);
        if (queryTerms.isEmpty()) {
            return Collections.emptyList();
        }

        String uidStr = userId.toString();
        boolean hasDocFilter = docFilter != null && !docFilter.isBlank();

        // 1. Filter candidate chunks strictly by userId (and optional docId)
        List<SimpleVectorStoreContent> userChunks = new ArrayList<>();
        List<List<String>> chunkTokens = new ArrayList<>();
        long totalDocLength = 0;

        for (SimpleVectorStoreContent content : this.store.values()) {
            Map<String, Object> meta = content.getMetadata();
            if (meta == null || !uidStr.equals(String.valueOf(meta.get("userId")))) {
                continue;
            }
            if (hasDocFilter && !docFilter.equals(String.valueOf(meta.get("docId")))) {
                continue;
            }
            List<String> tokens = tokenize(content.getText());
            userChunks.add(content);
            chunkTokens.add(tokens);
            totalDocLength += tokens.size();
        }

        int nDocs = userChunks.size();
        if (nDocs == 0) {
            return Collections.emptyList();
        }
        double avgDocLen = (double) totalDocLength / nDocs;
        if (avgDocLen <= 0) avgDocLen = 1.0;

        // 2. Compute document frequencies (DF) for query terms
        Set<String> uniqueQueryTerms = new LinkedHashSet<>(queryTerms);
        Map<String, Integer> dfMap = new HashMap<>();
        for (String term : uniqueQueryTerms) {
            int df = 0;
            for (List<String> tokens : chunkTokens) {
                if (tokens.contains(term)) {
                    df++;
                }
            }
            dfMap.put(term, df);
        }

        // 3. Score each chunk with BM25 (k1=1.5, b=0.75) + exact substring boost
        double k1 = 1.5;
        double b = 0.75;
        String lowerQuery = query.trim().toLowerCase();

        record ScoredDoc(SimpleVectorStoreContent content, double score) {}
        List<ScoredDoc> scored = new ArrayList<>();

        for (int i = 0; i < nDocs; i++) {
            List<String> tokens = chunkTokens.get(i);
            if (tokens.isEmpty()) continue;

            Map<String, Integer> tfMap = new HashMap<>();
            for (String tok : tokens) {
                tfMap.merge(tok, 1, Integer::sum);
            }

            double bm25 = 0.0;
            int matchedTerms = 0;
            int docLen = tokens.size();

            for (String term : uniqueQueryTerms) {
                int tf = tfMap.getOrDefault(term, 0);
                if (tf > 0) {
                    matchedTerms++;
                    int df = dfMap.getOrDefault(term, 0);
                    double idf = Math.log(1.0 + (nDocs - df + 0.5) / (df + 0.5));
                    double tfNorm = (tf * (k1 + 1.0)) / (tf + k1 * (1.0 - b + b * (docLen / avgDocLen)));
                    bm25 += idf * tfNorm;
                }
            }

            if (matchedTerms == 0) continue;

            // Coverage factor + smooth saturation into [0.0, 1.0]
            double coverage = (double) matchedTerms / uniqueQueryTerms.size();
            double normalizedScore = (bm25 / (bm25 + 2.5)) * (0.45 + 0.55 * coverage);

            String rawText = userChunks.get(i).getText();
            if (rawText != null && lowerQuery.length() >= 4 && rawText.toLowerCase().contains(lowerQuery)) {
                normalizedScore = Math.min(1.0, normalizedScore + 0.20);
            }

            scored.add(new ScoredDoc(userChunks.get(i), Math.min(1.0, normalizedScore)));
        }

        scored.sort((a, c) -> Double.compare(c.score(), a.score()));

        List<Document> results = new ArrayList<>();
        int limit = Math.min(topK, scored.size());
        for (int i = 0; i < limit; i++) {
            ScoredDoc sd = scored.get(i);
            results.add(sd.content().toDocument(sd.score()));
        }
        return results;
    }

    private List<String> tokenize(String text) {
        if (text == null || text.isBlank()) return Collections.emptyList();
        List<String> tokens = new ArrayList<>();
        Matcher m = TOKEN_PATTERN.matcher(text.toLowerCase());
        while (m.find()) {
            String tok = m.group();
            if (tok.length() >= 2 && !STOP_WORDS.contains(tok)) {
                tokens.add(tok);
            }
        }
        return tokens;
    }

    public int getVectorCount() {
        return this.store != null ? this.store.size() : 0;
    }
}
