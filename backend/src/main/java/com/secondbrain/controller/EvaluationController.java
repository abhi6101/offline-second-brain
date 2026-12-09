package com.secondbrain.controller;

import com.secondbrain.dto.EvalPairDto;
import com.secondbrain.dto.EvalRunResponseDto;
import com.secondbrain.evaluation.EvaluationService;
import com.secondbrain.security.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/eval")
public class EvaluationController {

    private final EvaluationService evaluationService;

    public EvaluationController(EvaluationService evaluationService) {
        this.evaluationService = evaluationService;
    }

    @GetMapping("/metrics")
    public ResponseEntity<?> getMetrics(@RequestParam(value = "topK", required = false) Integer topK,
                                        @RequestParam(value = "similarityThreshold", required = false) Double similarityThreshold,
                                        @AuthenticationPrincipal UserPrincipal userPrincipal) {
        EvalRunResponseDto report = evaluationService.runHitAtKBenchmark(userPrincipal.getId(), topK, similarityThreshold);
        return ResponseEntity.ok(Map.of("status", "ok", "report", report));
    }

    @PostMapping("/run")
    public ResponseEntity<?> runEvaluation(@RequestParam(value = "topK", required = false) Integer topK,
                                           @RequestParam(value = "similarityThreshold", required = false) Double similarityThreshold,
                                           @AuthenticationPrincipal UserPrincipal userPrincipal) {
        EvalRunResponseDto report = evaluationService.runHitAtKBenchmark(userPrincipal.getId(), topK, similarityThreshold);
        return ResponseEntity.ok(Map.of("report", report));
    }

    @GetMapping("/pairs")
    public ResponseEntity<?> listEvalPairs(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        List<EvalPairDto> pairs = evaluationService.getUserEvalPairs(userPrincipal.getId());
        return ResponseEntity.ok(Map.of("pairs", pairs));
    }

    @PostMapping("/pairs")
    public ResponseEntity<?> createEvalPair(@RequestBody EvalPairDto dto,
                                            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        EvalPairDto created = evaluationService.addEvalPair(
                userPrincipal.getId(),
                dto.getDocId(),
                dto.getExpectedPage(),
                dto.getQueryText(),
                dto.getExpectedAnswer()
        );
        return ResponseEntity.ok(Map.of("status", "ok", "pair", created));
    }

    @PostMapping("/seed-samples")
    public ResponseEntity<?> seedSamplePairs(@AuthenticationPrincipal UserPrincipal userPrincipal) {
        int seeded = evaluationService.autoSeedSamplePairs(userPrincipal.getId());
        return ResponseEntity.ok(Map.of("status", "ok", "pairsSeeded", seeded));
    }

    @DeleteMapping("/pairs/{id}")
    public ResponseEntity<?> deleteEvalPair(@PathVariable String id,
                                            @AuthenticationPrincipal UserPrincipal userPrincipal) {
        evaluationService.deleteEvalPair(userPrincipal.getId(), id);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
