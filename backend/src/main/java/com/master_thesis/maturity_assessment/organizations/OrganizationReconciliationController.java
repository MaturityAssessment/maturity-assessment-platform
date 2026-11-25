package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/v1/admin/organizations") @RequiredArgsConstructor
public class OrganizationReconciliationController {
    private final OrganizationService service;
    @PostMapping("/{organizationId}/members/{memberId}/activate-administrator")
    @PreAuthorize("hasRole('ADMIN')")
    public OrganizationContracts.Member reconcile(@PathVariable Long organizationId, @PathVariable Long memberId) {
        return service.reconcileAdministrator(organizationId, memberId);
    }
}
