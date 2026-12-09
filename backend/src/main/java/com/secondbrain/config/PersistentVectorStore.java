package com.secondbrain.config;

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

    public PersistentVectorStore(EmbeddingModel embeddingModel, File vectorStoreFile) {
        super(SimpleVectorStore.builder(embeddingModel));
        this.vectorStoreFile = vectorStoreFile;
        loadFromDisk();
    }

    public synchronized void loadFromDisk() {
        if (vectorStoreFile != null && vectorStoreFile.exists() && vectorStoreFile.length() > 0) {
            try {
                this.load(vectorStoreFile);
                logger.info("Successfully loaded {} vectors from disk ({})", this.store.size(), vectorStoreFile.getAbsolutePath());
            } catch (Exception e) {
                logger.error("Failed to load vectors from {}: {}", vectorStoreFile.getAbsolutePath(), e.getMessage());
            }
        } else {
            logger.info("Vector store file {} does not exist yet. Initialized empty in-memory store.",
                    vectorStoreFile != null ? vectorStoreFile.getAbsolutePath() : "null");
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
            logger.info("Saved {} vector chunks permanently to disk ({})", this.store.size(), vectorStoreFile.getAbsolutePath());
        } catch (Exception e) {
            logger.error("Failed to save vector store to {}: {}", vectorStoreFile.getAbsolutePath(), e.getMessage());
        }
    }

    @Override
    public void add(List<Document> documents) {
        super.add(documents);
        persistToDisk();
    }

    @Override
    public void delete(List<String> idList) {
        super.delete(idList);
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
            persistToDisk();
            logger.info("Deleted and purged {} vector chunks for docId: {}", idsToDelete.size(), docId);
        }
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
            persistToDisk();
            logger.info("Deleted and purged {} vector chunks for userId: {}", idsToDelete.size(), userId);
        }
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
            persistToDisk();
            logger.info("Deleted and purged {} CHAT vector chunks for threadId: {}", idsToDelete.size(), threadId);
        }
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
            persistToDisk();
            logger.info("Deleted and purged {} CHAT vector chunks for userId: {}", idsToDelete.size(), userId);
        }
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
            return; // already indexed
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
            super.add(List.of(chatDoc));
            persistToDisk();
            logger.info("Indexed OFFLINE CHAT turn {} (thread={}) into persistent vector store", docKey, threadId);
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
