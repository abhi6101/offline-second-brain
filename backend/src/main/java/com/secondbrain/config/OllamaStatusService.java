package com.secondbrain.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Lightweight Ollama reachability check with strict 2s connect/read timeouts
 * and a 15-second in-memory cache so cloud deployments (e.g. Render) never hang
 * waiting on an unreachable local Ollama server.
 */
@Service
public class OllamaStatusService {
    private static final Logger logger = LoggerFactory.getLogger(OllamaStatusService.class);
    private static final long CACHE_TTL_MS = 15_000L;

    @Value("${spring.ai.ollama.base-url:http://127.0.0.1:11434}")
    private String ollamaBaseUrl;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .build();

    private volatile long lastCheckedAt = 0L;
    private volatile boolean lastReachable = false;

    public boolean isOllamaReachable() {
        long now = System.currentTimeMillis();
        if (now - lastCheckedAt < CACHE_TTL_MS) {
            return lastReachable;
        }
        synchronized (this) {
            now = System.currentTimeMillis();
            if (now - lastCheckedAt < CACHE_TTL_MS) {
                return lastReachable;
            }
            boolean reachable = checkNow();
            lastReachable = reachable;
            lastCheckedAt = System.currentTimeMillis();
            return reachable;
        }
    }

    private boolean checkNow() {
        try {
            String base = (ollamaBaseUrl == null || ollamaBaseUrl.isBlank())
                    ? "http://127.0.0.1:11434"
                    : ollamaBaseUrl.trim().replaceAll("/+$", "");
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(base + "/api/tags"))
                    .timeout(Duration.ofSeconds(2))
                    .GET()
                    .build();
            HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            return response.statusCode() >= 200 && response.statusCode() < 300;
        } catch (Exception e) {
            logger.debug("Ollama unreachable at {}: {}", ollamaBaseUrl, e.getMessage());
            return false;
        }
    }
}
