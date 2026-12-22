package com.secondbrain.generation;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.secondbrain.dto.QueryRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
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

    public boolean hasAnyApiKey(QueryRequest request) {
        if (request == null) return hasApiKey(null);
        if (request.getOnlineProviders() != null) {
            boolean anySlot = request.getOnlineProviders().stream()
                    .anyMatch(p -> p != null
                            && !Boolean.FALSE.equals(p.getEnabled())
                            && p.getApiKey() != null
                            && !p.getApiKey().isBlank());
            if (anySlot) return true;
        }
        return hasApiKey(request.getOnlineApiKey());
    }

    public record ProviderAttemptResult(String answer, String usedProvider, String usedModel, String fallbackFrom) {}

    public static class OnlineApiException extends RuntimeException {
        private final int statusCode;
        private final String providerName;

        public OnlineApiException(int statusCode, String providerName, String message) {
            super(message);
            this.statusCode = statusCode;
            this.providerName = providerName != null && !providerName.isBlank() ? providerName : "Online AI";
        }

        public int getStatusCode() { return statusCode; }
        public String getProviderName() { return providerName; }

        public boolean isAuthError() {
            return statusCode == 401 || statusCode == 403;
        }

        public boolean isRecoverable() {
            return statusCode == 429 || (statusCode >= 500 && statusCode < 600) || statusCode == 0;
        }

        public String reasonSummary() {
            if (statusCode == 429) return "rate-limited";
            if (statusCode >= 500 && statusCode < 600) return "server error";
            if (statusCode == 0) return "timed out";
            return "HTTP " + statusCode;
        }
    }

    public String inferProviderLabel(String baseUrl, String explicitProvider) {
        if (explicitProvider != null && !explicitProvider.isBlank()) {
            return explicitProvider.trim();
        }
        String lower = baseUrl != null ? baseUrl.toLowerCase(Locale.ROOT) : "";
        if (lower.contains("generativelanguage.googleapis.com")) return "Gemini";
        if (lower.contains("api.groq.com")) return "Groq";
        if (lower.contains("api.openai.com")) return "OpenAI";
        if (lower.contains("openrouter.ai")) return "OpenRouter";
        if (lower.contains("api.deepseek.com")) return "DeepSeek";
        if (lower.contains("api.together.xyz")) return "Together AI";
        return "Custom AI";
    }

    public boolean isVisionCapable(String baseUrl, String model) {
        String u = baseUrl != null ? baseUrl.toLowerCase(Locale.ROOT) : "";
        String m = model != null ? model.toLowerCase(Locale.ROOT) : "";
        if (u.contains("generativelanguage.googleapis.com")) return true;
        if (u.contains("openrouter.ai")) return true;
        if (u.contains("api.openai.com")) {
            return !m.contains("gpt-3.5") && !m.contains("o1-mini");
        }
        if (u.contains("api.groq.com")) {
            return m.contains("vision") || m.contains("llama-4");
        }
        if (u.contains("api.together.xyz")) {
            return m.contains("vision") || m.contains("vl");
        }
        if (u.contains("api.deepseek.com")) {
            return false;
        }
        return m.contains("vision") || m.contains("vl") || m.contains("gpt-4o") || m.contains("gemini") || m.contains("claude-3");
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
     * Executes an OpenAI-compatible request across ordered provider slots when Auto Fallback is enabled.
     * Falls back only on recoverable errors (429, 5xx, timeouts/network) before tokens are emitted.
     * Never silently falls back on 401/403 authentication errors.
     */
    public ProviderAttemptResult streamWithFallback(String systemPrompt,
                                                    String userPrompt,
                                                    QueryRequest request,
                                                    Consumer<String> onToken) throws Exception {
        boolean autoFallback = request != null && Boolean.TRUE.equals(request.getOnlineAutoFallback());
        List<QueryRequest.OnlineProviderConfig> candidates = new ArrayList<>();

        if (request != null && request.getOnlineProviders() != null) {
            for (QueryRequest.OnlineProviderConfig slot : request.getOnlineProviders()) {
                if (slot != null
                        && !Boolean.FALSE.equals(slot.getEnabled())
                        && slot.getApiKey() != null
                        && !slot.getApiKey().isBlank()) {
                    candidates.add(slot);
                }
            }
        }

        if (candidates.isEmpty()) {
            QueryRequest.OnlineProviderConfig single = new QueryRequest.OnlineProviderConfig();
            single.setBaseUrl(request != null ? request.getOnlineBaseUrl() : null);
            single.setModel(request != null ? request.getOnlineModel() : null);
            single.setApiKey(request != null ? request.getOnlineApiKey() : null);
            single.setProvider(inferProviderLabel(single.getBaseUrl(), null));
            candidates.add(single);
        } else if (!autoFallback && candidates.size() > 1) {
            candidates = List.of(candidates.get(0));
        }

        String firstFailedReason = null;
        OnlineApiException lastRecoverable = null;
        List<QueryRequest.AttachedImageDto> attachedImages = request != null ? request.getAttachedImages() : null;
        boolean hasImages = attachedImages != null && !attachedImages.isEmpty();

        for (int i = 0; i < candidates.size(); i++) {
            QueryRequest.OnlineProviderConfig slot = candidates.get(i);
            String baseUrl = (slot.getBaseUrl() != null && !slot.getBaseUrl().isBlank())
                    ? slot.getBaseUrl().trim()
                    : defaultBaseUrl.trim();
            String model = (slot.getModel() != null && !slot.getModel().isBlank())
                    ? slot.getModel().trim()
                    : defaultModel.trim();
            String apiKey = (slot.getApiKey() != null && !slot.getApiKey().isBlank())
                    ? slot.getApiKey().trim()
                    : defaultApiKey.trim();
            String providerName = inferProviderLabel(baseUrl, slot.getProvider());

            if (baseUrl.contains("generativelanguage.googleapis.com") && "gemini-2.5-flash".equalsIgnoreCase(model)) {
                model = "gemini-3.5-flash-lite";
            }

            if (hasImages && !isVisionCapable(baseUrl, model)) {
                OnlineApiException visionErr = new OnlineApiException(
                        422,
                        providerName,
                        providerName + " (" + model + ") is text-only and does not support image attachments. Switch to Gemini, OpenAI, or OpenRouter to analyze images."
                );
                if (autoFallback && i < candidates.size() - 1) {
                    if (firstFailedReason == null) {
                        firstFailedReason = providerName + " is text-only";
                    }
                    lastRecoverable = visionErr;
                    continue;
                }
                throw visionErr;
            }

            AtomicInteger emittedCount = new AtomicInteger(0);
            try {
                String answer = streamOpenAiCompatible(
                        systemPrompt,
                        userPrompt,
                        baseUrl,
                        model,
                        apiKey,
                        providerName,
                        attachedImages,
                        tok -> {
                            emittedCount.incrementAndGet();
                            onToken.accept(tok);
                        }
                );
                return new ProviderAttemptResult(answer, providerName, model, firstFailedReason);
            } catch (OnlineApiException ex) {
                if (ex.isAuthError()) {
                    throw new OnlineApiException(
                            ex.getStatusCode(),
                            providerName,
                            "Authentication failed for " + providerName + " (HTTP " + ex.getStatusCode() + "). Please check your API key."
                    );
                }
                if (autoFallback && ex.isRecoverable() && emittedCount.get() == 0 && i < candidates.size() - 1) {
                    if (firstFailedReason == null) {
                        firstFailedReason = providerName + " " + ex.reasonSummary();
                    }
                    logger.warn("Online provider {} failed ({}); falling back to next configured provider.",
                            providerName, ex.getStatusCode() == 0 ? "timeout/network" : "HTTP " + ex.getStatusCode());
                    lastRecoverable = ex;
                    continue;
                }
                throw ex;
            }
        }

        if (lastRecoverable != null) {
            throw lastRecoverable;
        }
        throw new OnlineApiException(0, "Online AI", "All configured online providers failed.");
    }

    /**
     * Calls an OpenAI-compatible /chat/completions endpoint with streaming SSE enabled.
     */
    public String streamOpenAiCompatible(String systemPrompt, String userPrompt,
                                         String overrideBaseUrl, String overrideModel, String overrideApiKey,
                                         Consumer<String> onToken) throws Exception {
        return streamOpenAiCompatible(systemPrompt, userPrompt, overrideBaseUrl, overrideModel, overrideApiKey, null, null, onToken);
    }

    public String streamOpenAiCompatible(String systemPrompt, String userPrompt,
                                         String overrideBaseUrl, String overrideModel, String overrideApiKey,
                                         String providerLabel,
                                         List<QueryRequest.AttachedImageDto> attachedImages,
                                         Consumer<String> onToken) throws Exception {
        String apiKey = (overrideApiKey != null && !overrideApiKey.isBlank()) ? overrideApiKey.trim() : defaultApiKey.trim();
        String baseUrl = (overrideBaseUrl != null && !overrideBaseUrl.isBlank()) ? overrideBaseUrl.trim() : defaultBaseUrl.trim();
        String model = (overrideModel != null && !overrideModel.isBlank()) ? overrideModel.trim() : defaultModel.trim();
        String providerName = inferProviderLabel(baseUrl, providerLabel);

        if (baseUrl.contains("generativelanguage.googleapis.com") && "gemini-2.5-flash".equalsIgnoreCase(model)) {
            model = "gemini-3.5-flash-lite";
        }

        if (baseUrl.endsWith("/")) {
            baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
        }
        String endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : baseUrl + "/chat/completions";

        Object userMessageContent = userPrompt;
        if (attachedImages != null && !attachedImages.isEmpty()) {
            List<Map<String, Object>> parts = new ArrayList<>();
            parts.add(Map.of("type", "text", "text", userPrompt));
            for (QueryRequest.AttachedImageDto img : attachedImages) {
                if (img != null && img.getDataUrl() != null && !img.getDataUrl().isBlank()) {
                    parts.add(Map.of(
                            "type", "image_url",
                            "image_url", Map.of("url", img.getDataUrl().trim())
                    ));
                }
            }
            userMessageContent = parts;
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("stream", true);
        body.put("temperature", 0.5);
        body.put("messages", List.of(
                Map.of("role", "system", "content", systemPrompt),
                Map.of("role", "user", "content", userMessageContent)
        ));

        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .timeout(Duration.ofSeconds(60))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();

        HttpResponse<java.io.InputStream> resp;
        try {
            resp = httpClient.send(req, HttpResponse.BodyHandlers.ofInputStream());
        } catch (HttpTimeoutException e) {
            throw new OnlineApiException(0, providerName, providerName + " request timed out.");
        } catch (IOException e) {
            throw new OnlineApiException(0, providerName, providerName + " connection failed: " + e.getMessage());
        }

        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            String errBody = new String(resp.body().readAllBytes(), StandardCharsets.UTF_8);
            throw new OnlineApiException(resp.statusCode(), providerName,
                    providerName + " API returned HTTP " + resp.statusCode() + ": " + errBody);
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
