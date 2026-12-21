package com.secondbrain.admin;

import com.secondbrain.config.PersistentVectorStore;
import com.secondbrain.dto.AdminStatsDto;
import com.secondbrain.dto.AdminUserDto;
import com.secondbrain.model.Document;
import com.secondbrain.model.Role;
import com.secondbrain.model.User;
import com.secondbrain.repository.ChatThreadRepository;
import com.secondbrain.repository.DocumentPageRepository;
import com.secondbrain.repository.DocumentRepository;
import com.secondbrain.repository.EvaluationPairRepository;
import com.secondbrain.repository.QueryLogRepository;
import com.secondbrain.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

@Service
public class AdminService {
    private static final Logger logger = LoggerFactory.getLogger(AdminService.class);

    private final UserRepository userRepository;
    private final DocumentRepository documentRepository;
    private final DocumentPageRepository documentPageRepository;
    private final QueryLogRepository queryLogRepository;
    private final ChatThreadRepository chatThreadRepository;
    private final EvaluationPairRepository evalPairRepository;
    private final PersistentVectorStore persistentVectorStore;

    public AdminService(UserRepository userRepository,
                        DocumentRepository documentRepository,
                        DocumentPageRepository documentPageRepository,
                        QueryLogRepository queryLogRepository,
                        ChatThreadRepository chatThreadRepository,
                        EvaluationPairRepository evalPairRepository,
                        PersistentVectorStore persistentVectorStore) {
        this.userRepository = userRepository;
        this.documentRepository = documentRepository;
        this.documentPageRepository = documentPageRepository;
        this.queryLogRepository = queryLogRepository;
        this.chatThreadRepository = chatThreadRepository;
        this.evalPairRepository = evalPairRepository;
        this.persistentVectorStore = persistentVectorStore;
    }

    public AdminStatsDto getSystemStats() {
        AdminStatsDto stats = new AdminStatsDto();
        stats.setTotalUsers(userRepository.count());
        stats.setActiveUsers(userRepository.countByEnabledTrue());
        stats.setTotalDocuments(documentRepository.count());
        stats.setTotalPages(documentRepository.sumTotalPages());
        stats.setTotalChunks(documentRepository.sumTotalChunks());
        stats.setTotalQueries(queryLogRepository.count());

        Double avgRet = queryLogRepository.avgGlobalRetrievalMs();
        Double avgGen = queryLogRepository.avgGlobalGenerationMs();
        stats.setAvgRetrievalMs(avgRet != null ? Math.round(avgRet * 10.0) / 10.0 : 0.0);
        stats.setAvgGenerationMs(avgGen != null ? Math.round(avgGen * 10.0) / 10.0 : 0.0);
        stats.setAvgTotalLatencyMs(Math.round((stats.getAvgRetrievalMs() + stats.getAvgGenerationMs()) * 10.0) / 10.0);

        long positive = queryLogRepository.countByFeedback(1);
        long negative = queryLogRepository.countByFeedback(-1);
        long totalRated = positive + negative;

        stats.setPositiveFeedback(positive);
        stats.setNegativeFeedback(negative);
        stats.setSatisfactionRate(totalRated > 0 ? Math.round((double) positive / totalRated * 1000.0) / 10.0 : 100.0);

        long totalQueries = stats.getTotalQueries();
        long refusedCount = queryLogRepository.countByRefusedTrue();
        stats.setRefusalRate(totalQueries > 0 ? Math.round((double) refusedCount / totalQueries * 1000.0) / 10.0 : 0.0);

        Double avgConf = queryLogRepository.avgGlobalTopSimilarityScore();
        stats.setAvgConfidenceScore(avgConf != null ? Math.round(avgConf * 1000.0) / 1000.0 : 0.0);

        return stats;
    }

    public List<AdminUserDto> getAllUsers() {
        List<User> users = userRepository.findAll();
        List<AdminUserDto> result = new ArrayList<>();

        for (User u : users) {
            long docCount = documentRepository.countByUserId(u.getId());
            long pageCount = documentRepository.sumPagesByUserId(u.getId());
            long chunkCount = documentRepository.sumChunksByUserId(u.getId());
            long queryCount = queryLogRepository.countByUserId(u.getId());

            long userRefused = queryLogRepository.countByUserIdAndRefusedTrue(u.getId());
            double refusalRate = queryCount > 0 ? Math.round((double) userRefused / queryCount * 1000.0) / 10.0 : 0.0;

            AdminUserDto dto = new AdminUserDto(
                    u.getId(),
                    u.getUsername(),
                    u.getRole(),
                    u.isEnabled(),
                    u.getCreatedAt(),
                    docCount,
                    pageCount,
                    chunkCount,
                    queryCount,
                    refusalRate
            );
            dto.setEmail(u.getEmail());
            dto.setEmailVerified(u.isEmailVerified());
            dto.setProfileCompleted(u.isProfileCompleted());
            result.add(dto);
        }

        return result;
    }

    @Transactional
    public void updateUserStatus(Long targetUserId, boolean enabled, Long adminUserId) {
        if (targetUserId.equals(adminUserId)) {
            throw new IllegalArgumentException("Admins cannot disable their own account.");
        }

        User user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        if (!enabled && user.getRole() == Role.ROLE_ADMIN) {
            long activeAdmins = userRepository.countByRoleAndEnabledTrue(Role.ROLE_ADMIN);
            if (activeAdmins <= 1) {
                throw new IllegalArgumentException("Cannot disable the last active Administrator account.");
            }
        }

        user.setEnabled(enabled);
        userRepository.save(user);
        logger.info("Admin {} updated user {} status to enabled={}", adminUserId, targetUserId, enabled);
    }

    @Transactional
    public void updateUserRole(Long targetUserId, Role role, Long adminUserId) {
        if (targetUserId.equals(adminUserId) && role != Role.ROLE_ADMIN) {
            throw new IllegalArgumentException("Admins cannot revoke their own admin role.");
        }

        User user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        if (user.getRole() == Role.ROLE_ADMIN && role != Role.ROLE_ADMIN) {
            long activeAdmins = userRepository.countByRoleAndEnabledTrue(Role.ROLE_ADMIN);
            if (activeAdmins <= 1) {
                throw new IllegalArgumentException("Cannot demote the last active Administrator account.");
            }
        }

        user.setRole(role);
        userRepository.save(user);
        logger.info("Admin {} changed user {} role to {}", adminUserId, targetUserId, role);
    }

    @Transactional
    public void deleteUser(Long targetUserId, Long adminUserId) {
        if (targetUserId.equals(adminUserId)) {
            throw new IllegalArgumentException("Admins cannot delete their own account.");
        }

        User user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        if (user.getRole() == Role.ROLE_ADMIN) {
            long activeAdmins = userRepository.countByRoleAndEnabledTrue(Role.ROLE_ADMIN);
            if (activeAdmins <= 1) {
                throw new IllegalArgumentException("Cannot delete the last active Administrator account.");
            }
        }

        // 1. Delete physical PDF files
        List<Document> docs = documentRepository.findByUserIdOrderByUploadedAtDesc(targetUserId);
        for (Document d : docs) {
            try {
                File f = new File(d.getFilePath());
                if (f.exists()) {
                    f.delete();
                }
                documentPageRepository.deleteByDocId(d.getId());
            } catch (Exception e) {
                logger.warn("Failed to delete physical file for doc {}: {}", d.getId(), e.getMessage());
            }
        }

        // 2. Cascade delete in SQL
        evalPairRepository.deleteByUserId(targetUserId);
        queryLogRepository.deleteByUserId(targetUserId);
        chatThreadRepository.deleteByUserId(targetUserId);
        documentRepository.deleteByUserId(targetUserId);
        userRepository.delete(user);

        // 3. Cascade delete vector embeddings in persistent SimpleVectorStore
        try {
            persistentVectorStore.deleteByUserId(targetUserId);
            logger.info("Cleaned up persistent vector store entries for deleted user {}", targetUserId);
        } catch (Exception e) {
            logger.warn("Error cleaning persistent vector store: {}", e.getMessage());
        }

        logger.info("Admin {} completely deleted user {} and all associated data.", adminUserId, targetUserId);
    }
}
