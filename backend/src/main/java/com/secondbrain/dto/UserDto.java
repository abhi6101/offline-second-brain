package com.secondbrain.dto;

import com.secondbrain.model.Role;
import com.secondbrain.model.User;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;

public class UserDto {
    private Long id;
    private String username;
    private Role role;
    private boolean enabled;
    private String displayName;
    private String email;
    private boolean emailVerified;
    private boolean profileCompleted;
    private Instant usernameChangedAt;
    private Instant nextUsernameChangeAt;
    private String institution;
    private String studyFocus;
    private String bio;
    private LocalDateTime createdAt;

    public UserDto() {}

    public UserDto(Long id, String username, Role role, boolean enabled) {
        this.id = id;
        this.username = username;
        this.role = role;
        this.enabled = enabled;
    }

    public static UserDto fromUser(User user) {
        if (user == null) return null;
        UserDto dto = new UserDto(user.getId(), user.getUsername(), user.getRole(), user.isEnabled());
        dto.setDisplayName(user.getDisplayName());
        dto.setEmail(user.getEmail());
        dto.setEmailVerified(user.isEmailVerified());
        dto.setProfileCompleted(user.isProfileCompleted());
        dto.setUsernameChangedAt(user.getUsernameChangedAt());
        if (user.getUsernameChangedAt() != null) {
            dto.setNextUsernameChangeAt(user.getUsernameChangedAt().plus(Duration.ofDays(15)));
        }
        dto.setInstitution(user.getInstitution());
        dto.setStudyFocus(user.getStudyFocus());
        dto.setBio(user.getBio());
        dto.setCreatedAt(user.getCreatedAt());
        return dto;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }

    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public boolean isEmailVerified() { return emailVerified; }
    public void setEmailVerified(boolean emailVerified) { this.emailVerified = emailVerified; }

    public boolean isProfileCompleted() { return profileCompleted; }
    public void setProfileCompleted(boolean profileCompleted) { this.profileCompleted = profileCompleted; }

    public Instant getUsernameChangedAt() { return usernameChangedAt; }
    public void setUsernameChangedAt(Instant usernameChangedAt) { this.usernameChangedAt = usernameChangedAt; }

    public Instant getNextUsernameChangeAt() { return nextUsernameChangeAt; }
    public void setNextUsernameChangeAt(Instant nextUsernameChangeAt) { this.nextUsernameChangeAt = nextUsernameChangeAt; }

    public String getInstitution() { return institution; }
    public void setInstitution(String institution) { this.institution = institution; }

    public String getStudyFocus() { return studyFocus; }
    public void setStudyFocus(String studyFocus) { this.studyFocus = studyFocus; }

    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
