package com.secondbrain.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "chat_threads")
public class ChatThread {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false)
    private Long userId;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false)
    private Boolean pinned = false;

    @Column(length = 16)
    private String mode = "OFFLINE";

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    public ChatThread() {}

    public ChatThread(String id, Long userId, String title) {
        this.id = id;
        this.userId = userId;
        this.title = title;
        this.pinned = false;
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public boolean isPinned() { return Boolean.TRUE.equals(pinned); }
    public void setPinned(Boolean pinned) { this.pinned = pinned != null ? pinned : false; }

    public String getMode() { return mode != null && !mode.isBlank() ? mode : "OFFLINE"; }
    public void setMode(String mode) { this.mode = (mode != null && !mode.isBlank()) ? mode.toUpperCase() : "OFFLINE"; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
