package com.secondbrain.dto;

import com.secondbrain.model.Role;
import java.time.LocalDateTime;

public class AdminUserDto {
    private Long id;
    private String username;
    private String email;
    private boolean emailVerified;
    private boolean profileCompleted;
    private Role role;
    private boolean enabled;
    private LocalDateTime createdAt;
    private long documentCount;
    private long pageCount;
    private long chunkCount;
    private long queryCount;
    private double refusalRate;

    public AdminUserDto() {}
    public AdminUserDto(Long id, String username, Role role, boolean enabled, LocalDateTime createdAt, long documentCount, long pageCount, long queryCount) {
        this(id, username, role, enabled, createdAt, documentCount, pageCount, 0, queryCount, 0.0);
    }

    public AdminUserDto(Long id, String username, Role role, boolean enabled, LocalDateTime createdAt, long documentCount, long pageCount, long chunkCount, long queryCount, double refusalRate) {
        this.id = id;
        this.username = username;
        this.role = role;
        this.enabled = enabled;
        this.createdAt = createdAt;
        this.documentCount = documentCount;
        this.pageCount = pageCount;
        this.chunkCount = chunkCount;
        this.queryCount = queryCount;
        this.refusalRate = refusalRate;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public boolean isEmailVerified() { return emailVerified; }
    public void setEmailVerified(boolean emailVerified) { this.emailVerified = emailVerified; }

    public boolean isProfileCompleted() { return profileCompleted; }
    public void setProfileCompleted(boolean profileCompleted) { this.profileCompleted = profileCompleted; }

    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public long getDocumentCount() { return documentCount; }
    public void setDocumentCount(long documentCount) { this.documentCount = documentCount; }

    public long getPageCount() { return pageCount; }
    public void setPageCount(long pageCount) { this.pageCount = pageCount; }

    public long getChunkCount() { return chunkCount; }
    public void setChunkCount(long chunkCount) { this.chunkCount = chunkCount; }

    public long getQueryCount() { return queryCount; }
    public void setQueryCount(long queryCount) { this.queryCount = queryCount; }

    public double getRefusalRate() { return refusalRate; }
    public void setRefusalRate(double refusalRate) { this.refusalRate = refusalRate; }
}
