package com.secondbrain.dto;

public class UserStatusUpdateDto {
    private boolean enabled;

    public UserStatusUpdateDto() {}
    public UserStatusUpdateDto(boolean enabled) { this.enabled = enabled; }

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
}
