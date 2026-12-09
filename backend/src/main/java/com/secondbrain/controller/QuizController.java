package com.secondbrain.controller;

import com.secondbrain.generation.QuizService;
import com.secondbrain.security.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/quiz")
public class QuizController {

    private final QuizService quizService;

    public QuizController(QuizService quizService) {
        this.quizService = quizService;
    }

    @PostMapping("/generate")
    public ResponseEntity<?> generateQuiz(@RequestBody Map<String, Object> body,
                                          @AuthenticationPrincipal UserPrincipal userPrincipal) {
        String docId = body.get("docId") instanceof String s ? s : null;
        String threadId = body.get("threadId") instanceof String s ? s : null;
        String topic = body.get("topic") instanceof String s ? s : null;
        String mode = body.get("mode") instanceof String s ? s : "OFFLINE";
        int count = body.get("count") instanceof Number n ? n.intValue() : 5;

        String onlineBaseUrl = body.get("onlineBaseUrl") instanceof String s ? s : null;
        String onlineModel = body.get("onlineModel") instanceof String s ? s : null;
        String onlineApiKey = body.get("onlineApiKey") instanceof String s ? s : null;

        try {
            List<Map<String, Object>> items = quizService.generateQuiz(
                    userPrincipal.getId(), docId, threadId, topic, count, mode,
                    onlineBaseUrl, onlineModel, onlineApiKey
            );
            return ResponseEntity.ok(Map.of("items", items));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("message", e.getMessage() != null ? e.getMessage() : "Quiz generation failed."));
        }
    }
}
