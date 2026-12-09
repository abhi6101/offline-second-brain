package com.secondbrain.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class HealthController {
    private static final Logger logger = LoggerFactory.getLogger(HealthController.class);

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Value("${spring.ai.ollama.base-url:http://127.0.0.1:11434}")
    private String ollamaBaseUrl;

    public HealthController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = new ObjectMapper();
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
    }

    @GetMapping("/health")
    public ResponseEntity<?> getPublicHealth() {
        return ResponseEntity.ok(checkSystemHealth());
    }

    @GetMapping("/admin/health")
    public ResponseEntity<?> getAdminHealth() {
        return ResponseEntity.ok(checkSystemHealth());
    }

    private Map<String, Object> checkSystemHealth() {
        Map<String, Object> response = new HashMap<>();
        response.put("timestamp", LocalDateTime.now().toString());

        // 1. Database Check
        boolean dbHealthy = false;
        try {
            Integer val = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            dbHealthy = (val != null && val == 1);
        } catch (Exception e) {
            logger.warn("Database health check failed: {}", e.getMessage());
        }
        response.put("database", dbHealthy ? "HEALTHY" : "UNHEALTHY");

        // 2. Ollama & Models Check
        boolean ollamaHealthy = false;
        boolean hasEmbeddingModel = false;
        boolean hasLlmModel = false;

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(ollamaBaseUrl + "/api/tags"))
                    .timeout(Duration.ofSeconds(3))
                    .GET()
                    .build();

            HttpResponse<String> httpResponse = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (httpResponse.statusCode() == 200) {
                ollamaHealthy = true;
                JsonNode root = objectMapper.readTree(httpResponse.body());
                JsonNode modelsNode = root.get("models");
                if (modelsNode != null && modelsNode.isArray()) {
                    for (JsonNode m : modelsNode) {
                        String name = m.get("name").asText().toLowerCase();
                        if (name.contains("nomic-embed-text")) {
                            hasEmbeddingModel = true;
                        }
                        if (name.contains("qwen2.5:3b") || name.contains("qwen2.5")) {
                            hasLlmModel = true;
                        }
                    }
                }
            }
        } catch (Exception e) {
            logger.warn("Ollama health check failed: {}", e.getMessage());
        }

        response.put("ollama", ollamaHealthy ? "HEALTHY" : "UNREACHABLE");
        response.put("ollamaBaseUrl", ollamaBaseUrl);

        Map<String, Object> models = new HashMap<>();
        models.put("embeddingModelPresent", hasEmbeddingModel);
        models.put("llmModelPresent", hasLlmModel);
        response.put("models", models);

        // Overall Status
        if (dbHealthy && ollamaHealthy && hasEmbeddingModel && hasLlmModel) {
            response.put("status", "UP");
        } else if (dbHealthy && ollamaHealthy) {
            response.put("status", "DEGRADED");
        } else {
            response.put("status", "DOWN");
        }

        return response;
    }
}
