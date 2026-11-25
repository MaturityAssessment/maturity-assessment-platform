package com.master_thesis.maturity_assessment.assessments.shared;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.utils.RoleUtils;
import com.master_thesis.maturity_assessment.organizations.OrganizationAuthorization;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service @RequiredArgsConstructor
public class AssessmentAccess {
    private final CollaborationGrantRepository grants;
    private final ModuleAssignmentRepository assignments;
    private final UserRepository users;
    private final EntityManager entities;

    public Long organizationId(Assessment assessment) {
        return assessment.getAssessedOrganization() != null ? assessment.getAssessedOrganization().getId()
            : assessment.getUser() == null || assessment.getUser().getOrganization() == null ? null : assessment.getUser().getOrganization().getId();
    }
    public boolean canRead(Assessment assessment, User user) {
        if (user == null || !user.hasOrganizationDataAccess()) return false;
        return java.util.Objects.equals(organizationId(assessment), user.getOrganization().getId())
            || grants.existsByAssessmentIdAndStatusAndAcceptedByAndOrganizationIsNull(assessment.getId(), CollaborationGrant.Status.ACCEPTED, user.getId())
            || grants.existsByAssessmentIdAndStatusAndOrganizationId(assessment.getId(), CollaborationGrant.Status.ACCEPTED, user.getOrganization().getId());
    }
    public boolean manages(Assessment assessment, User user) {
        return user != null && user.hasOrganizationDataAccess() && user.isOrganizationAdministrator()
            && java.util.Objects.equals(organizationId(assessment), user.getOrganization().getId());
    }
    public void requireRead(Assessment assessment, User user) {
        OrganizationAuthorization.requireDataAccess(user);
        if (!canRead(assessment, user) && !RoleUtils.hasRequiredRole(user.getRole(), UserRole.CURATOR))
            throw denied("Access denied.");
    }
    public void requireManager(Assessment assessment, User user) {
        if (!manages(assessment, user)) throw denied("Only administrators of the assessed organization may manage this assessment.");
    }
    public SharedContracts.Permissions permissions(Assessment assessment, User user) {
        boolean editable = assessment.getStatus() == AssessmentStatus.DRAFT || assessment.getStatus() == AssessmentStatus.CHANGES_REQUESTED;
        // Preserve the current individual-campaign write policy. State-aware late
        // corrections/extensions belong to the deferred campaign plan.
        if (assessment.getCampaign() != null && assessment.getCampaign().getEndsAt() != null
                && !assessment.getCampaign().getEndsAt().isAfter(java.time.Instant.now())) editable = false;
        boolean manager = assessment.isShared() && manages(assessment, user);
        boolean owner = user != null && user.hasOrganizationDataAccess() && assessment.getUser() != null
            && java.util.Objects.equals(assessment.getUser().getId(), user.getId());
        java.util.Set<Long> assigned = assessment.isShared() ? assignments.findByAssessmentIdOrderByIdAsc(assessment.getId()).stream()
            .filter(a -> a.getUser().getId().equals(user.getId())).map(ModuleAssignment::getModuleId)
            .collect(java.util.stream.Collectors.toSet()) : java.util.Set.of();
        return new SharedContracts.Permissions(manager, editable && (assessment.isShared() ? manager : owner),
            editable && (assessment.isShared() ? !assigned.isEmpty() && canRead(assessment, user) : owner),
            !assessment.isShared() && owner && assessment.getCampaign() == null && assessment.getStatus() == AssessmentStatus.DRAFT, assigned);
    }
    /** Serialize against membership revocation and refresh the authenticated entity. */
    public User lockActor(User actor) {
        if (actor == null || actor.getId() == null) throw denied("Authentication required.");
        User current = users.findByIdForUpdate(actor.getId()).orElseThrow(() -> denied("Account unavailable."));
        entities.refresh(current);
        OrganizationAuthorization.requireDataAccess(current);
        return current;
    }
    public static ResponseStatusException denied(String message) { return new ResponseStatusException(HttpStatus.FORBIDDEN, message); }
}
