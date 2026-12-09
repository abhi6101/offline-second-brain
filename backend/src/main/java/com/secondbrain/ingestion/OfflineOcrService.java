package com.secondbrain.ingestion;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/**
 * 100% Offline OCR service powered by a local Ollama Vision model (e.g. qwen2.5vl:3b).
 * Transcribes handwritten notes and scanned PDF pages without any internet connection.
 */
@Service
public class OfflineOcrService {
    private static final Logger logger = LoggerFactory.getLogger(OfflineOcrService.class);

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Value("${spring.ai.ollama.base-url:http://127.0.0.1:11434}")
    private String ollamaBaseUrl;

    @Value("${app.ocr.vision-model:qwen2.5vl:3b}")
    private String visionModel;

    public OfflineOcrService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public String getVisionModel() {
        return visionModel;
    }

    public boolean isVisionModelAvailable() {
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(ollamaBaseUrl + "/api/tags"))
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) return false;

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode models = root.path("models");
            if (!models.isArray()) return false;

            String targetPrefix = visionModel.split(":")[0].toLowerCase();
            for (JsonNode m : models) {
                String name = m.path("name").asText("").toLowerCase();
                if (name.equals(visionModel.toLowerCase()) || name.startsWith(targetPrefix + ":")) {
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            logger.warn("Could not check Ollama vision model availability: {}", e.getMessage());
            return false;
        }
    }

    public String transcribeImage(byte[] imageBytes) {
        if (imageBytes == null || imageBytes.length == 0) {
            return "";
        }

        try {
            String base64Image = Base64.getEncoder().encodeToString(imageBytes);

            Map<String, Object> message = Map.of(
                    "role", "user",
                    "content", "Transcribe ALL handwritten and printed text from this study note page accurately. " +
                            "Preserve headings, bullet points, definitions, and math formulas cleanly. " +
                            "Output only the transcribed text with no extra commentary.",
                    "images", List.of(base64Image)
            );

            Map<String, Object> payload = Map.of(
                    "model", visionModel,
                    "messages", List.of(message),
                    "stream", false,
                    "options", Map.of(
                            "temperature", 0.1,
                            "num_predict", 2048
                    )
            );

            String jsonBody = objectMapper.writeValueAsString(payload);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(ollamaBaseUrl + "/api/chat"))
                    .timeout(Duration.ofMinutes(3))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                logger.warn("Ollama Vision OCR returned HTTP {}: {}", response.statusCode(), response.body());
                return "";
            }

            JsonNode root = objectMapper.readTree(response.body());
            return root.path("message").path("content").asText("").trim();
        } catch (Exception e) {
            logger.error("Offline Vision OCR failed: {}", e.getMessage());
            return "";
        }
    }

    public String transcribeImageOnline(byte[] imageBytes,
                                        String mimeType,
                                        String baseUrl,
                                        String model,
                                        String apiKey) {
        if (imageBytes == null || imageBytes.length == 0 || apiKey == null || apiKey.isBlank()) {
            return "";
        }

        try {
            String effectiveBaseUrl = (baseUrl == null || baseUrl.isBlank())
                    ? "https://generativelanguage.googleapis.com/v1beta/openai"
                    : baseUrl.trim().replaceAll("/+$", "");
            String effectiveModel = (model == null || model.isBlank())
                    ? "gemini-3.5-flash-lite"
                    : model.trim();
            String effectiveMime = (mimeType == null || mimeType.isBlank()) ? "image/png" : mimeType;

            String base64Image = Base64.getEncoder().encodeToString(imageBytes);
            String dataUrl = "data:" + effectiveMime + ";base64," + base64Image;

            Map<String, Object> textPart = Map.of(
                    "type", "text",
                    "text", "Transcribe ALL handwritten and printed text from this study note page accurately. " +
                            "Preserve headings, bullet points, definitions, and math formulas cleanly. " +
                            "Output only the transcribed text with no extra commentary."
            );
            Map<String, Object> imagePart = Map.of(
                    "type", "image_url",
                    "image_url", Map.of("url", dataUrl)
            );

            Map<String, Object> payload = Map.of(
                    "model", effectiveModel,
                    "messages", List.of(Map.of(
                            "role", "user",
                            "content", List.of(textPart, imagePart)
                    )),
                    "temperature", 0.1,
                    "max_tokens", 2048
            );

            String jsonBody = objectMapper.writeValueAsString(payload);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(effectiveBaseUrl + "/chat/completions"))
                    .timeout(Duration.ofSeconds(45))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                logger.warn("Online Vision OCR returned HTTP {}: {}", response.statusCode(), response.body());
                return "";
            }

            JsonNode root = objectMapper.readTree(response.body());
            return root.path("choices").path(0).path("message").path("content").asText("").trim();
        } catch (Exception e) {
            logger.warn("Online Vision OCR failed ({}), falling back if available: {}", e.getClass().getSimpleName(), e.getMessage());
            return "";
        }
    }
}
