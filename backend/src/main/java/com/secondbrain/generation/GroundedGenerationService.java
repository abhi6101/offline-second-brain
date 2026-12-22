package com.secondbrain.generation;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.secondbrain.config.OllamaStatusService;
import com.secondbrain.config.PersistentVectorStore;
import com.secondbrain.dto.CitationDto;
import com.secondbrain.dto.QueryRequest;
import com.secondbrain.dto.QueryResponse;
import com.secondbrain.model.QueryLog;
import com.secondbrain.repository.QueryLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.document.Document;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.*;
import java.util.concurrent.CompletableFuture;

@Service
public class GroundedGenerationService {
    private static final Logger logger = LoggerFactory.getLogger(GroundedGenerationService.class);

    private static final String REFUSAL_MESSAGE =
            "I cannot find sufficient evidence in your uploaded study notes to answer this question. Please upload relevant notes or refine your query.";

    private static final String OLLAMA_OFFLINE_MESSAGE =
            "The local offline AI engine (Ollama) is currently offline or unreachable. Please start Ollama locally, or switch to **Online** or **Auto** mode (with an Online API key configured in Online Setup).";

    private final ChatModel chatModel;
    private final QueryLogRepository queryLogRepository;
    private final OnlineAiService onlineAiService;
    private final PersistentVectorStore persistentVectorStore;
    private final OllamaStatusService ollamaStatusService;
    private final ObjectMapper objectMapper;

    @Value("${app.rag.similarity-threshold:0.40}")
    private double similarityThreshold;

    private static final String GROUNDED_SYSTEM_PROMPT = """
    You are an offline, strictly grounded document assistant.
    Your task is to answer the user's question relying STRICTLY on the provided Uploaded Document Excerpts below (which may be typed PDFs, handwritten/OCR lecture notes, offer letters, resumes, or reports).

    STRICT GROUNDING RULES:
    1. Answer ONLY using facts, definitions, and terms present in the provided excerpts. Do NOT fabricate external facts.
    2. Be tolerant of minor spelling mistakes, OCR noise, or broken spacing in handwritten/scanned excerpts, and match common course/subject acronyms (such as TOC, TAFL, DFA, NFA, DBMS, OS) when they clearly match the topic of the excerpts or file name.
    3. If the provided excerpts contain relevant facts, definitions, formulas, headings, or partial answers related to the question, you MUST summarize and explain what is in the notes clearly in natural prose without inserting bracketed [File: ..., Page ...] tags.
    4. ONLY if the provided excerpts are completely unrelated and contain zero relevant information at all, state clearly:
       "The provided study notes do not contain sufficient information to answer this question."
    5. Use Conversation History ONLY to understand what the user is referring to (e.g. "point 2" or "that topic"), never as a substitute for facts in the excerpts.
    6. Keep your tone concise, precise, and helpful.
    """;

    private static final String ONLINE_SYSTEM_PROMPT = """
    You are an intelligent, helpful ChatGPT-style AI assistant.
    Online mode operates independently from offline PDF notes—answer any question using your general knowledge and any live Web Search snippets provided.

    HELPFUL GUIDELINES:
    1. If Live Web Search snippets are provided, incorporate accurate up-to-date details from them.
    2. Answer clearly, accurately, and thoroughly using your general knowledge.
    3. Format responses cleanly with Markdown headings, bullet points, and code blocks when helpful.
    """;

    public GroundedGenerationService(ChatModel chatModel,
                                     QueryLogRepository queryLogRepository,
                                     OnlineAiService onlineAiService,
                                     PersistentVectorStore persistentVectorStore,
                                     OllamaStatusService ollamaStatusService) {
        this.chatModel = chatModel;
        this.queryLogRepository = queryLogRepository;
        this.onlineAiService = onlineAiService;
        this.persistentVectorStore = persistentVectorStore;
        this.ollamaStatusService = ollamaStatusService;
        this.objectMapper = new ObjectMapper();
    }

    private record PreparedPrompt(
            String fullPrompt,
            List<CitationDto> citations,
            double topScore,
            String effectiveMode
    ) {}

    private PreparedPrompt preparePrompt(String query, List<Document> chunks, List<QueryLog> recentTurns, String studyMode) {
        String effectiveMode = (studyMode != null && !studyMode.isBlank()) ? studyMode.toUpperCase() : "STANDARD";
        StringBuilder contextBuilder = new StringBuilder();
        List<CitationDto> citations = new ArrayList<>();
        double topScore = 0.0;

        for (int i = 0; i < chunks.size(); i++) {
            Document doc = chunks.get(i);
            Map<String, Object> meta = doc.getMetadata();

            String docId = (String) meta.getOrDefault("docId", "");
            String fileName = (String) meta.getOrDefault("fileName", "Unknown");
            String sourceType = String.valueOf(meta.getOrDefault("sourceType", "PDF"));
            String chunkThreadId = (String) meta.get("threadId");
            int pageNum = meta.containsKey("pageNumber") ? ((Number) meta.get("pageNumber")).intValue() : 1;
            Double score = doc.getScore();
            double roundedScore = score != null ? Math.round(score * 1000.0) / 1000.0 : 0.85;

            if (i == 0) {
                topScore = roundedScore;
            }

            String text = doc.getText();
            String snippet = text.length() > 260 ? text.substring(0, 260) + "..." : text;

            if (i < 2) {
                String preview = text.replaceAll("\\s+", " ").trim();
                if (preview.length() > 160) {
                    preview = preview.substring(0, 160) + "...";
                }
                logger.info("Prompt chunk #{} [type={}, file={}, page={}, score={}]: \"{}\"",
                        i + 1, sourceType, fileName, pageNum, roundedScore, preview);
            }

            if ("CHAT".equalsIgnoreCase(sourceType)) {
                contextBuilder.append(String.format("--- [Source %d | Earlier Chat: %s] ---\n%s\n\n",
                        i + 1, fileName, text));
            } else {
                contextBuilder.append(String.format("--- [Source %d | File: %s | Page: %d] ---\n%s\n\n",
                        i + 1, fileName, pageNum, text));
            }

            CitationDto citation = new CitationDto(docId, fileName, pageNum, roundedScore, snippet);
            citation.setSourceType(sourceType);
            citation.setThreadId(chunkThreadId);
            citations.add(citation);
        }

        StringBuilder historyBuilder = new StringBuilder();
        if (recentTurns != null && !recentTurns.isEmpty()) {
            historyBuilder.append("CONVERSATION HISTORY (Recent turns in this chat):\n");
            for (QueryLog turn : recentTurns) {
                String qText = turn.getQueryText() != null ? turn.getQueryText().trim() : "";
                String aText = turn.getResponseText() != null ? turn.getResponseText().trim() : "";
                if (aText.length() > 350) {
                    aText = aText.substring(0, 350) + "...";
                }
                historyBuilder.append("Student: ").append(qText).append("\n");
                historyBuilder.append("Assistant: ").append(aText).append("\n\n");
            }
        }

        String modeInstruction = switch (effectiveMode) {
            case "SUMMARY" -> "FORMAT INSTRUCTION: Provide a concise executive summary formatted strictly with bullet points, capturing the core concepts and findings from the excerpts.";
            case "EXAM" -> "FORMAT INSTRUCTION: Format your response as a high-yield exam preparation guide: 1) Key Answer Takeaways, 2) Important Definitions/Formulas, 3) Potential Exam Distinctions/Traps.";
            case "DEFINITIONS" -> "FORMAT INSTRUCTION: Extract and list all key terminology, definitions, and formulas verbatim from the excerpts in a clean study glossary format.";
            default -> "FORMAT INSTRUCTION: Provide a well-rounded academic explanation citing specific facts and concepts.";
        };

        String fullPrompt = String.format("%s\n\n%s\n\n%sSTUDY NOTES EXCERPTS:\n%s\nSTUDENT QUESTION:\n%s\n\nGROUNDED ANSWER:",
                GROUNDED_SYSTEM_PROMPT, modeInstruction, historyBuilder.toString(), contextBuilder.toString(), query);

        return new PreparedPrompt(fullPrompt, citations, topScore, effectiveMode);
    }

    private PreparedPrompt prepareOnlinePrompt(String query, List<Document> chunks, List<QueryLog> recentTurns, String studyMode, String webContext, List<QueryRequest.AttachedTextDto> attachedTexts) {
        PreparedPrompt base = preparePrompt(query, chunks != null ? chunks : Collections.emptyList(), recentTurns, studyMode);

        StringBuilder historyBuilder = new StringBuilder();
        if (recentTurns != null && !recentTurns.isEmpty()) {
            historyBuilder.append("CONVERSATION HISTORY:\n");
            for (QueryLog turn : recentTurns) {
                String qText = turn.getQueryText() != null ? turn.getQueryText().trim() : "";
                String aText = turn.getResponseText() != null ? turn.getResponseText().trim() : "";
                if (aText.length() > 350) aText = aText.substring(0, 350) + "...";
                historyBuilder.append("User: ").append(qText).append("\nAssistant: ").append(aText).append("\n\n");
            }
        }

        StringBuilder notesBuilder = new StringBuilder();
        if (chunks != null && !chunks.isEmpty()) {
            notesBuilder.append("UPLOADED STUDY NOTES EXCERPTS:\n");
            for (int i = 0; i < chunks.size(); i++) {
                Document doc = chunks.get(i);
                Map<String, Object> meta = doc.getMetadata();
                notesBuilder.append(String.format("--- [Source %d | File: %s | Page: %s] ---\n%s\n\n",
                        i + 1, meta.getOrDefault("fileName", "Unknown"), meta.getOrDefault("pageNumber", 1), doc.getText()));
            }
        }

        StringBuilder attachedBuilder = new StringBuilder();
        if (attachedTexts != null && !attachedTexts.isEmpty()) {
            attachedBuilder.append("ATTACHED FILES CONTEXT:\n");
            for (QueryRequest.AttachedTextDto file : attachedTexts) {
                if (file != null && file.getText() != null && !file.getText().isBlank()) {
                    attachedBuilder.append(String.format("--- [Attached File: %s] ---\n%s\n\n",
                            file.getFileName() != null ? file.getFileName() : "attachment", file.getText()));
                }
            }
        }

        String webSection = (webContext != null && !webContext.isBlank())
                ? "LIVE WEB SEARCH CONTEXT:\n" + webContext + "\n\n"
                : "";

        String modeInstruction = switch (base.effectiveMode()) {
            case "SUMMARY" -> "FORMAT: Concise bulleted executive summary.";
            case "EXAM" -> "FORMAT: High-yield exam prep guide (Key Takeaways, Definitions/Formulas, Common Traps).";
            case "DEFINITIONS" -> "FORMAT: Clean glossary of key terms, definitions, and formulas.";
            default -> "FORMAT: Clear, well-structured Markdown response.";
        };

        String userPrompt = String.format("%s\n\n%s%s%s%sUSER QUESTION:\n%s",
                modeInstruction, historyBuilder.toString(), notesBuilder.toString(), attachedBuilder.toString(), webSection, query);

        return new PreparedPrompt(ONLINE_SYSTEM_PROMPT + "\n\n" + userPrompt, base.citations(), base.topScore(), base.effectiveMode());
    }

    public QueryResponse generateAnswer(Long userId, String query, String docFilter, List<Document> chunks, double retrievalMs) {
        return generateAnswer(userId, null, query, docFilter, chunks, null, retrievalMs, "STANDARD");
    }

    public QueryResponse generateAnswer(Long userId, String query, String docFilter, List<Document> chunks, double retrievalMs, String studyMode) {
        return generateAnswer(userId, null, query, docFilter, chunks, null, retrievalMs, studyMode);
    }

    public QueryResponse generateAnswer(Long userId, String threadId, String query, String docFilter, List<Document> chunks, double retrievalMs, String studyMode) {
        return generateAnswer(userId, threadId, query, docFilter, chunks, null, retrievalMs, studyMode);
    }

    public QueryResponse generateAnswer(Long userId, String threadId, String query, String docFilter,
                                      List<Document> chunks, List<QueryLog> recentTurns, double retrievalMs, String studyMode) {
        return generateAnswer(userId, threadId, query, docFilter, chunks, recentTurns, retrievalMs, studyMode, null);
    }

    public QueryResponse generateAnswer(Long userId, String threadId, String query, String docFilter,
                                      List<Document> chunks, List<QueryLog> recentTurns, double retrievalMs, String studyMode,
                                      QueryRequest request) {
        String queryId = UUID.randomUUID().toString();
        String effectiveMode = (studyMode != null && !studyMode.isBlank()) ? studyMode.toUpperCase() : "STANDARD";
        boolean isOnline = request != null && "ONLINE".equalsIgnoreCase(request.getMode());
        boolean isAuto = request != null && "AUTO".equalsIgnoreCase(request.getMode());

        if (isOnline) {
            return runOnlineSync(queryId, userId, threadId, docFilter, query, chunks, recentTurns, retrievalMs, effectiveMode, request, false, null, Collections.emptyList());
        }

        if (!ollamaStatusService.isOllamaReachable()) {
            if (isAuto && request != null && onlineAiService.hasAnyApiKey(request)) {
                String note = "Local offline engine (Ollama) is currently offline; answered using Online AI.";
                return runOnlineSync(queryId, userId, threadId, docFilter, query, Collections.emptyList(), recentTurns, retrievalMs, effectiveMode, request, true, note, Collections.emptyList());
            }
            logQuery(queryId, userId, threadId, docFilter, query, OLLAMA_OFFLINE_MESSAGE, Collections.emptyList(), retrievalMs, 0.0, true, 0.0, effectiveMode);
            QueryResponse resp = new QueryResponse(queryId, OLLAMA_OFFLINE_MESSAGE, Collections.emptyList(), retrievalMs, 0.0, true, 0.0, effectiveMode);
            resp.setResolvedMode("OFFLINE");
            resp.setAutoFallbackUsed(false);
            return resp;
        }

        if (chunks == null || chunks.isEmpty()) {
            if (isAuto) {
                String note = "No matching passages were found in your offline PDFs or past offline chats.";
                return runOnlineSync(queryId, userId, threadId, docFilter, query, Collections.emptyList(), recentTurns, retrievalMs, effectiveMode, request, true, note, Collections.emptyList());
            }
            logQuery(queryId, userId, threadId, docFilter, query, REFUSAL_MESSAGE, Collections.emptyList(), retrievalMs, 0.0, true, 0.0, effectiveMode);
            QueryResponse resp = new QueryResponse(queryId, REFUSAL_MESSAGE, Collections.emptyList(), retrievalMs, 0.0, true, 0.0, effectiveMode);
            resp.setResolvedMode("OFFLINE");
            resp.setAutoFallbackUsed(false);
            return resp;
        }

        PreparedPrompt prepared = preparePrompt(query, chunks, recentTurns, studyMode);

        long tStart = System.currentTimeMillis();
        String answer;
        try {
            answer = chatModel.call(new Prompt(prepared.fullPrompt())).getResult().getOutput().getText().trim();
        } catch (Exception e) {
            logger.error("Error during LLM inference: {}", e.getMessage());
            answer = "Error communicating with local Ollama LLM. Ensure Ollama is running (`ollama serve`). Details: " + e.getMessage();
        }
        long tEnd = System.currentTimeMillis();
        double genMs = (double) (tEnd - tStart);

        boolean isRefused = isRefusalAnswer(answer);
        if (isAuto && isRefused) {
            String note = "Offline study notes did not contain sufficient evidence for this question.";
            return runOnlineSync(queryId, userId, threadId, docFilter, query, Collections.emptyList(), recentTurns, retrievalMs, effectiveMode, request, true, note, prepared.citations());
        }

        logQuery(queryId, userId, threadId, docFilter, query, answer, prepared.citations(), retrievalMs, genMs, isRefused, prepared.topScore(), prepared.effectiveMode());
        if (!isRefused) {
            persistentVectorStore.indexChatTurn(userId, threadId, null, queryId, query, answer);
        }

        QueryResponse resp = new QueryResponse(queryId, answer, prepared.citations(), retrievalMs, genMs, isRefused, prepared.topScore(), prepared.effectiveMode());
        resp.setResolvedMode("OFFLINE");
        resp.setAutoFallbackUsed(false);
        return resp;
    }

    private QueryResponse runOnlineSync(String queryId, Long userId, String threadId, String docFilter, String query,
                                        List<Document> chunks, List<QueryLog> recentTurns, double retrievalMs, String effectiveMode,
                                        QueryRequest request, boolean autoFallbackUsed, String offlineNote, List<CitationDto> offlineCitations) {
        boolean useWeb = request == null || request.getUseWebSearch() == null || Boolean.TRUE.equals(request.getUseWebSearch());
        String webContext = useWeb ? onlineAiService.fetchWebContext(query) : "";
        PreparedPrompt onlinePrepared = prepareOnlinePrompt(query, chunks, recentTurns, effectiveMode, webContext, request != null ? request.getAttachedTexts() : null);
        boolean hasKey = onlineAiService.hasAnyApiKey(request);

        long tStart = System.currentTimeMillis();
        String answer;
        String usedProvider = hasKey ? onlineAiService.inferProviderLabel(request != null ? request.getOnlineBaseUrl() : null, null) : "Local Ollama";
        String usedModel = hasKey ? (request != null ? request.getOnlineModel() : null) : "qwen2.5:3b";
        String fallbackFrom = null;
        try {
            if (hasKey) {
                String userOnlyPrompt = onlinePrepared.fullPrompt().substring(ONLINE_SYSTEM_PROMPT.length()).trim();
                OnlineAiService.ProviderAttemptResult result = onlineAiService.streamWithFallback(
                        ONLINE_SYSTEM_PROMPT,
                        userOnlyPrompt,
                        request,
                        token -> {}
                );
                answer = result.answer();
                usedProvider = result.usedProvider();
                usedModel = result.usedModel();
                fallbackFrom = result.fallbackFrom();
            } else {
                answer = chatModel.call(new Prompt(onlinePrepared.fullPrompt())).getResult().getOutput().getText().trim();
            }
        } catch (OnlineAiService.OnlineApiException ex) {
            if (!ex.isAuthError() && ex.getStatusCode() != 422 && ollamaStatusService.isOllamaReachable()) {
                logger.warn("All online providers failed ({}); falling back to local Ollama.", ex.getMessage());
                answer = chatModel.call(new Prompt(onlinePrepared.fullPrompt())).getResult().getOutput().getText().trim();
                usedProvider = "Local Ollama";
                usedModel = "qwen2.5:3b";
                fallbackFrom = ex.getProviderName() + " " + ex.reasonSummary();
            } else {
                logger.error("Online sync generation failed: {}", ex.getMessage());
                answer = ex.getMessage();
            }
        } catch (Exception e) {
            logger.error("Online sync generation failed: {}", e.getMessage());
            answer = "Online AI generation failed: " + e.getMessage();
        }
        double genMs = (double) (System.currentTimeMillis() - tStart);

        List<CitationDto> mergedCitations = offlineCitations != null && !offlineCitations.isEmpty() ? offlineCitations : onlinePrepared.citations();
        logQuery(queryId, userId, threadId, docFilter, query, answer, mergedCitations, retrievalMs, genMs, false, onlinePrepared.topScore(), onlinePrepared.effectiveMode());

        QueryResponse resp = new QueryResponse(queryId, answer, mergedCitations, retrievalMs, genMs, false, onlinePrepared.topScore(), onlinePrepared.effectiveMode());
        resp.setResolvedMode("ONLINE");
        resp.setAutoFallbackUsed(autoFallbackUsed);
        resp.setOfflineNote(offlineNote);
        resp.setOnlineApiKeyConfigured(hasKey);
        resp.setUsedProvider(usedProvider);
        resp.setUsedModel(usedModel);
        resp.setFallbackFrom(fallbackFrom);
        return resp;
    }

    public SseEmitter streamAnswer(Long userId, String threadId, String threadTitle, String query, String docFilter,
                                  List<Document> chunks, List<QueryLog> recentTurns, double retrievalMs, String studyMode) {
        return streamAnswer(userId, threadId, threadTitle, query, docFilter, chunks, recentTurns, retrievalMs, studyMode, null);
    }

    public SseEmitter streamAnswer(Long userId, String threadId, String threadTitle, String query, String docFilter,
                                  List<Document> chunks, List<QueryLog> recentTurns, double retrievalMs, String studyMode,
                                  QueryRequest request) {
        SseEmitter emitter = new SseEmitter(180_000L);
        String queryId = UUID.randomUUID().toString();
        String effectiveMode = (studyMode != null && !studyMode.isBlank()) ? studyMode.toUpperCase() : "STANDARD";
        boolean isOnline = request != null && "ONLINE".equalsIgnoreCase(request.getMode());
        boolean isAuto = request != null && "AUTO".equalsIgnoreCase(request.getMode());

        if (!isOnline && !ollamaStatusService.isOllamaReachable()) {
            if (isAuto && request != null && onlineAiService.hasAnyApiKey(request)) {
                String offlineNote = "Local offline engine (Ollama) is currently offline; answered using Online AI.";
                streamOnlineAnswer(emitter, queryId, userId, threadId, threadTitle, docFilter, query,
                        Collections.emptyList(), recentTurns, retrievalMs, studyMode, request, true, offlineNote, Collections.emptyList());
                return emitter;
            }
            streamImmediateText(emitter, queryId, userId, threadId, threadTitle, docFilter, query,
                    OLLAMA_OFFLINE_MESSAGE, retrievalMs, effectiveMode, true, "OFFLINE", false);
            return emitter;
        }

        if (!isOnline && (chunks == null || chunks.isEmpty())) {
            if (isAuto) {
                String offlineNote = "No matching passages were found in your offline PDFs or past offline chats.";
                streamOnlineAnswer(emitter, queryId, userId, threadId, threadTitle, docFilter, query,
                        Collections.emptyList(), recentTurns, retrievalMs, studyMode, request, true, offlineNote, Collections.emptyList());
                return emitter;
            }

            logQuery(queryId, userId, threadId, docFilter, query, REFUSAL_MESSAGE, Collections.emptyList(), retrievalMs, 0.0, true, 0.0, effectiveMode);
            try {
                sendSseEvent(emitter, "meta", Map.of(
                        "queryId", queryId,
                        "threadId", threadId,
                        "threadTitle", threadTitle,
                        "citations", Collections.emptyList(),
                        "retrievalMs", retrievalMs,
                        "topSimilarityScore", 0.0,
                        "studyMode", effectiveMode,
                        "resolvedMode", "OFFLINE",
                        "autoFallbackUsed", false
                ));
                sendSseEvent(emitter, "token", Map.of("text", REFUSAL_MESSAGE));
                sendSseEvent(emitter, "done", buildDonePayload(
                        queryId, threadId, threadTitle, retrievalMs, 0.0, retrievalMs,
                        true, 0.0, effectiveMode, "OFFLINE", false
                ));
                emitter.complete();
            } catch (Exception e) {
                emitter.completeWithError(e);
            }
            return emitter;
        }

        if (isOnline) {
            streamOnlineAnswer(emitter, queryId, userId, threadId, threadTitle, docFilter, query,
                    chunks, recentTurns, retrievalMs, studyMode, request, false, null, Collections.emptyList());
            return emitter;
        }

        PreparedPrompt prepared = preparePrompt(query, chunks, recentTurns, studyMode);

        if (isAuto) {
            CompletableFuture.runAsync(() -> {
                long tStart = System.currentTimeMillis();
                String offlineAnswer;
                try {
                    offlineAnswer = chatModel.call(new Prompt(prepared.fullPrompt())).getResult().getOutput().getText().trim();
                } catch (Exception e) {
                    offlineAnswer = "";
                }

                boolean isRefused = offlineAnswer.isBlank() || isRefusalAnswer(offlineAnswer);
                if (!isRefused) {
                    double genMs = (double) (System.currentTimeMillis() - tStart);
                    double totalMs = Math.round((retrievalMs + genMs) * 10.0) / 10.0;
                    logQuery(queryId, userId, threadId, docFilter, query, offlineAnswer, prepared.citations(), retrievalMs, genMs, false, prepared.topScore(), prepared.effectiveMode());
                    persistentVectorStore.indexChatTurn(userId, threadId, threadTitle, queryId, query, offlineAnswer);
                    try {
                        sendSseEvent(emitter, "meta", Map.of(
                                "queryId", queryId,
                                "threadId", threadId,
                                "threadTitle", threadTitle,
                                "citations", prepared.citations(),
                                "retrievalMs", retrievalMs,
                                "topSimilarityScore", prepared.topScore(),
                                "studyMode", prepared.effectiveMode(),
                                "mode", "AUTO",
                                "resolvedMode", "OFFLINE",
                                "autoFallbackUsed", false
                        ));
                        sendSseEvent(emitter, "token", Map.of("text", offlineAnswer));
                        sendSseEvent(emitter, "done", buildDonePayload(
                                queryId, threadId, threadTitle, retrievalMs, genMs, totalMs,
                                false, prepared.topScore(), prepared.effectiveMode(), "OFFLINE", false
                        ));
                        emitter.complete();
                    } catch (Exception e) {
                        emitter.completeWithError(e);
                    }
                } else {
                    String offlineNote = "Offline study notes did not contain sufficient evidence for this question.";
                    streamOnlineAnswer(emitter, queryId, userId, threadId, threadTitle, docFilter, query,
                            Collections.emptyList(), recentTurns, retrievalMs, studyMode, request, true, offlineNote, prepared.citations());
                }
            });
            return emitter;
        }

        try {
            sendSseEvent(emitter, "meta", Map.of(
                    "queryId", queryId,
                    "threadId", threadId,
                    "threadTitle", threadTitle,
                    "citations", prepared.citations(),
                    "retrievalMs", retrievalMs,
                    "topSimilarityScore", prepared.topScore(),
                    "studyMode", prepared.effectiveMode(),
                    "mode", "OFFLINE"
            ));
        } catch (Exception e) {
            emitter.completeWithError(e);
            return emitter;
        }

        streamWithOllama(emitter, queryId, userId, threadId, threadTitle, docFilter, query, prepared, retrievalMs, true);
        return emitter;
    }

    private void streamOnlineAnswer(SseEmitter emitter,
                                    String queryId,
                                    Long userId,
                                    String threadId,
                                    String threadTitle,
                                    String docFilter,
                                    String query,
                                    List<Document> chunks,
                                    List<QueryLog> recentTurns,
                                    double retrievalMs,
                                    String studyMode,
                                    QueryRequest request,
                                    boolean autoFallbackUsed,
                                    String offlineNote,
                                    List<CitationDto> offlineCitations) {
        boolean useWeb = request == null || request.getUseWebSearch() == null || Boolean.TRUE.equals(request.getUseWebSearch());
        String webContext = useWeb ? onlineAiService.fetchWebContext(query) : "";
        PreparedPrompt onlinePrepared = prepareOnlinePrompt(query, chunks, recentTurns, studyMode, webContext, request != null ? request.getAttachedTexts() : null);
        boolean hasKey = onlineAiService.hasAnyApiKey(request);
        List<CitationDto> mergedCitations = (offlineCitations != null && !offlineCitations.isEmpty())
                ? offlineCitations
                : onlinePrepared.citations();

        Map<String, Object> metaPayload = new HashMap<>();
        metaPayload.put("queryId", queryId);
        metaPayload.put("threadId", threadId);
        metaPayload.put("threadTitle", threadTitle);
        metaPayload.put("citations", mergedCitations);
        metaPayload.put("retrievalMs", retrievalMs);
        metaPayload.put("topSimilarityScore", onlinePrepared.topScore());
        metaPayload.put("studyMode", onlinePrepared.effectiveMode());
        metaPayload.put("mode", autoFallbackUsed ? "AUTO" : "ONLINE");
        metaPayload.put("resolvedMode", "ONLINE");
        metaPayload.put("autoFallbackUsed", autoFallbackUsed);
        metaPayload.put("onlineApiKeyConfigured", hasKey);
        if (offlineNote != null) {
            metaPayload.put("offlineNote", offlineNote);
        }

        try {
            sendSseEvent(emitter, "meta", metaPayload);
        } catch (Exception e) {
            emitter.completeWithError(e);
            return;
        }

        if (hasKey) {
            long tStart = System.currentTimeMillis();
            CompletableFuture.runAsync(() -> {
                try {
                    String userOnlyPrompt = onlinePrepared.fullPrompt().substring(ONLINE_SYSTEM_PROMPT.length()).trim();
                    OnlineAiService.ProviderAttemptResult result = onlineAiService.streamWithFallback(
                            ONLINE_SYSTEM_PROMPT,
                            userOnlyPrompt,
                            request,
                            token -> {
                                try {
                                    sendSseEvent(emitter, "token", Map.of("text", token));
                                } catch (IOException ignored) {}
                            }
                    );
                    double genMs = (double) (System.currentTimeMillis() - tStart);
                    double totalMs = Math.round((retrievalMs + genMs) * 10.0) / 10.0;
                    logQuery(queryId, userId, threadId, docFilter, query, result.answer(), mergedCitations, retrievalMs, genMs, false, onlinePrepared.topScore(), onlinePrepared.effectiveMode());

                    Map<String, Object> donePayload = new HashMap<>();
                    donePayload.put("queryId", queryId);
                    donePayload.put("threadId", threadId);
                    donePayload.put("threadTitle", threadTitle);
                    donePayload.put("retrievalMs", retrievalMs);
                    donePayload.put("generationMs", genMs);
                    donePayload.put("totalLatencyMs", totalMs);
                    donePayload.put("refused", false);
                    donePayload.put("topSimilarityScore", onlinePrepared.topScore());
                    donePayload.put("studyMode", onlinePrepared.effectiveMode());
                    donePayload.put("resolvedMode", "ONLINE");
                    donePayload.put("autoFallbackUsed", autoFallbackUsed);
                    donePayload.put("onlineApiKeyConfigured", true);
                    donePayload.put("usedProvider", result.usedProvider());
                    donePayload.put("usedModel", result.usedModel());
                    if (result.fallbackFrom() != null) {
                        donePayload.put("fallbackFrom", result.fallbackFrom());
                    }
                    if (offlineNote != null) {
                        donePayload.put("offlineNote", offlineNote);
                    }
                    sendSseEvent(emitter, "done", donePayload);
                    emitter.complete();
                } catch (OnlineAiService.OnlineApiException ex) {
                    if (!ex.isAuthError() && ex.getStatusCode() != 422 && ollamaStatusService.isOllamaReachable()) {
                        logger.warn("Online providers failed ({}); falling back to local Ollama.", ex.getMessage());
                        streamWithOllama(
                                emitter, queryId, userId, threadId, threadTitle, docFilter, query,
                                onlinePrepared, retrievalMs, false,
                                "Local Ollama", "qwen2.5:3b", ex.getProviderName() + " " + ex.reasonSummary()
                        );
                        return;
                    }
                    logger.error("Online API streaming failed: {}", ex.getMessage());
                    try {
                        sendSseEvent(emitter, "error", Map.of("message", ex.getMessage()));
                    } catch (Exception ignored) {}
                    emitter.complete();
                } catch (Exception ex) {
                    logger.error("Online API streaming failed: {}", ex.getMessage());
                    try {
                        sendSseEvent(emitter, "error", Map.of("message", ex.getMessage()));
                    } catch (Exception ignored) {}
                    emitter.complete();
                }
            });
            return;
        }

        // Free Online Mode: stream via local Ollama (qwen2.5:3b) with live web + general knowledge
        if (!ollamaStatusService.isOllamaReachable()) {
            String noKeyOfflineMsg = "Local Ollama is currently offline and no Online API key is configured. Please add your API key in **Online Setup** to use Online AI.";
            streamImmediateText(emitter, queryId, userId, threadId, threadTitle, docFilter, query,
                    noKeyOfflineMsg, retrievalMs, onlinePrepared.effectiveMode(), false, "ONLINE", autoFallbackUsed);
            return;
        }
        streamWithOllama(emitter, queryId, userId, threadId, threadTitle, docFilter, query, onlinePrepared, retrievalMs, false);
    }

    private void streamImmediateText(SseEmitter emitter,
                                     String queryId,
                                     Long userId,
                                     String threadId,
                                     String threadTitle,
                                     String docFilter,
                                     String query,
                                     String messageText,
                                     double retrievalMs,
                                     String effectiveMode,
                                     boolean refused,
                                     String resolvedMode,
                                     boolean autoFallbackUsed) {
        logQuery(queryId, userId, threadId, docFilter, query, messageText, Collections.emptyList(), retrievalMs, 0.0, refused, 0.0, effectiveMode);
        try {
            sendSseEvent(emitter, "meta", Map.of(
                    "queryId", queryId,
                    "threadId", threadId,
                    "threadTitle", threadTitle,
                    "citations", Collections.emptyList(),
                    "retrievalMs", retrievalMs,
                    "topSimilarityScore", 0.0,
                    "studyMode", effectiveMode,
                    "resolvedMode", resolvedMode,
                    "autoFallbackUsed", autoFallbackUsed
            ));
            sendSseEvent(emitter, "token", Map.of("text", messageText));
            sendSseEvent(emitter, "done", buildDonePayload(
                    queryId, threadId, threadTitle, retrievalMs, 0.0, retrievalMs,
                    refused, 0.0, effectiveMode, resolvedMode, autoFallbackUsed
            ));
            emitter.complete();
        } catch (Exception e) {
            emitter.completeWithError(e);
        }
    }

    private Map<String, Object> buildDonePayload(String queryId,
                                                 String threadId,
                                                 String threadTitle,
                                                 double retrievalMs,
                                                 double generationMs,
                                                 double totalLatencyMs,
                                                 boolean refused,
                                                 double topSimilarityScore,
                                                 String studyMode,
                                                 String resolvedMode,
                                                 boolean autoFallbackUsed) {
        Map<String, Object> done = new HashMap<>();
        done.put("queryId", queryId);
        done.put("threadId", threadId);
        done.put("threadTitle", threadTitle);
        done.put("retrievalMs", retrievalMs);
        done.put("generationMs", generationMs);
        done.put("totalLatencyMs", totalLatencyMs);
        done.put("refused", refused);
        done.put("topSimilarityScore", topSimilarityScore);
        done.put("studyMode", studyMode);
        done.put("resolvedMode", resolvedMode);
        done.put("autoFallbackUsed", autoFallbackUsed);
        return done;
    }

    private void streamWithOllama(SseEmitter emitter, String queryId, Long userId, String threadId, String threadTitle,
                                  String docFilter, String query, PreparedPrompt prepared, double retrievalMs, boolean checkRefusal) {
        streamWithOllama(emitter, queryId, userId, threadId, threadTitle, docFilter, query, prepared, retrievalMs, checkRefusal, null, null, null);
    }

    private void streamWithOllama(SseEmitter emitter, String queryId, Long userId, String threadId, String threadTitle,
                                  String docFilter, String query, PreparedPrompt prepared, double retrievalMs, boolean checkRefusal,
                                  String usedProvider, String usedModel, String fallbackFrom) {

        long tStart = System.currentTimeMillis();
        StringBuilder fullAnswer = new StringBuilder();

        chatModel.stream(new Prompt(prepared.fullPrompt())).subscribe(
                chatResponse -> {
                    try {
                        if (chatResponse != null && chatResponse.getResult() != null
                                && chatResponse.getResult().getOutput() != null) {
                            String token = chatResponse.getResult().getOutput().getText();
                            if (token != null && !token.isEmpty()) {
                                fullAnswer.append(token);
                                sendSseEvent(emitter, "token", Map.of("text", token));
                            }
                        }
                    } catch (IOException ioEx) {
                        logger.debug("SSE client disconnected during streaming: {}", ioEx.getMessage());
                        emitter.complete();
                    } catch (Exception ex) {
                        logger.warn("Error emitting SSE token: {}", ex.getMessage());
                    }
                },
                error -> {
                    logger.error("Error during streaming LLM inference: {}", error.getMessage());
                    String errMsg = "Error communicating with local Ollama LLM: " + error.getMessage();
                    String partial = fullAnswer.toString().trim();
                    String finalText = partial.isEmpty() ? errMsg : partial + "\n\n" + errMsg;
                    double genMs = (double) (System.currentTimeMillis() - tStart);
                    logQuery(queryId, userId, threadId, docFilter, query, finalText, prepared.citations(), retrievalMs, genMs, false, prepared.topScore(), prepared.effectiveMode());
                    try {
                        sendSseEvent(emitter, "error", Map.of("message", errMsg));
                    } catch (Exception ignored) {}
                    emitter.complete();
                },
                () -> {
                    double genMs = (double) (System.currentTimeMillis() - tStart);
                    double totalMs = Math.round((retrievalMs + genMs) * 10.0) / 10.0;
                    String finalAnswer = fullAnswer.toString().trim();
                    if (finalAnswer.isEmpty()) {
                        finalAnswer = REFUSAL_MESSAGE;
                    }
                    boolean isRefused = checkRefusal && isRefusalAnswer(finalAnswer);
                    logQuery(queryId, userId, threadId, docFilter, query, finalAnswer, prepared.citations(), retrievalMs, genMs, isRefused, prepared.topScore(), prepared.effectiveMode());
                    if (checkRefusal && !isRefused) {
                        persistentVectorStore.indexChatTurn(userId, threadId, threadTitle, queryId, query, finalAnswer);
                    }

                    try {
                        Map<String, Object> donePayload = new HashMap<>();
                        donePayload.put("queryId", queryId);
                        donePayload.put("threadId", threadId);
                        donePayload.put("threadTitle", threadTitle);
                        donePayload.put("retrievalMs", retrievalMs);
                        donePayload.put("generationMs", genMs);
                        donePayload.put("totalLatencyMs", totalMs);
                        donePayload.put("refused", isRefused);
                        donePayload.put("topSimilarityScore", prepared.topScore());
                        donePayload.put("studyMode", prepared.effectiveMode());
                        if (usedProvider != null) donePayload.put("usedProvider", usedProvider);
                        if (usedModel != null) donePayload.put("usedModel", usedModel);
                        if (fallbackFrom != null) donePayload.put("fallbackFrom", fallbackFrom);
                        sendSseEvent(emitter, "done", donePayload);
                    } catch (Exception ignored) {}
                    emitter.complete();
                }
        );
    }

    private void sendSseEvent(SseEmitter emitter, String eventName, Object payload) throws IOException {
        emitter.send(SseEmitter.event()
                .name(eventName)
                .data(objectMapper.writeValueAsString(payload)));
    }

    private boolean isRefusalAnswer(String answer) {
        if (answer == null) return true;
        String lower = answer.toLowerCase();
        return lower.contains("do not contain sufficient information")
                || lower.contains("cannot find sufficient evidence");
    }

    private void logQuery(String queryId, Long userId, String threadId, String docFilter, String query, String answer, List<CitationDto> citations, double retMs, double genMs, boolean refused, double topScore, String studyMode) {
        String citationsJson = "[]";
        try {
            citationsJson = objectMapper.writeValueAsString(citations);
        } catch (JsonProcessingException e) {
            logger.warn("Failed to serialize citations: {}", e.getMessage());
        }

        QueryLog log = new QueryLog(queryId, userId, docFilter, query, answer, citationsJson, retMs, genMs, refused, topScore, studyMode);
        log.setThreadId(threadId);
        queryLogRepository.save(log);
    }
}
