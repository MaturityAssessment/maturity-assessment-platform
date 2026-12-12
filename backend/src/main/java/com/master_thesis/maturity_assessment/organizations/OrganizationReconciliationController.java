package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/v1/admin/organizations") @RequiredArgsConstructor
public class OrganizationReconciliationController {
    private final OrganizationService service;
    @GetMapping("/count")
    @PreAuthorize("hasRole('ADMIN')")
    public java.util.Map<String, Long> count(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return java.util.Map.of("total", service.adminDirectoryCount());
    }
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public java.util.List<OrganizationContracts.DirectoryEntry> directory(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        return service.adminDirectory();
    }
    @PostMapping("/{organizationId}/members/{memberId}/activate-administrator")
    @PreAuthorize("hasRole('ADMIN')")
    public OrganizationContracts.Member reconcile(@PathVariable Long organizationId, @PathVariable Long memberId) {
        return service.reconcileAdministrator(organizationId, memberId);
    }
}
