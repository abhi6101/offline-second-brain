package com.secondbrain.dto;

import com.secondbrain.model.Role;

public class UserRoleUpdateDto {
    private Role role;

    public UserRoleUpdateDto() {}
    public UserRoleUpdateDto(Role role) { this.role = role; }

    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }
}
