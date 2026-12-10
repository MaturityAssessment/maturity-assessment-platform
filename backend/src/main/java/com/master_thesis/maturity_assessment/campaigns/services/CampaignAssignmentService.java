package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.dto.AssessmentResponse;
import com.master_thesis.maturity_assessment.assessments.services.*;
import com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.campaigns.dto.*;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.organizations.*;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;

@Service @RequiredArgsConstructor @Transactional
public class CampaignAssignmentService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;
    private final CampaignParticipantRepository assignments;
    private final CampaignRepository campaigns;
    private final OrganizationRepository organizations;
    private final UserRepository users;
    private final AssessmentAccess access;
    private final SharedAssessmentService shared;
    private final CampaignRespondentService respondent;
    private final AssessmentService assessments;
    private final jakarta.persistence.EntityManager entities;

    public void validateTargets(CampaignMode mode, List<String> emails, List<Long> organizationIds) {
        if (mode == null) throw bad("Choose a campaign mode.");
        boolean individual = mode == CampaignMode.INDIVIDUAL;
        if (individual ? organizationIds != null && !organizationIds.isEmpty() : emails != null && !emails.isEmpty())
            throw bad("Targets must match the campaign mode; mixed targets are not permitted.");
        int size = individual ? emails == null ? 0 : emails.size() : organizationIds == null ? 0 : organizationIds.size();
        if (size < 1 || size > 1000) throw bad("Select between one and 1,000 assignment targets.");
    }

    public List<CampaignParticipant> organizationTargets(Campaign campaign, List<Long> ids) {
        if (new HashSet<>(ids).size() != ids.size() || ids.stream().anyMatch(id -> id == null || id <= 0)) throw bad("Organization targets must be positive and unique.");
        return ids.stream().sorted().map(id -> {
            Organization organization = organizations.findById(id).orElseThrow(() -> bad("Organization not found."));
            CampaignParticipant target = new CampaignParticipant(); target.setCampaign(campaign); target.setOrganization(organization);
            users.findByOrganizationIdOrderByNameAscIdAsc(id).stream().filter(u -> u.hasOrganizationDataAccess() && u.isOrganizationAdministrator())
                .map(User::getEmail).map(e -> e.trim().toLowerCase(Locale.ROOT)).forEach(target.getInvitedEmails()::add);
            return target;
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<CampaignParticipantResponse> incoming(User actor) {
        OrganizationAuthorization.requireDataAccess(actor);
        return assignments.incoming(actor.getId(), actor.getEmail(), actor.getOrganization().getId()).stream()
            .filter(a -> a.getOrganization() == null || actor.isOrganizationAdministrator())
            .filter(a -> a.getAssessment() == null).map(CampaignAssignmentService::summary).toList();
    }

    public CampaignParticipantResponse decide(Long id, User actor, boolean accept) {
        identities.invitations();
        // Same ordering as target/deadline changes: campaign, assignment, current actor.
        Long campaignId = assignments.findById(id).orElseThrow(() -> new ResourceNotFoundException("Assignment not found")).getCampaign().getId();
        access.lockCampaignOrganizations(campaignId,actor);
        campaigns.lockById(campaignId).orElseThrow();
        CampaignParticipant assignment = assignments.lockById(id).orElseThrow();
        entities.refresh(assignment); entities.refresh(assignment.getCampaign());
        actor = access.lockActor(actor);
        requireRecipient(assignment, actor);
        CampaignInvitationStatus requested = accept ? CampaignInvitationStatus.ACCEPTED : CampaignInvitationStatus.DECLINED;
        if (assignment.getInvitationStatus() == requested) return summary(assignment);
        if (assignment.getRevokedAt() != null || assignment.getInvitationStatus() != CampaignInvitationStatus.PENDING)
            throw conflict("This campaign request is no longer pending.");
        CampaignPolicy.requireStart(assignment.getCampaign());
        if(assignment.getOrganization()==null && assignment.getUser()==null) assignment.setUser(actor);
        assignment.setInvitationStatus(requested); assignment.setResolvedAt(Instant.now());
        if (accept) {
            assignment.setUser(actor); assignments.saveAndFlush(assignment);
            if (assignment.getOrganization() != null) shared.launchCampaign(assignment, actor);
            else respondent.openAssessment(campaignId, actor);
        }
        return summary(assignment);
    }

    public AssessmentResponse open(Long id, User actor) {
        CampaignParticipant assignment = assignments.findById(id).orElseThrow(() -> new ResourceNotFoundException("Assignment not found"));
        OrganizationAuthorization.requireDataAccess(actor);
        if (assignment.isRecipientRejected()) throw conflict("Account registration was rejected; this request is permanently closed.");
        if (assignment.getAssessment() != null) return assessments.getAssessmentById(assignment.getAssessment().getId(), actor);
        requireRecipient(assignment, actor);
        if (assignment.getOrganization() != null) throw conflict("An organization administrator must accept participation from Dashboard first.");
        return respondent.openAssessment(assignment.getCampaign().getId(), actor).getAssessment();
    }

    private void requireRecipient(CampaignParticipant assignment, User actor) {
        OrganizationAuthorization.requireDataAccess(actor);
        if (assignment.isRecipientRejected()) throw conflict("Account registration was rejected; this request is permanently closed.");
        if (actor.isPasswordChangeRequired() || actor.isProfileCompletionRequired()) throw AssessmentAccess.denied("Complete account setup first.");
        if (assignment.getOrganization() != null) access.requireManagerForOrganization(assignment.getOrganization().getId(), actor);
        else if (assignment.getUser() != null ? !assignment.getUser().getId().equals(actor.getId()) : !assignment.getEmail().equalsIgnoreCase(actor.getEmail()))
            throw AssessmentAccess.denied("This request is addressed to another account.");
    }

    public static CampaignParticipantResponse summary(CampaignParticipant a) {
        CampaignParticipantResponse r = new CampaignParticipantResponse();
        r.setId(a.getId()); r.setCampaignId(a.getCampaign().getId()); r.setCampaignName(a.getCampaign().getName());
        r.setMode(a.getCampaign().getMode()); r.setEndsAt(a.getCampaign().getEndsAt());
        r.setRecipientRejected(a.isRecipientRejected());
        r.setEmail(a.isRecipientRejected() ? null : a.getEmail());
        r.setDisplayName(a.isRecipientRejected() ? "Rejected account" : a.getOrganization() != null ? a.getOrganization().getName() : a.getEmail());
        if (a.getOrganization() != null) { r.setOrganizationId(a.getOrganization().getId()); r.setOrganizationName(a.getOrganization().getName()); }
        String state = a.getRevokedAt() != null ? "REVOKED" : a.getInvitationStatus() == CampaignInvitationStatus.PENDING && CampaignPolicy.expired(a.getCampaign()) ? "EXPIRED" : a.getInvitationStatus().name();
        r.setInvitationStatus(state); r.setResolvedAt(a.getResolvedAt()); r.setCreatedAt(a.getCreatedAt()); r.setRevokedAt(a.getRevokedAt());
        if (a.getAssessment() != null) {
            r.setAssessmentId(a.getAssessment().getId()); r.setAssessmentStatus(a.getAssessment().getStatus().name());
            r.setCompleted(a.getAssessment().getStatus() == com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus.COMPLETED);
        }
        return r;
    }
    private static ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
    private static ResponseStatusException conflict(String m) { return new ResponseStatusException(HttpStatus.CONFLICT, m); }
}
