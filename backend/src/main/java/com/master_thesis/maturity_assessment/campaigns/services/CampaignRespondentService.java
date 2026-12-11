package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.dto.AssessmentRequest;
import com.master_thesis.maturity_assessment.assessments.dto.AssessmentResponse;
import com.master_thesis.maturity_assessment.assessments.dto.EvidenceSubmissionItemRequest;
import com.master_thesis.maturity_assessment.assessments.services.AssessmentAuditService;
import com.master_thesis.maturity_assessment.assessments.services.AssessmentEvidenceWorkflowService;
import com.master_thesis.maturity_assessment.assessments.services.AssessmentService;
import com.master_thesis.maturity_assessment.assessments.services.EvidenceService;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignAssessmentSessionResponse;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignParticipantRepository;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class CampaignRespondentService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess access;
    private final CampaignParticipantRepository participantRepository;
    private final com.master_thesis.maturity_assessment.campaigns.repository.CampaignRepository campaigns;
    private final AssessmentService assessmentService;
    private final AssessmentEvidenceWorkflowService evidenceWorkflowService;
    private final EvidenceService evidenceService;

    @Transactional
    public CampaignAssessmentSessionResponse openAssessment(Long campaignId, com.master_thesis.maturity_assessment.auth.models.User user) {
        CampaignParticipant participant = requireActiveParticipant(campaignId, user);
        if (participant.getAssessment() == null) throw new ResourceNotFoundException("Campaign assessment not found");
        AssessmentResponse assessment = assessmentService.getAssessmentById(participant.getAssessment().getId(), user);
        assessment.setEvidence(
                evidenceService.getEvidenceByAssessment(assessment.getId(), participant)
        );

        CampaignAssessmentSessionResponse session = new CampaignAssessmentSessionResponse();
        session.setCampaignName(participant.getCampaign().getName());
        session.setParticipantEmail(participant.getEmail());
        session.setEndsAt(participant.getCampaign().getEndsAt());
        session.setAssessment(assessment);
        return session;
    }

    @Transactional(rollbackFor = Exception.class)
    public AssessmentResponse saveDraft(
            Long campaignId, com.master_thesis.maturity_assessment.auth.models.User user,
            AssessmentRequest request,
            List<EvidenceSubmissionItemRequest> metadata,
            List<MultipartFile> evidenceFiles,
            List<String> evidenceFileKeys
    ) throws IOException {
        throw com.master_thesis.maturity_assessment.assessments.services.IndividualAssessmentRetired.error();
    }

    @Transactional(rollbackFor = Exception.class)
    public AssessmentResponse submitAssessment(
            Long campaignId, com.master_thesis.maturity_assessment.auth.models.User user,
            AssessmentRequest request,
            List<EvidenceSubmissionItemRequest> metadata,
            List<MultipartFile> evidenceFiles,
            List<String> evidenceFileKeys
    ) throws IOException {
        throw com.master_thesis.maturity_assessment.assessments.services.IndividualAssessmentRetired.error();
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage logs(
            Long campaignId, com.master_thesis.maturity_assessment.auth.models.User user, int page) {
        return logs(campaignId, user, page, null);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage logs(
            Long campaignId, com.master_thesis.maturity_assessment.auth.models.User user, int page, Long questionId) {
        return assessmentService.getCampaignLogs(requireActiveParticipant(campaignId, user), page, questionId);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage logs(Long campaignId,
            com.master_thesis.maturity_assessment.auth.models.User user, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId) {
        return assessmentService.getCampaignLogs(requireActiveParticipant(campaignId, user),
                page, dimensionId, moduleCode, practiceId, questionId);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage logs(Long campaignId,
            com.master_thesis.maturity_assessment.auth.models.User user, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId, AssessmentAuditService.Category category) {
        return assessmentService.getCampaignLogs(requireActiveParticipant(campaignId, user),
                page, dimensionId, moduleCode, practiceId, questionId, category);
    }

    @Transactional(readOnly = true)
    public Resource downloadEvidence(Long campaignId, com.master_thesis.maturity_assessment.auth.models.User user, Long evidenceId) throws IOException {
        CampaignParticipant participant = requireActiveParticipant(campaignId, user);
        return evidenceService.downloadEvidence(evidenceId, participant);
    }

    private CampaignParticipant requireActiveParticipant(Long campaignId, com.master_thesis.maturity_assessment.auth.models.User user) {
        if (user == null || !user.hasOrganizationDataAccess() || user.isPasswordChangeRequired() || user.isProfileCompletionRequired()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account setup and approval are required.");
        }
        CampaignParticipant participant = participantRepository.findByCampaignIdAndUserId(campaignId,user.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,"This account has no historical campaign entry."));
        if (participant.isRecipientRejected() || participant.getInvitationStatus() == CampaignInvitationStatus.ACCOUNT_REJECTED)
            throw new ResponseStatusException(HttpStatus.GONE, "Account registration was rejected; this request is permanently closed.");
        if (participant.getRevokedAt() != null) {
            throw new ResponseStatusException(
                    HttpStatus.GONE,
                    "This campaign invitation has been revoked."
            );
        }
        if (participant.getOrganization() != null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Organization work uses the standard shared assessment flow.");
        if (participant.getInvitationStatus() == CampaignInvitationStatus.DECLINED
                || participant.getInvitationStatus() == CampaignInvitationStatus.REVOKED)
            throw new ResponseStatusException(HttpStatus.GONE, "This campaign request is no longer active.");
        if (participant.getAssessment() == null) CampaignPolicy.requireStart(participant.getCampaign());
        return participant;
    }
}
