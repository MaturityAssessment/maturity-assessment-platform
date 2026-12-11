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

    @org.springframework.beans.factory.annotation.Autowired private org.springframework.jdbc.core.JdbcTemplate jdbc;

    public void validateTargets(CampaignMode mode, List<String> emails, List<Long> organizationIds) {
        if (mode != null || emails != null)
            throw new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(HttpStatus.BAD_REQUEST,"INVALID_CAMPAIGN_TARGETS","Campaigns accept organization IDs only; omit mode and email targets.");
        int size=organizationIds==null?0:organizationIds.size();
        if(size<1 || size>1000)throw bad("Select between one and 1,000 organizations.");
        if(new HashSet<>(organizationIds).size()!=size || organizationIds.stream().anyMatch(id->id==null || id<=0))throw bad("Organization IDs must be positive and unique.");
    }

    public List<CampaignParticipant> organizationTargets(Campaign campaign, List<Long> ids) {
        if (new HashSet<>(ids).size() != ids.size() || ids.stream().anyMatch(id -> id == null || id <= 0)) throw bad("Organization targets must be positive and unique.");
        return ids.stream().sorted().map(id -> {
            Organization organization = organizations.findById(id).orElseThrow(() -> bad("Organization not found."));
            if(organization.isClosed())throw bad("Closed organizations cannot be invited.");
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
            .filter(a -> a.getCampaign().getKind()==CampaignKind.ORGANIZATION && a.getCampaign().getFinalizedAt()==null)
            .filter(a -> a.isIncluded() && a.getOrganization()!=null && actor.isOrganizationAdministrator())
            .filter(a -> a.getInvitationStatus()==CampaignInvitationStatus.PENDING).map(CampaignAssignmentService::summary).toList();
    }

    public CampaignParticipantResponse decide(Long id, User actor, boolean accept) {return decide(id,actor,accept,null);}
    public CampaignParticipantResponse decide(Long id, User actor, boolean accept, Integer invitationRound) {
        identities.invitations();
        // Same ordering as target/deadline changes: campaign, assignment, current actor.
        Long campaignId = assignments.findById(id).orElseThrow(() -> new ResourceNotFoundException("Assignment not found")).getCampaign().getId();
        access.lockCampaignOrganizations(campaignId,actor);
        campaigns.lockById(campaignId).orElseThrow();
        CampaignParticipant assignment = assignments.lockById(id).orElseThrow();
        entities.refresh(assignment); entities.refresh(assignment.getCampaign());
        if(assignment.getAssessment()!=null) {
            entities.createNativeQuery("SELECT id FROM assessments WHERE id=:id FOR UPDATE").setParameter("id",assignment.getAssessment().getId()).getSingleResult();
            entities.refresh(assignment.getAssessment());
        }
        actor = access.lockActor(actor);
        requireRecipient(assignment, actor);
        CampaignPolicy.requireMutable(assignment.getCampaign());
        if(invitationRound==null || invitationRound!=assignment.getInvitationRound())throw CampaignMutationGuard.error("CAMPAIGN_INVITATION_STALE","Review the current invitation.");
        if(!assignment.isIncluded())throw new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(HttpStatus.FORBIDDEN,"CAMPAIGN_PARTICIPATION_INACTIVE","Participation is removed.");
        CampaignInvitationStatus requested = accept ? CampaignInvitationStatus.ACCEPTED : CampaignInvitationStatus.DECLINED;
        if (assignment.getInvitationStatus() == requested) return summary(assignment);
        if (assignment.getRevokedAt() != null || assignment.getInvitationStatus() != CampaignInvitationStatus.PENDING)
            throw conflict("This campaign request is no longer pending.");
        if(assignment.getAssessment()==null && accept)CampaignPolicy.requireStart(assignment.getCampaign());
        assignment.setInvitationStatus(requested); assignment.setResolvedAt(Instant.now());
        if (accept) {
            assignment.setUser(actor); assignment.setAcceptedRound(assignment.getInvitationRound()); assignments.saveAndFlush(assignment);
            if(assignment.getAssessment()==null)shared.launchCampaign(assignment, actor);
        }
        assignments.saveAndFlush(assignment);
        record(assignment,accept?"ACCEPTED":"DECLINED",actor);
        return summary(assignment);
    }

    public void record(CampaignParticipant assignment,String decision,User actor) {
        jdbc.update("INSERT INTO campaign_participation_history(assignment_id_snapshot,campaign_id_snapshot,invitation_round,event,actor_user_id_snapshot,actor_name_snapshot) VALUES(?,?,?,?,?,?)",
            assignment.getId(),assignment.getCampaign().getId(),assignment.getInvitationRound(),decision,actor.getId(),actor.getName());
    }

    public AssessmentResponse open(Long id, User actor) {
        CampaignParticipant assignment = assignments.findById(id).orElseThrow(() -> new ResourceNotFoundException("Assignment not found"));
        OrganizationAuthorization.requireDataAccess(actor);
        if (assignment.isRecipientRejected()) throw conflict("Account registration was rejected; this request is permanently closed.");
        if (assignment.getAssessment() != null) return assessments.getAssessmentById(assignment.getAssessment().getId(), actor);
        requireRecipient(assignment, actor);
        throw new ResourceNotFoundException("An administrator must accept the current organization request before opening its assessment.");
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
        r.setId(a.getId()); r.setIncluded(a.isIncluded());r.setInvitationRound(a.getInvitationRound());r.setAcceptedRound(a.getAcceptedRound());
        r.setRetainedWork(a.getAssessment()!=null);r.setRemovedAt(a.getRemovedAt());r.setCleanedAt(a.getCleanedAt());
        r.setHistoricalTargetUnresolved(a.isHistoricalTargetUnresolved());
        r.setOrganizationClosed(a.getOrganization()!=null && a.getOrganization().isClosed()); r.setCampaignId(a.getCampaign().getId()); r.setCampaignName(a.getCampaign().getName());
        r.setMode(a.getCampaign().getMode()); r.setEndsAt(a.getCampaign().getEndsAt());
        r.setRecipientRejected(a.isRecipientRejected());
        r.setEmail(a.isRecipientRejected() ? null : a.getEmail());
        r.setDisplayName(a.isRecipientRejected() ? "Rejected account" : a.getOrganization() != null ? a.getOrganization().getName() : a.getEmail());
        if (a.getOrganization() != null) { r.setOrganizationId(a.getOrganization().getId()); r.setOrganizationName(a.getOrganization().getName()); }
        if(a.getCampaign().getKind()==CampaignKind.LEGACY_ARCHIVE) {
            r.setOrganizationId(a.getHistoricalOrganizationId());r.setOrganizationName(a.getHistoricalOrganizationName());
            r.setDisplayName(a.getHistoricalOrganizationName()==null?"Unresolved historical organization":a.getHistoricalOrganizationName());r.setEmail(null);
        }
        String state = !a.isIncluded() || a.getRevokedAt() != null ? "REVOKED" : a.getInvitationStatus() == CampaignInvitationStatus.PENDING && CampaignPolicy.expired(a.getCampaign()) ? "EXPIRED" : a.getInvitationStatus().name();
        r.setInvitationStatus(state); r.setResolvedAt(a.getResolvedAt()); r.setCreatedAt(a.getCreatedAt()); r.setRevokedAt(a.getRevokedAt());
        if (a.getAssessment() != null) {
            r.setAssessmentId(a.getAssessment().getId()); r.setAssessmentStatus(a.getAssessment().getStatus().name());
            r.setCompleted(a.getAssessment().getStatus() == com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus.COMPLETED);
        }
        return r;
    }
    private static ResponseStatusException bad(String m) { return new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(HttpStatus.BAD_REQUEST,"INVALID_CAMPAIGN_TARGETS", m); }
    private static ResponseStatusException conflict(String m) { return new ResponseStatusException(HttpStatus.CONFLICT, m); }
}
