package com.secondbrain.generation;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.secondbrain.model.Document;
import com.secondbrain.model.DocumentPage;
import com.secondbrain.model.QueryLog;
import com.secondbrain.repository.DocumentPageRepository;
import com.secondbrain.repository.DocumentRepository;
import com.secondbrain.repository.QueryLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class QuizService {
    private static final Logger logger = LoggerFactory.getLogger(QuizService.class);

    private final ChatModel chatModel;
    private final OnlineAiService onlineAiService;
    private final DocumentRepository documentRepository;
    private final DocumentPageRepository documentPageRepository;
    private final QueryLogRepository queryLogRepository;
    private final ObjectMapper objectMapper;

    public QuizService(ChatModel chatModel,
                       OnlineAiService onlineAiService,
                       DocumentRepository documentRepository,
                       DocumentPageRepository documentPageRepository,
                       QueryLogRepository queryLogRepository) {
        this.chatModel = chatModel;
        this.onlineAiService = onlineAiService;
        this.documentRepository = documentRepository;
        this.documentPageRepository = documentPageRepository;
        this.queryLogRepository = queryLogRepository;
        this.objectMapper = new ObjectMapper();
    }

    public List<Map<String, Object>> generateQuiz(Long userId, String docId, String threadId, String topic,
                                                  int count, String mode,
                                                  String onlineBaseUrl, String onlineModel, String onlineApiKey) {
        int safeCount = Math.max(2, Math.min(count, 10));
        boolean isOnline = "ONLINE".equalsIgnoreCase(mode);

        StringBuilder sourceText = new StringBuilder();
        String sourceLabel = "General Study Topic";

        // 1. Gather context from selected PDF (or latest PDF in Offline mode) or active chat thread
        if (docId != null && !docId.isBlank()) {
            Document doc = documentRepository.findByIdAndUserId(docId, userId)
                    .orElseThrow(() -> new IllegalArgumentException("Document not found."));
            sourceLabel = doc.getFileName();
            List<DocumentPage> pages = documentPageRepository.findByDocIdOrderByPageNumberAsc(docId);
            for (DocumentPage p : pages) {
                if (p.getPageText() != null && !p.getPageText().isBlank()) {
                    sourceText.append("[Page ").append(p.getPageNumber()).append("]\n")
                            .append(p.getPageText()).append("\n\n");
                    if (sourceText.length() > 4200) break;
                }
            }
        } else if (threadId != null && !threadId.isBlank()) {
            List<QueryLog> turns = queryLogRepository.findByUserIdAndThreadIdOrderByCreatedAtAsc(userId, threadId);
            if (!turns.isEmpty()) {
                sourceLabel = "Active Conversation";
                for (QueryLog t : turns) {
                    sourceText.append("Q: ").append(t.getQueryText()).append("\n")
                            .append("A: ").append(t.getResponseText()).append("\n\n");
                    if (sourceText.length() > 4200) break;
                }
            }
        }

        if (!isOnline && sourceText.isEmpty()) {
            List<Document> userDocs = documentRepository.findByUserIdOrderByUploadedAtDesc(userId);
            if (userDocs.isEmpty()) {
                throw new IllegalStateException("Please upload a PDF first to generate an Offline quiz.");
            }
            Document latest = userDocs.get(0);
            sourceLabel = latest.getFileName();
            for (DocumentPage p : documentPageRepository.findByDocIdOrderByPageNumberAsc(latest.getId())) {
                if (p.getPageText() != null && !p.getPageText().isBlank()) {
                    sourceText.append("[Page ").append(p.getPageNumber()).append("]\n")
                            .append(p.getPageText()).append("\n\n");
                    if (sourceText.length() > 4200) break;
                }
            }
        }

        String contextBlock = sourceText.length() > 4200 ? sourceText.substring(0, 4200) : sourceText.toString();
        if (contextBlock.isBlank() && isOnline) {
            String effectiveTopic = (topic != null && !topic.isBlank()) ? topic.trim() : "Computer Science & Algorithms";
            sourceLabel = effectiveTopic;
            contextBlock = "Topic: " + effectiveTopic;
        }

        String systemPrompt = """
                You are an academic quiz and flashcard generator.
                Return ONLY a valid JSON array (no markdown outside JSON, no commentary) of %d multiple-choice questions and flashcards.
                Each object in the JSON array MUST have these exact keys:
                - "question": string (clear question)
                - "options": array of 4 short strings
                - "correctIndex": integer (0, 1, 2, or 3)
                - "explanation": string (1-2 sentence explanation citing page if known)
                - "flashcardBack": string (concise direct answer for flashcard back)
                """.formatted(safeCount);

        String userPrompt = "SOURCE (" + sourceLabel + "):\n" + contextBlock + "\n\nGenerate " + safeCount + " JSON items:";

        String rawResponse;
        try {
            if (isOnline && onlineAiService.hasApiKey(onlineApiKey)) {
                StringBuilder buf = new StringBuilder();
                onlineAiService.streamOpenAiCompatible(systemPrompt, userPrompt, onlineBaseUrl, onlineModel, onlineApiKey, buf::append);
                rawResponse = buf.toString();
            } else {
                rawResponse = chatModel.call(new Prompt(systemPrompt + "\n\n" + userPrompt)).getResult().getOutput().getText();
            }
        } catch (Exception e) {
            logger.error("Quiz generation LLM call failed: {}", e.getMessage());
            throw new RuntimeException("Failed to generate quiz: " + e.getMessage(), e);
        }

        return parseQuizJson(rawResponse);
    }

    private List<Map<String, Object>> parseQuizJson(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new RuntimeException("Model returned empty quiz response.");
        }
        int start = raw.indexOf('[');
        int end = raw.lastIndexOf(']');
        if (start < 0 || end <= start) {
            throw new RuntimeException("Could not parse quiz JSON from model output.");
        }
        String jsonArray = raw.substring(start, end + 1);
        try {
            return objectMapper.readValue(jsonArray, new TypeReference<>() {});
        } catch (Exception e) {
            throw new RuntimeException("Invalid quiz JSON format: " + e.getMessage(), e);
        }
    }
}
