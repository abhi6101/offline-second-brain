package com.secondbrain.ingestion;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
public class TextChunker {

    @Value("${app.rag.chunk-size:1800}")
    private int chunkSizeChars;

    @Value("${app.rag.chunk-overlap:250}")
    private int chunkOverlapChars;

    public List<String> chunkText(String text) {
        List<String> chunks = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return chunks;
        }

        String cleaned = text.trim();
        if (cleaned.length() <= chunkSizeChars) {
            chunks.add(cleaned);
            return chunks;
        }

        int start = 0;
        int totalLen = cleaned.length();

        while (start < totalLen) {
            int end = Math.min(start + chunkSizeChars, totalLen);

            if (end < totalLen) {
                int breakPt = -1;
                // Look for paragraph break
                int pIdx = cleaned.lastIndexOf("\n\n", end);
                if (pIdx != -1 && pIdx > start + (chunkSizeChars / 2)) {
                    breakPt = pIdx + 2;
                } else {
                    // Look for sentence boundary
                    int sIdx = cleaned.lastIndexOf(". ", end);
                    if (sIdx != -1 && sIdx > start + (chunkSizeChars / 2)) {
                        breakPt = sIdx + 2;
                    } else {
                        // Look for space
                        int spaceIdx = cleaned.lastIndexOf(" ", end);
                        if (spaceIdx != -1 && spaceIdx > start + (chunkSizeChars / 2)) {
                            breakPt = spaceIdx + 1;
                        }
                    }
                }

                if (breakPt != -1) {
                    end = breakPt;
                }
            }

            String chunk = cleaned.substring(start, end).trim();
            if (!chunk.isEmpty()) {
                chunks.add(chunk);
            }

            start = Math.max(start + 1, end - chunkOverlapChars);
        }

        return chunks;
    }
}
