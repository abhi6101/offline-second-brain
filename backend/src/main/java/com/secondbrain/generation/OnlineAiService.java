package com.secondbrain.generation;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.function.Consumer;

/**
 * Handles Online Mode (ChatGPT-style general AI + optional live web lookup / OpenAI-compatible API).
 * Only invoked when the user explicitly selects ONLINE mode; OFFLINE mode never makes external calls.
 */
@Service
public class OnlineAiService {
    private static final Logger logger = LoggerFactory.getLogger(OnlineAiService.class);

    @Value("${app.online.base-url:https://api.openai.com/v1}")
    private String defaultBaseUrl;

    @Value("${app.online.model:gpt-4o-mini}")
    private String defaultModel;

    @Value("${app.online.api-key:}")
    private String defaultApiKey;

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public OnlineAiService() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(6))
                .build();
        this.objectMapper = new ObjectMapper();
    }

    public boolean hasApiKey(String requestApiKey) {
        return (requestApiKey != null && !requestApiKey.isBlank())
                || (defaultApiKey != null && !defaultApiKey.isBlank());
    }

    /**
     * Fetches lightweight live web context from DuckDuckGo Instant Answer & Wikipedia APIs (no API key required).
     */
    public String fetchWebContext(String query) {
        if (query == null || query.isBlank()) return "";
        StringBuilder sb = new StringBuilder();
        String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8);

        // 1. DuckDuckGo Instant Answer API
        try {
            HttpRequest ddgReq = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.duckduckgo.com/?q=" + encoded + "&format=json&no_html=1&skip_disambig=1"))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", "SecondBrainStudyAssistant/1.0")
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(ddgReq, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200 && resp.body() != null && !resp.body().isBlank()) {
                JsonNode root = objectMapper.readTree(resp.body());
                String abs = root.path("AbstractText").asText("");
                String absUrl = root.path("AbstractURL").asText("");
                if (!abs.isBlank()) {
                    sb.append("[Web Summary");
                    if (!absUrl.isBlank()) sb.append(" - ").append(absUrl);
                    sb.append("]\n").append(abs).append("\n\n");
                }
                JsonNode related = root.path("RelatedTopics");
                if (related.isArray()) {
                    int count = 0;
                    for (JsonNode item : related) {
                        String text = item.path("Text").asText("");
                        if (!text.isBlank()) {
                            sb.append("- ").append(text).append("\n");
                            count++;
                            if (count >= 3) break;
                        }
                    }
                    if (count > 0) sb.append("\n");
                }
            }
        } catch (Exception e) {
            logger.debug("DuckDuckGo lookup skipped: {}", e.getMessage());
        }

        // 2. Wikipedia Search API (great for academic/CS/science definitions)
        try {
            HttpRequest wikiReq = HttpRequest.newBuilder()
                    .uri(URI.create("https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=" + encoded + "&srlimit=2&format=json&utf8=1"))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", "SecondBrainStudyAssistant/1.0")
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(wikiReq, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200 && resp.body() != null) {
                JsonNode searchArr = objectMapper.readTree(resp.body()).path("query").path("search");
                if (searchArr.isArray() && !searchArr.isEmpty()) {
                    sb.append("[Wikipedia Snippets]\n");
                    for (JsonNode hit : searchArr) {
                        String title = hit.path("title").asText("");
                        String snippet = hit.path("snippet").asText("").replaceAll("<[^>]+>", "");
                        if (!title.isBlank() && !snippet.isBlank()) {
                            sb.append("- **").append(title).append("**: ").append(snippet).append("...\n");
                        }
                    }
                }
            }
        } catch (Exception e) {
            logger.debug("Wikipedia lookup skipped: {}", e.getMessage());
        }

        return sb.toString().trim();
    }

    /**
     * Calls an OpenAI-compatible /chat/completions endpoint with streaming SSE enabled.
     */
    public String streamOpenAiCompatible(String systemPrompt, String userPrompt,
                                         String overrideBaseUrl, String overrideModel, String overrideApiKey,
                                         Consumer<String> onToken) throws Exception {
        String apiKey = (overrideApiKey != null && !overrideApiKey.isBlank()) ? overrideApiKey.trim() : defaultApiKey.trim();
        String baseUrl = (overrideBaseUrl != null && !overrideBaseUrl.isBlank()) ? overrideBaseUrl.trim() : defaultBaseUrl.trim();
        String model = (overrideModel != null && !overrideModel.isBlank()) ? overrideModel.trim() : defaultModel.trim();

        if (baseUrl.contains("generativelanguage.googleapis.com") && "gemini-2.5-flash".equalsIgnoreCase(model)) {
            model = "gemini-3.5-flash-lite";
        }

        if (baseUrl.endsWith("/")) {
            baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
        }
        String endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : baseUrl + "/chat/completions";

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("stream", true);
        body.put("temperature", 0.5);
        body.put("messages", List.of(
                Map.of("role", "system", "content", systemPrompt),
                Map.of("role", "user", "content", userPrompt)
        ));

        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .timeout(Duration.ofSeconds(60))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();

        HttpResponse<java.io.InputStream> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofInputStream());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            String errBody = new String(resp.body().readAllBytes(), StandardCharsets.UTF_8);
            throw new RuntimeException("Online AI API returned HTTP " + resp.statusCode() + ": " + errBody);
        }

        StringBuilder full = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(resp.body(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (!line.startsWith("data:")) continue;
                String data = line.substring(5).trim();
                if (data.equals("[DONE]")) break;
                if (data.isEmpty()) continue;

                JsonNode node = objectMapper.readTree(data);
                JsonNode choices = node.path("choices");
                if (choices.isArray() && !choices.isEmpty()) {
                    String delta = choices.get(0).path("delta").path("content").asText("");
                    if (!delta.isEmpty()) {
                        full.append(delta);
                        onToken.accept(delta);
                    }
                }
            }
        }
        return full.toString().trim();
    }
}
