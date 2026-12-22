package com.secondbrain.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.secondbrain.config.OllamaStatusService;
import com.secondbrain.config.PersistentVectorStore;
import com.secondbrain.dto.CitationDto;
import com.secondbrain.dto.FeedbackRequest;
import com.secondbrain.dto.QueryRequest;
import com.secondbrain.dto.QueryResponse;
import com.secondbrain.dto.StatsDto;
import com.secondbrain.generation.GroundedGenerationService;
import com.secondbrain.model.ChatThread;
import com.secondbrain.model.QueryLog;
import com.secondbrain.repository.ChatThreadRepository;
import com.secondbrain.repository.QueryLogRepository;
import com.secondbrain.retrieval.RetrievalService;
import com.secondbrain.security.UserPrincipal;
import jakarta.validation.Valid;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.hwpf.HWPFDocument;
import org.apache.poi.hwpf.extractor.WordExtractor;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.ai.document.Document;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api")
public class QueryController {

    private final RetrievalService retrievalService;
    private final GroundedGenerationService groundedGenerationService;
    private final QueryLogRepository queryLogRepository;
    private final ChatThreadRepository chatThreadRepository;
    private final PersistentVectorStore persistentVectorStore;
    private final OllamaStatusService ollamaStatusService;
    private final ObjectMapper objectMapper;

    public QueryController(RetrievalService retrievalService,
            GroundedGenerationService groundedGenerationService,
            QueryLogRepository queryLogRepository,
            ChatThreadRepository chatThreadRepository,
            PersistentVectorStore persistentVectorStore,
            OllamaStatusService ollamaStatusService) {
        this.retrievalService = retrievalService;
        this.groundedGenerationService = groundedGenerationService;
        this.queryLogRepository = queryLogRepository;
        this.chatThreadRepository = chatThreadRepository;
        this.persistentVectorStore = persistentVectorStore;
        this.ollamaStatusService = ollamaStatusService;
        this.objectMapper = new ObjectMapper();
    }

    private String generateThreadTitle(String query) {
        if (query == null || query.isBlank()) {
            return "New Study Chat";
        }
        String clean = query.trim().replaceAll("\\s+", " ");
        return clean.length() > 60 ? clean.substring(0, 57) + "..." : clean;
    }

    private List<CitationDto> parseCitations(String citationsJson) {
        if (citationsJson == null || citationsJson.isBlank()) {
            return Collections.emptyList();
        }
        try {
            return objectMapper.readValue(citationsJson, new TypeReference<>() {
            });
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }

    private Map<String, Object> toTurnMap(QueryLog l) {
        Map<String, Object> item = new HashMap<>();
        item.put("id", l.getId());
        item.put("threadId", l.getThreadId());
        item.put("queryText", l.getQueryText());
        item.put("responseText", l.getResponseText());
        item.put("docFilter", l.getDocFilter());
        item.put("retrievalMs", l.getRetrievalMs());
        item.put("generationMs", l.getGenerationMs());
        item.put("totalLatencyMs", Math.round((l.getRetrievalMs() + l.getGenerationMs()) * 10.0) / 10.0);
        item.put("refused", l.isRefused());
        item.put("topSimilarityScore", l.getTopSimilarityScore());
        item.put("studyMode", l.getStudyMode());
        item.put("feedback", l.getFeedback());
        item.put("createdAt", l.getCreatedAt());
        item.put("citations", parseCitations(l.getCitationsJson()));
        return item;
    }

    private void mergeLocalChunks(List<Document> chunks, List<QueryRequest.LocalChunkDto> localChunks, Integer customTopK) {
        if (localChunks == null || localChunks.isEmpty()) {
            return;
        }
        for (QueryRequest.LocalChunkDto lc : localChunks) {
            if (lc.getText() == null || lc.getText().isBlank()) continue;
            Map<String, Object> meta = new HashMap<>();
            meta.put("docId", lc.getDocId() != null ? lc.getDocId() : "local");
            meta.put("fileName", lc.getFileName() != null ? lc.getFileName() : "Local Document");
            meta.put("pageNumber", lc.getPageNumber());
            meta.put("sourceType", "LOCAL");
            Document doc = Document.builder()
                    .id("local_" + UUID.randomUUID())
                    .text(lc.getText())
                    .metadata(meta)
                    .score(lc.getScore())
                    .build();
            chunks.add(doc);
        }
        chunks.sort((a, b) -> Double.compare(
                b.getScore() != null ? b.getScore() : 0.0,
                a.getScore() != null ? a.getScore() : 0.0
        ));
        int limit = (customTopK != null && customTopK >= 1 && customTopK <= 20) ? customTopK : 5;
        if (chunks.size() > limit) {
            chunks.subList(limit, chunks.size()).clear();
        }
    }

    private String normalizeMode(String mode) {
        if ("ONLINE".equalsIgnoreCase(mode)) return "ONLINE";
        if ("AUTO".equalsIgnoreCase(mode)) return "AUTO";
        return "OFFLINE";
    }

    private ChatThread resolveOrCreateThread(Long userId, QueryRequest request) {
        String reqMode = normalizeMode(request.getMode());
        ChatThread thread = null;
        if (request.getThreadId() != null && !request.getThreadId().isBlank()) {
            thread = chatThreadRepository.findByIdAndUserId(request.getThreadId(), userId).orElse(null);
        }
        if (thread == null) {
            thread = new ChatThread(
                    UUID.randomUUID().toString(),
                    userId,
                    generateThreadTitle(request.getQuery()));
            thread.setMode(reqMode);
        } else {
            thread.setUpdatedAt(LocalDateTime.now());
            thread.setMode(reqMode);
        }
        return chatThreadRepository.save(thread);
    }

    private List<QueryLog> getRecentTurns(Long userId, String threadId) {
        if (threadId == null || threadId.isBlank()) {
            return Collections.emptyList();
        }
        List<QueryLog> allTurns = queryLogRepository.findByUserIdAndThreadIdOrderByCreatedAtAsc(userId, threadId);
        if (allTurns.size() <= 3) {
            return allTurns;
        }
        return allTurns.subList(allTurns.size() - 3, allTurns.size());
    }

    private String buildContextualSearchQuery(String query, List<QueryLog> recentTurns) {
        if (recentTurns == null || recentTurns.isEmpty() || query == null) {
            return query;
        }
        String trimmed = query.trim();
        String lower = trimmed.toLowerCase();
        boolean looksLikeFollowUp = trimmed.split("\\s+").length <= 7
                || lower.matches(".*\\b(it|that|this|they|them|those|these|point|more|explain|elaborate|compare|example|why|how)\\b.*");
        if (!looksLikeFollowUp) {
            return trimmed;
        }
        QueryLog lastTurn = recentTurns.get(recentTurns.size() - 1);
        String prevQ = lastTurn.getQueryText() != null ? lastTurn.getQueryText().trim() : "";
        return prevQ.isEmpty() ? trimmed : prevQ + " " + trimmed;
    }

    @PostMapping("/query")
    public ResponseEntity<?> answerQuery(@Valid @RequestBody QueryRequest request,
            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        ChatThread thread = resolveOrCreateThread(userId, request);
        List<QueryLog> recentTurns = getRecentTurns(userId, thread.getId());
        boolean isOnline = "ONLINE".equalsIgnoreCase(request.getMode());
        boolean skipSavedDocRetrieval = isOnline && (request.getDocFilter() == null || "__NONE__".equals(request.getDocFilter()));
        String effectiveDocFilter = skipSavedDocRetrieval ? null : request.getDocFilter();

        List<Document> chunks = new ArrayList<>();
        double retrievalMs = 0.0;
        boolean isLocalOnlyFilter = effectiveDocFilter != null && effectiveDocFilter.startsWith("local-");
        if (!skipSavedDocRetrieval && !isLocalOnlyFilter && ollamaStatusService.isOllamaReachable()) {
            String searchQuery = buildContextualSearchQuery(request.getQuery(), recentTurns);
            long t0 = System.currentTimeMillis();
            chunks.addAll(retrievalService.retrieveRelevantChunks(
                    userId,
                    searchQuery,
                    effectiveDocFilter,
                    request.getTopK(),
                    request.getSimilarityThreshold()));
            long t1 = System.currentTimeMillis();
            retrievalMs = (double) (t1 - t0);
        }
        if (!skipSavedDocRetrieval) {
            mergeLocalChunks(chunks, request.getLocalContextChunks(), request.getTopK());
        }

        QueryResponse response = groundedGenerationService.generateAnswer(
                userId,
                thread.getId(),
                request.getQuery(),
                effectiveDocFilter,
                chunks,
                recentTurns,
                retrievalMs,
                request.getStudyMode(),
                request);
        response.setThreadId(thread.getId());
        response.setThreadTitle(thread.getTitle());

        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/query/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamQuery(@Valid @RequestBody QueryRequest request,
            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        ChatThread thread = resolveOrCreateThread(userId, request);
        List<QueryLog> recentTurns = getRecentTurns(userId, thread.getId());
        boolean isOnline = "ONLINE".equalsIgnoreCase(request.getMode());
        boolean skipSavedDocRetrieval = isOnline && (request.getDocFilter() == null || "__NONE__".equals(request.getDocFilter()));
        String effectiveDocFilter = skipSavedDocRetrieval ? null : request.getDocFilter();

        List<Document> chunks = new ArrayList<>();
        double retrievalMs = 0.0;
        boolean isLocalOnlyFilter = effectiveDocFilter != null && effectiveDocFilter.startsWith("local-");
        if (!skipSavedDocRetrieval && !isLocalOnlyFilter && ollamaStatusService.isOllamaReachable()) {
            String searchQuery = buildContextualSearchQuery(request.getQuery(), recentTurns);
            long t0 = System.currentTimeMillis();
            chunks.addAll(retrievalService.retrieveRelevantChunks(
                    userId,
                    searchQuery,
                    effectiveDocFilter,
                    request.getTopK(),
                    request.getSimilarityThreshold()));
            long t1 = System.currentTimeMillis();
            retrievalMs = (double) (t1 - t0);
        }
        if (!skipSavedDocRetrieval) {
            mergeLocalChunks(chunks, request.getLocalContextChunks(), request.getTopK());
        }

        return groundedGenerationService.streamAnswer(
                userId,
                thread.getId(),
                thread.getTitle(),
                request.getQuery(),
                effectiveDocFilter,
                chunks,
                recentTurns,
                retrievalMs,
                request.getStudyMode(),
                request);
    }

    @PostMapping(value = "/query/extract-attachment", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> extractAttachmentText(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Attached file is empty."));
        }
        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "attachment";
        String lower = fileName.toLowerCase(Locale.ROOT);
        try {
            byte[] bytes = file.getBytes();
            String extracted;
            if (lower.endsWith(".pdf")) {
                try (PDDocument pdf = Loader.loadPDF(bytes)) {
                    PDFTextStripper stripper = new PDFTextStripper();
                    extracted = stripper.getText(pdf);
                }
            } else if (lower.endsWith(".docx")) {
                try (XWPFDocument docx = new XWPFDocument(new ByteArrayInputStream(bytes));
                     XWPFWordExtractor extractor = new XWPFWordExtractor(docx)) {
                    extracted = extractor.getText();
                }
            } else if (lower.endsWith(".doc")) {
                try (HWPFDocument doc = new HWPFDocument(new ByteArrayInputStream(bytes));
                     WordExtractor extractor = new WordExtractor(doc)) {
                    extracted = extractor.getText();
                }
            } else if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
                extracted = new String(bytes, StandardCharsets.UTF_8);
            } else {
                return ResponseEntity.badRequest().body(Map.of(
                        "message", "Unsupported file type. Attach PDF, DOC, DOCX, TXT, or an image."
                ));
            }

            String cleaned = extracted != null ? extracted.replaceAll("\\s+\\n", "\n").trim() : "";
            if (cleaned.length() > 24000) {
                cleaned = cleaned.substring(0, 24000) + "\n...[truncated for prompt size]";
            }
            return ResponseEntity.ok(Map.of(
                    "fileName", fileName,
                    "text", cleaned,
                    "charCount", cleaned.length()
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Could not read '" + fileName + "': " + e.getMessage()
            ));
        }
    }

    @PostMapping("/feedback")
    public ResponseEntity<?> submitFeedback(@RequestBody FeedbackRequest request,
            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        QueryLog log = queryLogRepository.findByIdAndUserId(request.getQueryId(), userPrincipal.getId())
                .orElse(null);

        if (log == null) {
            return ResponseEntity.status(404).body(Map.of("message", "Query record not found"));
        }

        log.setFeedback(request.getFeedback());
        queryLogRepository.save(log);

        if (request.getFeedback() == 1 && !log.isRefused()) {
            String tId = log.getThreadId();
            String tTitle = null;
            if (tId != null && !tId.isBlank()) {
                tTitle = chatThreadRepository.findByIdAndUserId(tId, userPrincipal.getId())
                        .map(ChatThread::getTitle)
                        .orElse(null);
            }
            persistentVectorStore.indexChatTurn(
                    userPrincipal.getId(),
                    tId,
                    tTitle,
                    log.getId(),
                    log.getQueryText(),
                    log.getResponseText());
        }

        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    // --- ChatGPT-Style Thread Management Endpoints ---

    @GetMapping("/threads")
    public ResponseEntity<?> listThreads(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        List<ChatThread> threads = chatThreadRepository.findByUserIdOrderByPinnedDescUpdatedAtDesc(userId);
        List<Map<String, Object>> result = new ArrayList<>();

        for (ChatThread t : threads) {
            Map<String, Object> m = new HashMap<>();
            m.put("id", t.getId());
            m.put("title", t.getTitle());
            m.put("pinned", t.isPinned());
            m.put("mode", t.getMode());
            m.put("createdAt", t.getCreatedAt());
            m.put("updatedAt", t.getUpdatedAt());
            m.put("messageCount", queryLogRepository.countByUserIdAndThreadId(userId, t.getId()));
            result.add(m);
        }

        // Include any legacy single-turn QueryLogs without a threadId so old history
        // remains accessible
        List<QueryLog> allLogs = queryLogRepository.findByUserIdOrderByCreatedAtDesc(userId);
        for (QueryLog l : allLogs) {
            if (l.getThreadId() == null || l.getThreadId().isBlank()) {
                Map<String, Object> m = new HashMap<>();
                m.put("id", l.getId());
                m.put("title", generateThreadTitle(l.getQueryText()));
                m.put("pinned", false);
                m.put("mode", "OFFLINE");
                m.put("createdAt", l.getCreatedAt());
                m.put("updatedAt", l.getCreatedAt());
                m.put("messageCount", 1L);
                m.put("legacy", true);
                result.add(m);
            }
        }

        return ResponseEntity.ok(Map.of("threads", result));
    }

    @GetMapping("/threads/search")
    public ResponseEntity<?> searchThreads(@RequestParam("q") String q,
                                           @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        String term = q != null ? q.trim() : "";
        if (term.isEmpty()) {
            return listThreads(userPrincipal);
        }
        String lowerTerm = term.toLowerCase();

        Map<String, ChatThread> threadMap = new HashMap<>();
        for (ChatThread t : chatThreadRepository.findByUserIdOrderByPinnedDescUpdatedAtDesc(userId)) {
            threadMap.put(t.getId(), t);
        }

        // Collect best match per threadId (or legacy QueryLog.id)
        Map<String, Map<String, Object>> matched = new LinkedHashMap<>();

        // 1. Match thread titles
        for (ChatThread t : threadMap.values()) {
            if (t.getTitle() != null && t.getTitle().toLowerCase().contains(lowerTerm)) {
                Map<String, Object> m = new HashMap<>();
                m.put("id", t.getId());
                m.put("title", t.getTitle());
                m.put("pinned", t.isPinned());
                m.put("mode", t.getMode());
                m.put("createdAt", t.getCreatedAt());
                m.put("updatedAt", t.getUpdatedAt());
                m.put("messageCount", queryLogRepository.countByUserIdAndThreadId(userId, t.getId()));
                m.put("matchSource", "title");
                m.put("matchSnippet", t.getTitle());
                matched.put(t.getId(), m);
            }
        }

        // 2. Full-text search across past questions, answers, and citations
        List<QueryLog> logMatches = queryLogRepository.searchUserHistory(userId, term);
        for (QueryLog l : logMatches) {
            String key = (l.getThreadId() != null && !l.getThreadId().isBlank()) ? l.getThreadId() : l.getId();
            if (matched.containsKey(key)) {
                continue;
            }

            String matchSource = "answer";
            String snippetSource = l.getResponseText();
            if (l.getQueryText() != null && l.getQueryText().toLowerCase().contains(lowerTerm)) {
                matchSource = "question";
                snippetSource = l.getQueryText();
            } else if (l.getResponseText() != null && l.getResponseText().toLowerCase().contains(lowerTerm)) {
                matchSource = "answer";
                snippetSource = l.getResponseText();
            } else if (l.getCitationsJson() != null && l.getCitationsJson().toLowerCase().contains(lowerTerm)) {
                matchSource = "citation";
                snippetSource = l.getCitationsJson();
            }

            ChatThread parent = l.getThreadId() != null ? threadMap.get(l.getThreadId()) : null;
            Map<String, Object> m = new HashMap<>();
            m.put("id", key);
            m.put("title", parent != null ? parent.getTitle() : generateThreadTitle(l.getQueryText()));
            m.put("pinned", parent != null && parent.isPinned());
            m.put("mode", parent != null ? parent.getMode() : "OFFLINE");
            m.put("createdAt", parent != null ? parent.getCreatedAt() : l.getCreatedAt());
            m.put("updatedAt", parent != null ? parent.getUpdatedAt() : l.getCreatedAt());
            m.put("messageCount", parent != null ? queryLogRepository.countByUserIdAndThreadId(userId, parent.getId()) : 1L);
            m.put("matchSource", matchSource);
            m.put("matchSnippet", extractSnippet(snippetSource, lowerTerm));
            matched.put(key, m);
        }

        return ResponseEntity.ok(Map.of("threads", new ArrayList<>(matched.values())));
    }

    private String extractSnippet(String text, String lowerTerm) {
        if (text == null || text.isBlank()) return "";
        String clean = text.replaceAll("\\s+", " ").trim();
        int idx = clean.toLowerCase().indexOf(lowerTerm);
        if (idx < 0) {
            return clean.length() > 110 ? clean.substring(0, 107) + "..." : clean;
        }
        int start = Math.max(0, idx - 35);
        int end = Math.min(clean.length(), idx + lowerTerm.length() + 65);
        String prefix = start > 0 ? "..." : "";
        String suffix = end < clean.length() ? "..." : "";
        return prefix + clean.substring(start, end) + suffix;
    }

    @GetMapping("/threads/{threadId}")
    public ResponseEntity<?> getThreadMessages(@PathVariable String threadId,
            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        ChatThread thread = chatThreadRepository.findByIdAndUserId(threadId, userId).orElse(null);

        if (thread != null) {
            List<QueryLog> logs = queryLogRepository.findByUserIdAndThreadIdOrderByCreatedAtAsc(userId, threadId);
            List<Map<String, Object>> turns = logs.stream().map(this::toTurnMap).toList();
            Map<String, Object> threadInfo = new HashMap<>();
            threadInfo.put("id", thread.getId());
            threadInfo.put("title", thread.getTitle());
            threadInfo.put("pinned", thread.isPinned());
            threadInfo.put("mode", thread.getMode());
            threadInfo.put("createdAt", thread.getCreatedAt());
            threadInfo.put("updatedAt", thread.getUpdatedAt());
            return ResponseEntity.ok(Map.of("thread", threadInfo, "messages", turns));
        }

        // Fallback for legacy single-turn QueryLog
        QueryLog legacy = queryLogRepository.findByIdAndUserId(threadId, userId).orElse(null);
        if (legacy == null) {
            return ResponseEntity.status(404).body(Map.of("message", "Conversation not found"));
        }

        Map<String, Object> threadInfo = new HashMap<>();
        threadInfo.put("id", legacy.getId());
        threadInfo.put("title", generateThreadTitle(legacy.getQueryText()));
        threadInfo.put("pinned", false);
        threadInfo.put("createdAt", legacy.getCreatedAt());
        threadInfo.put("updatedAt", legacy.getCreatedAt());
        return ResponseEntity.ok(Map.of("thread", threadInfo, "messages", List.of(toTurnMap(legacy))));
    }

    @PatchMapping("/threads/{threadId}")
    @Transactional
    public ResponseEntity<?> updateThread(@PathVariable String threadId,
            @RequestBody Map<String, Object> updates,
            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        ChatThread thread = chatThreadRepository.findByIdAndUserId(threadId, userId).orElse(null);

        // Promote legacy QueryLog to a full ChatThread if renamed or pinned
        if (thread == null) {
            QueryLog legacy = queryLogRepository.findByIdAndUserId(threadId, userId).orElse(null);
            if (legacy == null) {
                return ResponseEntity.status(404).body(Map.of("message", "Conversation not found"));
            }
            thread = new ChatThread(legacy.getId(), userId, generateThreadTitle(legacy.getQueryText()));
            thread.setCreatedAt(legacy.getCreatedAt());
            thread.setUpdatedAt(legacy.getCreatedAt());
            legacy.setThreadId(thread.getId());
            queryLogRepository.save(legacy);
        }

        if (updates.containsKey("title") && updates.get("title") instanceof String newTitle) {
            String trimmed = newTitle.trim();
            if (!trimmed.isEmpty()) {
                thread.setTitle(trimmed.length() > 255 ? trimmed.substring(0, 255) : trimmed);
            }
        }
        if (updates.containsKey("pinned") && updates.get("pinned") instanceof Boolean isPinned) {
            thread.setPinned(isPinned);
            if (isPinned && !"ONLINE".equalsIgnoreCase(thread.getMode())) {
                List<QueryLog> turns = queryLogRepository.findByUserIdAndThreadIdOrderByCreatedAtAsc(userId, thread.getId());
                for (QueryLog turn : turns) {
                    if (!turn.isRefused()) {
                        persistentVectorStore.indexChatTurn(
                                userId,
                                thread.getId(),
                                thread.getTitle(),
                                turn.getId(),
                                turn.getQueryText(),
                                turn.getResponseText());
                    }
                }
            }
        }
        chatThreadRepository.save(thread);

        return ResponseEntity.ok(Map.of(
                "status", "ok",
                "thread", Map.of(
                        "id", thread.getId(),
                        "title", thread.getTitle(),
                        "pinned", thread.isPinned(),
                        "updatedAt", thread.getUpdatedAt())));
    }

    @DeleteMapping("/threads/{threadId}")
    @Transactional
    public ResponseEntity<?> deleteThread(@PathVariable String threadId,
            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        ChatThread thread = chatThreadRepository.findByIdAndUserId(threadId, userId).orElse(null);
        if (thread != null) {
            queryLogRepository.deleteByUserIdAndThreadId(userId, threadId);
            chatThreadRepository.deleteByIdAndUserId(threadId, userId);
        } else {
            queryLogRepository.deleteByIdAndUserId(threadId, userId);
        }
        persistentVectorStore.deleteByThreadId(threadId);
        return ResponseEntity.ok(Map.of("status", "ok", "deletedThreadId", threadId));
    }

    @DeleteMapping("/threads")
    @Transactional
    public ResponseEntity<?> clearThreads(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        queryLogRepository.deleteByUserId(userId);
        chatThreadRepository.deleteByUserId(userId);
        persistentVectorStore.deleteChatByUserId(userId);
        return ResponseEntity.ok(Map.of("status", "ok", "message", "All conversations cleared"));
    }

    // --- Legacy History & Stats Endpoints (kept for EvalDashboard compatibility)
    // ---

    @GetMapping("/history")
    public ResponseEntity<?> getHistory(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        List<QueryLog> logs = queryLogRepository.findByUserIdOrderByCreatedAtDesc(userPrincipal.getId());
        List<Map<String, Object>> result = logs.stream().map(this::toTurnMap).toList();
        return ResponseEntity.ok(Map.of("history", result));
    }

    @DeleteMapping("/history/{id}")
    public ResponseEntity<?> deleteHistoryItem(@PathVariable String id,
            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        queryLogRepository.deleteByIdAndUserId(id, userPrincipal.getId());
        return ResponseEntity.ok(Map.of("status", "ok", "message", "Query record deleted"));
    }

    @DeleteMapping("/history")
    @Transactional
    public ResponseEntity<?> clearHistory(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        queryLogRepository.deleteByUserId(userId);
        chatThreadRepository.deleteByUserId(userId);
        persistentVectorStore.deleteChatByUserId(userId);
        return ResponseEntity.ok(Map.of("status", "ok", "message", "Query history cleared"));
    }

    @GetMapping("/stats")
    public ResponseEntity<?> getStats(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        Long userId = userPrincipal.getId();
        long total = queryLogRepository.countByUserId(userId);
        Double avgRet = queryLogRepository.avgRetrievalMsByUserId(userId);
        Double avgGen = queryLogRepository.avgGenerationMsByUserId(userId);
        long positive = queryLogRepository.countByUserIdAndFeedback(userId, 1);
        long negative = queryLogRepository.countByUserIdAndFeedback(userId, -1);
        long totalRated = positive + negative;

        double retMs = avgRet != null ? Math.round(avgRet * 10.0) / 10.0 : 0.0;
        double genMs = avgGen != null ? Math.round(avgGen * 10.0) / 10.0 : 0.0;
        double satisfaction = totalRated > 0 ? Math.round((double) positive / totalRated * 1000.0) / 10.0 : 100.0;

        long refusedCount = queryLogRepository.countByUserIdAndRefusedTrue(userId);
        double refusalRate = total > 0 ? Math.round((double) refusedCount / total * 1000.0) / 10.0 : 0.0;
        Double avgConf = queryLogRepository.avgTopSimilarityScoreByUserId(userId);
        double avgConfidence = avgConf != null ? Math.round(avgConf * 1000.0) / 1000.0 : 0.0;

        StatsDto stats = new StatsDto(total, retMs, genMs, positive, negative, satisfaction, refusalRate,
                avgConfidence);
        return ResponseEntity.ok(Map.of("stats", stats));
    }
}
