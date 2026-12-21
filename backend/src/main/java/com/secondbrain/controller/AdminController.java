package com.secondbrain.controller;

import com.secondbrain.admin.AdminService;
import com.secondbrain.dto.AdminStatsDto;
import com.secondbrain.dto.AdminUserDto;
import com.secondbrain.dto.UserRoleUpdateDto;
import com.secondbrain.dto.UserStatusUpdateDto;
import com.secondbrain.security.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/stats")
    public ResponseEntity<?> getSystemStats() {
        AdminStatsDto stats = adminService.getSystemStats();
        return ResponseEntity.ok(Map.of("stats", stats));
    }

    @GetMapping("/users")
    public ResponseEntity<?> getAllUsers() {
        List<AdminUserDto> users = adminService.getAllUsers();
        return ResponseEntity.ok(Map.of("users", users));
    }

    @PutMapping("/users/{id}/status")
    public ResponseEntity<?> updateUserStatus(@PathVariable Long id,
                                              @RequestBody UserStatusUpdateDto dto,
                                              @AuthenticationPrincipal UserPrincipal adminPrincipal) {
        try {
            adminService.updateUserStatus(id, dto.isEnabled(), adminPrincipal.getId());
            return ResponseEntity.ok(Map.of("status", "ok", "message", "User status updated successfully."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @RequestMapping(value = "/users/{id}/role", method = {RequestMethod.PUT, RequestMethod.PATCH})
    public ResponseEntity<?> updateUserRole(@PathVariable Long id,
                                            @RequestBody UserRoleUpdateDto dto,
                                            @AuthenticationPrincipal UserPrincipal adminPrincipal) {
        try {
            adminService.updateUserRole(id, dto.getRole(), adminPrincipal.getId());
            return ResponseEntity.ok(Map.of("status", "ok", "message", "User role updated successfully."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable Long id,
                                        @AuthenticationPrincipal UserPrincipal adminPrincipal) {
        try {
            adminService.deleteUser(id, adminPrincipal.getId());
            return ResponseEntity.ok(Map.of("status", "ok", "message", "User and all associated data deleted successfully."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
