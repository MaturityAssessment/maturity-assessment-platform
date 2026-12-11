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

    @org.springframework.beans.factory.annotation.Autowired
    private AssessmentAvailabilityPolicy availability;
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;

    public Long organizationId(Assessment assessment) {
        return assessment.getAssessedOrganization() == null ? null : assessment.getAssessedOrganization().getId();
    }
    public boolean canRead(Assessment assessment, User user) {
        if (user == null || !user.hasOrganizationDataAccess() || !availability.contentAvailable(assessment)) return false;
        return java.util.Objects.equals(organizationId(assessment), user.getOrganization().getId())
            || grants.existsByAssessmentIdAndStatusAndAcceptedByAndOrganizationIsNull(assessment.getId(), CollaborationGrant.Status.ACCEPTED, user.getId())
            || grants.existsByAssessmentIdAndStatusAndOrganizationId(assessment.getId(), CollaborationGrant.Status.ACCEPTED, user.getOrganization().getId());
    }
    public void requireWritable(Assessment assessment) { availability.requireWritable(assessment); }
    public boolean canEditModule(Assessment assessment, User user, Long moduleId) {
        return canRead(assessment, user) && availability.writable(assessment)
            && com.master_thesis.maturity_assessment.campaigns.services.CampaignPolicy.editable(assessment)
            && (!assessment.isModuleAssignmentsEnabled() || assignments.existsByAssessmentIdAndModuleIdAndUserId(assessment.getId(), moduleId, user.getId()));
    }

    public boolean manages(Assessment assessment, User user) {
        return canRead(assessment, user) && user.isOrganizationAdministrator()
            && java.util.Objects.equals(organizationId(assessment), user.getOrganization().getId());
    }
    public boolean canReview(Assessment assessment, User user) {
        return user != null && user.hasOrganizationDataAccess() && availability.contentAvailable(assessment)
            && RoleUtils.hasRequiredRole(user.getRole(), UserRole.CURATOR);
    }
    public void requireRead(Assessment assessment, User user) {
        OrganizationAuthorization.requireDataAccess(user);
        availability.requireContent(assessment);
        if (!canRead(assessment, user) && !canReview(assessment, user)) throw denied("Access denied.");
    }
    public void requireManagerForOrganization(Long organizationId, User user) {
        OrganizationAuthorization.requireDataAccess(user);
        if (!user.isOrganizationAdministrator() || !organizationId.equals(user.getOrganization().getId()))
            throw denied("Only administrators of the receiving organization may accept participation.");
    }
    public void requireManager(Assessment assessment, User user) {
        availability.requireContent(assessment);
        if (!manages(assessment, user)) throw denied("Only administrators of the assessed organization may manage this assessment.");
    }
    public SharedContracts.Permissions permissions(Assessment assessment, User user) {
        boolean respondent = canRead(assessment, user);
        boolean editable = respondent && availability.writable(assessment) && com.master_thesis.maturity_assessment.campaigns.services.CampaignPolicy.editable(assessment);
        boolean manager = availability.writable(assessment) && manages(assessment, user);
        java.util.Set<Long> assigned = respondent && assessment.isModuleAssignmentsEnabled()
            ? assignments.findByAssessmentIdOrderByIdAsc(assessment.getId()).stream()
                .filter(a -> a.getUser().getId().equals(user.getId())).map(ModuleAssignment::getModuleId)
                .collect(java.util.stream.Collectors.toSet()) : java.util.Set.of();
        return new SharedContracts.Permissions(respondent || canReview(assessment, user), manager,
            editable && manager, editable && (assessment.isModuleAssignmentsEnabled() ? !assigned.isEmpty() : respondent),
            editable && !assessment.isModuleAssignmentsEnabled(), false, assigned);
    }

    /** Identity -> sorted host/actor organizations (shared) -> campaign/assignment
     * (shared) -> assessment (exclusive) -> actor -> practice session.
     * Native FOR SHARE is deliberate: Hibernate lock names are not lock evidence.
     */
    public Assessment lockForMutation(Long id, User actor) {
        return lockForMutation(id, actor, java.util.List.of());
    }
    public Assessment lockForMutation(Long id, User actor, java.util.Collection<Long> additionalOrganizations) {
        identities.invitations();
        Assessment observed = entities.find(Assessment.class, id);
        if (observed == null) throw new com.master_thesis.maturity_assessment.config.ResourceNotFoundException("Assessment not found");
        java.util.SortedSet<Long> organizationIds = new java.util.TreeSet<>();
        organizationIds.addAll(additionalOrganizations);
        organizationIds.add(organizationId(observed));
        if (actor != null && actor.getOrganization() != null) organizationIds.add(actor.getOrganization().getId());
        for (Long organizationId : organizationIds)
            entities.createNativeQuery("SELECT id FROM organizations WHERE id=:id FOR SHARE").setParameter("id",organizationId).getSingleResult();
        if (observed.getCampaign() != null)
            entities.createNativeQuery("SELECT id FROM campaigns WHERE id=:id FOR SHARE").setParameter("id",observed.getCampaign().getId()).getSingleResult();
        if (observed.getCampaignParticipant() != null)
            entities.createNativeQuery("SELECT id FROM campaign_participants WHERE id=:id FOR SHARE").setParameter("id",observed.getCampaignParticipant().getId()).getSingleResult();
        entities.createNativeQuery("SELECT id FROM assessments WHERE id=:id FOR UPDATE").setParameter("id",id).getSingleResult();
        entities.refresh(observed);
        if (observed.getCampaign() != null) entities.refresh(observed.getCampaign());
        if (observed.getCampaignParticipant() != null) entities.refresh(observed.getCampaignParticipant());
        entities.refresh(observed.getAssessedOrganization());
        availability.requireWritable(observed);
        return observed;
    }
    public void lockCampaignOrganizations(Long campaignId, User actor) { lockCampaignOrganizations(campaignId,actor,java.util.List.of()); }
    public void lockCampaignOrganizations(Long campaignId, User actor, java.util.Collection<Long> additional) {
        identities.invitations();
        java.util.SortedSet<Long> ids = new java.util.TreeSet<>(additional);
        if (actor != null && actor.getOrganization() != null) ids.add(actor.getOrganization().getId());
        for (Object value : entities.createNativeQuery("SELECT assessed_organization_id FROM assessments WHERE campaign_id=:id UNION SELECT organization_id FROM campaign_participants WHERE campaign_id=:id AND organization_id IS NOT NULL")
                .setParameter("id",campaignId).getResultList()) ids.add(((Number)value).longValue());
        for (Long id : ids) entities.createNativeQuery("SELECT id FROM organizations WHERE id=:id FOR SHARE").setParameter("id",id).getSingleResult();
    }
    public void lockAccountOrganization(User actor) {
        identities.invitations();
        if (actor == null || actor.getOrganization() == null) throw denied("Account unavailable.");
        entities.createNativeQuery("SELECT id FROM organizations WHERE id=:id FOR SHARE")
            .setParameter("id",actor.getOrganization().getId()).getSingleResult();
    }
    /** Serialize against membership revocation and refresh the authenticated entity. */
    public User lockActor(User actor) {
        if (actor == null || actor.getId() == null) throw denied("Authentication required.");
        User current = users.findByIdForUpdate(actor.getId()).orElseThrow(() -> denied("Account unavailable."));
        entities.refresh(current);
        entities.refresh(current.getOrganization());
        OrganizationAuthorization.requireDataAccess(current);
        return current;
    }
    public static ResponseStatusException denied(String message) { return new ResponseStatusException(HttpStatus.FORBIDDEN, message); }
}
