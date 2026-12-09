package com.secondbrain.evaluation;

import com.secondbrain.dto.EvalPairDto;
import com.secondbrain.dto.EvalRunResponseDto;
import com.secondbrain.model.Document;
import com.secondbrain.model.EvaluationPair;
import com.secondbrain.repository.DocumentRepository;
import com.secondbrain.repository.EvaluationPairRepository;
import com.secondbrain.retrieval.RetrievalService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class EvaluationService {

    private final EvaluationPairRepository evalPairRepository;
    private final DocumentRepository documentRepository;
    private final RetrievalService retrievalService;

    @Value("${app.rag.top-k:5}")
    private int topK;

    public EvaluationService(EvaluationPairRepository evalPairRepository,
                             DocumentRepository documentRepository,
                             RetrievalService retrievalService) {
        this.evalPairRepository = evalPairRepository;
        this.documentRepository = documentRepository;
        this.retrievalService = retrievalService;
    }

    public EvalRunResponseDto runHitAtKBenchmark(Long userId) {
        return runHitAtKBenchmark(userId, null, null);
    }

    public EvalRunResponseDto runHitAtKBenchmark(Long userId, Integer customTopK, Double customThreshold) {
        List<EvaluationPair> pairs = evalPairRepository.findByUserIdOrderByCreatedAtDesc(userId);
        int effectiveK = (customTopK != null && customTopK >= 1 && customTopK <= 10) ? customTopK : topK;

        if (pairs.isEmpty()) {
            return new EvalRunResponseDto(0, 0, 0.0, effectiveK, 0.0, 0.0, 0.0, Collections.emptyList());
        }

        int total = pairs.size();
        int hits = 0;
        double sumReciprocalRank = 0.0;
        double totalRetMs = 0;
        List<EvalRunResponseDto.EvalResultItemDto> items = new ArrayList<>();

        for (EvaluationPair pair : pairs) {
            String targetDocId = pair.getDocId();
            int targetPage = pair.getExpectedPage();
            String query = pair.getQueryText();

            String targetFileName = documentRepository.findById(targetDocId)
                    .map(Document::getFileName)
                    .orElse("Unknown");

            long t0 = System.currentTimeMillis();
            List<org.springframework.ai.document.Document> chunks = retrievalService.retrieveRelevantChunks(
                    userId, query, null, effectiveK, customThreshold
            );
            long t1 = System.currentTimeMillis();
            double retMs = (double) (t1 - t0);
            totalRetMs += retMs;

            boolean hit = false;
            Integer hitRank = null;
            double rr = 0.0;

            for (int r = 0; r < chunks.size(); r++) {
                org.springframework.ai.document.Document chunk = chunks.get(r);
                Map<String, Object> meta = chunk.getMetadata();

                String cDocId = (String) meta.get("docId");
                int cPage = meta.containsKey("pageNumber") ? ((Number) meta.get("pageNumber")).intValue() : -1;

                if (targetDocId.equals(cDocId) && targetPage == cPage) {
                    hit = true;
                    hitRank = r + 1;
                    rr = Math.round((1.0 / (r + 1)) * 1000.0) / 1000.0;
                    break;
                }
            }

            if (hit) {
                hits++;
                sumReciprocalRank += rr;
            }

            items.add(new EvalRunResponseDto.EvalResultItemDto(
                    pair.getId(),
                    query,
                    targetFileName,
                    targetDocId,
                    targetPage,
                    hit,
                    hitRank,
                    rr,
                    retMs
            ));
        }

        double hitRate = Math.round((double) hits / total * 1000.0) / 10.0;
        double mrr = Math.round((sumReciprocalRank / total) * 1000.0) / 1000.0;
        double precisionAtK = Math.round(((double) hits / (total * effectiveK)) * 1000.0) / 10.0;
        double avgRet = Math.round((totalRetMs / total) * 10.0) / 10.0;

        return new EvalRunResponseDto(total, hits, hitRate, effectiveK, mrr, precisionAtK, avgRet, items);
    }

    public List<EvalPairDto> getUserEvalPairs(Long userId) {
        List<EvaluationPair> pairs = evalPairRepository.findByUserIdOrderByCreatedAtDesc(userId);
        List<EvalPairDto> result = new ArrayList<>();
        for (EvaluationPair p : pairs) {
            String fileName = documentRepository.findById(p.getDocId())
                    .map(Document::getFileName)
                    .orElse("Unknown");
            result.add(new EvalPairDto(p.getId(), p.getDocId(), fileName, p.getExpectedPage(), p.getQueryText(), p.getExpectedAnswer()));
        }
        return result;
    }

    @Transactional
    public EvalPairDto addEvalPair(Long userId, String docId, int expectedPage, String queryText, String expectedAnswer) {
        Document doc = documentRepository.findByIdAndUserId(docId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Document not found"));

        String id = UUID.randomUUID().toString();
        EvaluationPair pair = new EvaluationPair(id, userId, docId, expectedPage, queryText, expectedAnswer);
        evalPairRepository.save(pair);

        return new EvalPairDto(id, docId, doc.getFileName(), expectedPage, queryText, expectedAnswer);
    }

    @Transactional
    public int autoSeedSamplePairs(Long userId) {
        List<Document> docs = documentRepository.findByUserIdOrderByUploadedAtDesc(userId);
        if (docs.isEmpty()) {
            return 0;
        }

        int seeded = 0;
        for (Document doc : docs) {
            String pairId = UUID.randomUUID().toString();
            EvaluationPair pair = new EvaluationPair(
                    pairId,
                    userId,
                    doc.getId(),
                    1,
                    "What are the main concepts or topics introduced in " + doc.getFileName() + "?",
                    "Overview or introduction from Page 1."
            );
            evalPairRepository.save(pair);
            seeded++;
            if (seeded >= 3) break;
        }

        return seeded;
    }

    @Transactional
    public void deleteEvalPair(Long userId, String pairId) {
        EvaluationPair pair = evalPairRepository.findByIdAndUserId(pairId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Evaluation pair not found"));
        evalPairRepository.delete(pair);
    }
}
