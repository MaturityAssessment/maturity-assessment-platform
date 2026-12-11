package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.models.DimensionResult;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.repository.DimensionResultRepository;
import com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess;
import com.master_thesis.maturity_assessment.assessments.shared.CollaborationGrantRepository;
import com.master_thesis.maturity_assessment.assessments.shared.ModuleAssignmentRepository;
import com.master_thesis.maturity_assessment.assessments.shared.PracticeSession;
import com.master_thesis.maturity_assessment.assessments.shared.PracticeSessionRepository;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignDetailResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignInvitationResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignParticipantResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignResultsResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignSummaryResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest;
import com.master_thesis.maturity_assessment.campaigns.email.CampaignInvitationsCreatedEvent;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignMode;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignParticipantRepository;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignRepository;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.organizations.OrganizationAuthorization;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CampaignService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;
    @org.springframework.beans.factory.annotation.Autowired
    private CampaignProgressReader progress;

    private static final Pattern SIMPLE_EMAIL_PATTERN =
            Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final CampaignRepository campaignRepository;
    private final CampaignParticipantRepository participantRepository;
    private final AssessmentRepository assessmentRepository;
    private final DimensionResultRepository dimensionResultRepository;
    private final MaturityModelRepository maturityModelRepository;
    private final com.master_thesis.maturity_assessment.auth.services.AccountProvisioningService provisioning;
    private final ApplicationEventPublisher eventPublisher;
    private final CampaignAssignmentService assignmentService;
    private final CampaignProfileService profiles;
    private final AssessmentAccess access;
    private final PracticeSessionRepository sessions;
    private final ModuleAssignmentRepository moduleAssignments;
    private final CollaborationGrantRepository collaborationGrants;

    @Transactional(readOnly = true)
    public List<CampaignSummaryResponse> getCampaignsCreatedBy(User creator) {
        requirePersistedUser(creator);
        return campaignRepository.findByCreatedByIdOrderByCreatedAtDesc(creator.getId())
                .stream()
                .map(this::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public CampaignDetailResponse getCampaign(Long campaignId, User creator) {
        requirePersistedUser(creator);
        Campaign campaign = campaignRepository.findByIdAndCreatedById(campaignId, creator.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        List<CampaignParticipant> participants =
                participantRepository.findWithAssessmentByCampaignId(campaignId);
        return toDetail(campaign, participants);
    }

    @Transactional(readOnly = true)
    public CampaignResultsResponse getCampaignResults(Long campaignId, User creator) {
        requirePersistedUser(creator);
        Campaign campaign = campaignRepository.findByIdAndCreatedById(campaignId, creator.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        List<Assessment> campaignAssessments =
                assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(campaignId);
        List<Assessment> evaluatedAssessments = campaignAssessments.stream()
                .filter(assessment -> assessment.getStatus() == AssessmentStatus.COMPLETED)
                .toList();

        CampaignResultsResponse response = new CampaignResultsResponse();
        response.setCampaignId(campaign.getId());
        response.setParticipantCount(participantRepository.countByCampaignId(campaignId));
        response.setSubmittedParticipantCount(campaignAssessments.stream()
                .filter(assessment -> assessment.getStatus() == AssessmentStatus.PENDING_REVIEW
                        || assessment.getStatus() == AssessmentStatus.COMPLETED)
                .count());
        response.setEvaluatedParticipantCount(evaluatedAssessments.size());
        List<Assessment> included = evaluatedAssessments.stream().filter(a -> usable(a.getScoreState(), a.getOverallAverage())).toList();
        response.setRequestedAssignmentCount(response.getParticipantCount());
        response.setSubmittedAssessmentCount(response.getSubmittedParticipantCount());
        response.setCompletedAssessmentCount(evaluatedAssessments.size());
        response.setReturnedAssessmentCount(campaignAssessments.stream().filter(a -> a.getStatus() == AssessmentStatus.CHANGES_REQUESTED).count());
        response.setIncludedResultCount(included.size());
        response.setWithheldResultCount(evaluatedAssessments.stream().filter(a -> "withheld".equals(a.getScoreState())).count());
        response.setUnavailableResultCount(evaluatedAssessments.size() - included.size() - response.getWithheldResultCount());
        response.setCompletionRate(response.getParticipantCount() == 0 ? 0 : (double)evaluatedAssessments.size() / response.getParticipantCount());
        List<CampaignParticipant> targets = participantRepository.findWithAssessmentByCampaignId(campaignId);
        response.setParticipatingOrganizationCount(targets.stream().filter(t -> t.getOrganization() != null && t.getInvitationStatus() == CampaignInvitationStatus.ACCEPTED).count());
        Set<String> invited = new HashSet<>();
        Set<Long> active = new HashSet<>();
        targets.forEach(t -> invited.addAll(t.getInvitedEmails()));
        for (Assessment a : campaignAssessments) {
            if (a.isShared()) {
                moduleAssignments.findByAssessmentIdOrderByIdAsc(a.getId()).stream().filter(m -> access.canRead(a, m.getUser())).forEach(m -> active.add(m.getUser().getId()));
                collaborationGrants.findByAssessmentIdOrderByIdAsc(a.getId()).stream().filter(g -> g.getEmail() != null).forEach(g -> invited.add(g.getEmail().toLowerCase(Locale.ROOT)));
            } else if (a.getUser() != null && a.getUser().hasOrganizationDataAccess()) active.add(a.getUser().getId());
        }
        response.setInvitedPeopleCount(invited.size()); response.setActiveCollaboratorCount(active.size());
        java.util.OptionalDouble overallAverage = included.stream()
                .map(Assessment::getOverallAverage)
                .filter(java.util.Objects::nonNull)
                .mapToDouble(Double::doubleValue)
                .average();
        response.setOverallAverage(
                overallAverage.isPresent() ? overallAverage.getAsDouble() : null
        );
        response.setMaturityLevels(buildMaturityLevelResults(evaluatedAssessments));
        List<DimensionResult> completedDimensions = dimensionResultRepository.findByCampaignIdAndAssessmentStatus(
                campaignId,
                AssessmentStatus.COMPLETED
        );
        Map<String, Double> dimensionTargets = dimensionTargets(campaign);
        response.setDimensions(buildDimensionResults(completedDimensions, dimensionTargets));
        Map<Long, List<DimensionResult>> dimensionsByAssessment = new java.util.HashMap<>();
        completedDimensions.stream().filter(result -> result.getAssessment() != null).forEach(result ->
                dimensionsByAssessment.computeIfAbsent(result.getAssessment().getId(), ignored -> new ArrayList<>()).add(result));
        response.setParticipants(evaluatedAssessments.stream()
                .map(assessment -> toParticipantResult(assessment, dimensionsByAssessment.getOrDefault(assessment.getId(), List.of()), dimensionTargets))
                .toList());
        return response;
    }

    @Transactional
    public CampaignDetailResponse createCampaign(CreateCampaignRequest request, User creator) {
        access.lockAccountOrganization(creator);
        identities.invitations();
        requirePersistedUser(creator);
        validateRequest(request);
        creator = access.lockActor(creator);
        assignmentService.validateTargets(request.getMode(), request.getParticipantEmails(), request.getOrganizationIds());

        MaturityModel model = maturityModelRepository.findById(request.getMaturityModelId())
                .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        if (!Boolean.TRUE.equals(model.getIsActive())) {
            throw new IllegalOperationException(
                    "CAMPAIGN_MODEL_INACTIVE",
                    "Campaigns can only be created for an active maturity model."
            );
        }

        List<String> normalizedEmails = request.getMode() == CampaignMode.INDIVIDUAL
                ? normalizeParticipantEmails(request.getParticipantEmails()) : List.of();

        Campaign campaign = new Campaign();
        campaign.setTargetProfile(profiles.resolve(model, request.getProfile()));
        campaign.setMode(request.getMode());
        campaign.setName(request.getName().trim());
        campaign.setEndsAt(request.getEndsAt());
        campaign.setMaturityModel(model);
        campaign.setCreatedBy(creator);
        Campaign savedCampaign = campaignRepository.save(campaign);

        List<CampaignInvitationsCreatedEvent.Invitation> invitations = new ArrayList<>();
        List<CampaignParticipant> participants = savedCampaign.getMode() == CampaignMode.SHARED_ORGANIZATION
                ? assignmentService.organizationTargets(savedCampaign, request.getOrganizationIds()) : normalizedEmails.stream().sorted()
                .map(email -> newParticipant(savedCampaign, email, invitations))
                .toList();
        List<CampaignParticipant> savedParticipants = participantRepository.saveAll(participants);
        savedCampaign.setParticipants(new ArrayList<>(savedParticipants));
        invitations.clear();
        for (CampaignParticipant target : savedParticipants) if (!target.isRecipientRejected()) for (String email : target.getInvitedEmails())
            invitations.add(invitationFor(target, email));

        eventPublisher.publishEvent(new CampaignInvitationsCreatedEvent(
                savedCampaign.getName(),
                model.getName(),
                model.getVersion(),
                savedCampaign.getEndsAt(),
                invitations
        ));

        return toDetail(savedCampaign, savedParticipants);
    }

    @Transactional
    public void deleteCampaign(Long campaignId, User creator) {
        access.lockCampaignOrganizations(campaignId,creator);
        requirePersistedUser(creator);
        Campaign campaign = campaignRepository.findByIdAndCreatedById(campaignId, creator.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        campaignRepository.lockById(campaignId).orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        if (assessmentRepository.existsByCampaignId(campaignId)) {
            throw new IllegalOperationException(
                    "CAMPAIGN_HAS_ASSESSMENTS",
                    "Campaigns with participant assessments cannot be deleted."
            );
        }
        participantRepository.deleteAll(participantRepository.findWithAssessmentByCampaignId(campaignId));
        participantRepository.flush();
        campaignRepository.delete(campaign);
    }

    @Transactional
    public CampaignInvitationResponse reissueInvitation(
            Long campaignId,
            Long participantId,
            User creator
    ) {
        identities.invitations();
        requirePersistedUser(creator);
        CampaignParticipant participant = participantRepository
                .findByIdAndCampaignIdAndCampaignCreatedById(
                        participantId,
                        campaignId,
                        creator.getId()
                )
                .orElseThrow(() -> new ResourceNotFoundException("Campaign participant not found"));
        if (participant.getCampaign().getEndsAt() == null
                || !participant.getCampaign().getEndsAt().isAfter(Instant.now())) {
            throw new IllegalOperationException(
                    "CAMPAIGN_ENDED",
                    "Invitations cannot be issued after the campaign has ended."
            );
        }
        if (participant.isRecipientRejected() || participant.getRevokedAt() != null || participant.getInvitationStatus() == CampaignInvitationStatus.DECLINED
                || participant.getInvitationStatus() == CampaignInvitationStatus.REVOKED)
            throw new IllegalOperationException("CAMPAIGN_REQUEST_CLOSED", "Closed requests cannot be reissued in the initial campaign flow.");
        participantRepository.save(participant);
        return new CampaignInvitationResponse(participant.getId(), campaignId);
    }

    public record Deadline(java.time.Instant endsAt) {}
    public record Targets(List<String> participantEmails, List<Long> organizationIds) {}

    @Transactional
    public CampaignDetailResponse extend(Long id, Deadline request, User actor) {
        access.lockCampaignOrganizations(id,actor);
        requirePersistedUser(actor);
        Campaign c = campaignRepository.lockById(id).orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        requireCreator(c, actor);
        if (request == null || request.endsAt() == null || !request.endsAt().isAfter(c.getEndsAt()) || !request.endsAt().isAfter(Instant.now()))
            throw new IllegalOperationException("INVALID_CAMPAIGN_END", "Choose a future deadline later than the current deadline.");
        if (CampaignPolicy.expired(c)) for (Assessment a : assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(id)) {
            assessmentRepository.lockIdentity(a.getId());
            if (a.getStatus() == AssessmentStatus.DRAFT) sessions.findByAssessmentId(a.getId()).forEach(PracticeSession::close);
        }
        access.lockActor(actor); c.setEndsAt(request.endsAt());
        return toDetail(c, participantRepository.findWithAssessmentByCampaignId(id));
    }

    @Transactional(readOnly = true)
    public List<CampaignParticipantResponse> preview(Long id, Targets request, User actor) {
        requirePersistedUser(actor);
        Campaign c = campaignRepository.findByIdAndCreatedById(id, actor.getId()).orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        CampaignPolicy.requireStart(c);
        return prepareTargets(c, request).stream().map(CampaignAssignmentService::summary).toList();
    }

    @Transactional
    public CampaignDetailResponse addTargets(Long id, Targets request, User actor) {
        access.lockCampaignOrganizations(id,actor);
        identities.invitations();
        requirePersistedUser(actor);
        Campaign c = campaignRepository.lockById(id).orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        requireCreator(c, actor); access.lockActor(actor); CampaignPolicy.requireStart(c);
        List<CampaignParticipant> targets = prepareTargets(c, request);
        participantRepository.saveAllAndFlush(targets);
        List<CampaignInvitationsCreatedEvent.Invitation> emails = new ArrayList<>();
        for (CampaignParticipant target : targets) if (!target.isRecipientRejected()) for (String email : target.getInvitedEmails())
            emails.add(invitationFor(target, email));
        eventPublisher.publishEvent(new CampaignInvitationsCreatedEvent(c.getName(), c.getMaturityModel().getName(), c.getMaturityModel().getVersion(), c.getEndsAt(), emails));
        return toDetail(c, participantRepository.findWithAssessmentByCampaignId(id));
    }

    private List<CampaignParticipant> prepareTargets(Campaign c, Targets request) {
        if (request == null) throw new IllegalOperationException("INVALID_TARGETS", "Targets are required.");
        assignmentService.validateTargets(c.getMode(), request.participantEmails(), request.organizationIds());
        List<CampaignParticipant> targets = c.getMode() == CampaignMode.SHARED_ORGANIZATION
            ? assignmentService.organizationTargets(c, request.organizationIds())
            : normalizeParticipantEmails(request.participantEmails()).stream().map(email -> newParticipant(c, email, new ArrayList<>())).toList();
        List<CampaignParticipant> existing = participantRepository.findWithAssessmentByCampaignId(c.getId());
        if (existing.size() + targets.size() > 1000) throw new IllegalOperationException("TOO_MANY_TARGETS", "A campaign supports at most 1,000 assignments.");
        for (CampaignParticipant target : targets) if (existing.stream().anyMatch(old -> target.getOrganization() != null
                ? old.getOrganization() != null && old.getOrganization().getId().equals(target.getOrganization().getId())
                : target.getEmail().equalsIgnoreCase(old.getEmail())))
            throw new IllegalOperationException("DUPLICATE_ASSIGNMENT", "This target already has an assignment in the campaign.");
        return targets;
    }
    private static void requireCreator(Campaign c, User actor) {
        if (!c.getCreatedBy().getId().equals(actor.getId())) throw new ResourceNotFoundException("Campaign not found");
    }

    private CampaignInvitationsCreatedEvent.Invitation invitationFor(CampaignParticipant target, String email) {
        User recipient = target.getUser();
        return new CampaignInvitationsCreatedEvent.Invitation(email, target.getCampaign().getId(),
            recipient != null && recipient.getApprovalStatus() != UserApprovalStatus.APPROVED,
            recipient != null && recipient.isInitialCredentialsPending(), recipient == null && target.getOrganization() == null,
            target.getId(), target.getOrganization() != null, provisioning.findInvitee(email)==null?null:provisioning.findInvitee(email).getId());
    }

    private CampaignParticipant newParticipant(
            Campaign campaign,
            String email,
            List<CampaignInvitationsCreatedEvent.Invitation> invitations
    ) {
        CampaignParticipant participant = new CampaignParticipant();
        participant.setCampaign(campaign);
        participant.setEmail(email);
        participant.getInvitedEmails().add(email);
        User user = provisioning.findInvitee(email);
        participant.setUser(user);
        if (user != null && user.getApprovalStatus() == UserApprovalStatus.REJECTED) {
            participant.setRecipientRejected(true); participant.setInvitationStatus(CampaignInvitationStatus.ACCOUNT_REJECTED);
            participant.setResolvedAt(Instant.now());
            return participant;
        }
        invitations.add(new CampaignInvitationsCreatedEvent.Invitation(email, campaign.getId(),
                user != null && user.getApprovalStatus() != UserApprovalStatus.APPROVED,
                user != null && user.isInitialCredentialsPending(), user == null));
        return participant;
    }

    private void validateRequest(CreateCampaignRequest request) {
        if (request == null) {
            throw new IllegalOperationException("INVALID_CAMPAIGN", "Campaign data is required.");
        }
        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new IllegalOperationException("INVALID_CAMPAIGN_NAME", "Campaign name is required.");
        }
        if (request.getName().trim().length() > 150) {
            throw new IllegalOperationException(
                    "INVALID_CAMPAIGN_NAME",
                    "Campaign name must be 150 characters or fewer."
            );
        }
        if (request.getEndsAt() == null || !request.getEndsAt().isAfter(Instant.now())) {
            throw new IllegalOperationException(
                    "INVALID_CAMPAIGN_END",
                    "Campaign end date must be in the future."
            );
        }
        if (request.getMaturityModelId() == null) {
            throw new IllegalOperationException(
                    "INVALID_CAMPAIGN_MODEL",
                    "A maturity model is required."
            );
        }
    }

    private List<String> normalizeParticipantEmails(List<String> participantEmails) {
        if (participantEmails == null || participantEmails.isEmpty()) {
            throw new IllegalOperationException(
                    "CAMPAIGN_PARTICIPANTS_REQUIRED",
                    "At least one participant email is required."
            );
        }

        List<String> normalized = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String rawEmail : participantEmails) {
            String email = rawEmail == null
                    ? ""
                    : rawEmail.trim().toLowerCase(Locale.ROOT);
            if (email.isEmpty() || email.length() > 255
                    || !SIMPLE_EMAIL_PATTERN.matcher(email).matches()) {
                throw new IllegalOperationException(
                        "INVALID_PARTICIPANT_EMAIL",
                        "Every campaign participant must have a valid email address."
                );
            }
            if (!seen.add(email)) {
                throw new IllegalOperationException(
                        "DUPLICATE_PARTICIPANT_EMAIL",
                        "Participant emails must be unique within a campaign."
                );
            }
            normalized.add(email);
        }
        return normalized;
    }

    private CampaignSummaryResponse toSummary(Campaign campaign) {
        CampaignSummaryResponse response = new CampaignSummaryResponse();
        response.setId(campaign.getId());
        response.setMode(campaign.getMode());
        response.setName(campaign.getName());
        response.setEndsAt(campaign.getEndsAt());
        response.setMaturityModelId(campaign.getMaturityModel().getId());
        response.setMaturityModelName(campaign.getMaturityModel().getName());
        response.setMaturityModelVersion(campaign.getMaturityModel().getVersion());
        response.setParticipantCount(participantRepository.countByCampaignId(campaign.getId()));
        response.setCompletedParticipantCount(
                participantRepository.countCompletedByCampaignId(
                        campaign.getId(),
                        List.of(AssessmentStatus.COMPLETED)
                )
        );
        response.setCreatedAt(campaign.getCreatedAt());
        response.setStageCounts(CampaignProgressReader.stageCounts(
                participantRepository.findWithAssessmentByCampaignId(campaign.getId())));
        return response;
    }

    private CampaignDetailResponse toDetail(
            Campaign campaign,
            List<CampaignParticipant> participants
    ) {
        CampaignDetailResponse response = new CampaignDetailResponse();
        response.setId(campaign.getId());
        response.setMode(campaign.getMode());
        response.setName(campaign.getName());
        response.setEndsAt(campaign.getEndsAt());
        response.setMaturityModelId(campaign.getMaturityModel().getId());
        response.setMaturityModelName(campaign.getMaturityModel().getName());
        response.setMaturityModelVersion(campaign.getMaturityModel().getVersion());
        response.setCreatedAt(campaign.getCreatedAt());
        response.setUpdatedAt(campaign.getUpdatedAt());
        response.setTargetProfile(campaign.getTargetProfile()); response.setProfileRevision(campaign.getProfileRevision());
        response.setProfileLocked(assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(campaign.getId()).stream().anyMatch(a -> a.getStatus() != AssessmentStatus.DRAFT));
        List<Long> assessmentIds = CampaignProgressReader.assessmentIds(participants);
        Map<Long, CampaignProgressReader.QuestionCounts> questions = progress.questionCounts(campaign.getMaturityModel(), assessmentIds);
        Map<Long, CampaignProgressReader.Activity> activity = progress.activity(assessmentIds);
        response.setParticipants(participants.stream().map(participant -> {
            CampaignParticipantResponse item = toParticipant(participant);
            if (item.getAssessmentId() != null) {
                CampaignProgressReader.QuestionCounts counts = questions.get(item.getAssessmentId());
                if (counts != null) {
                    item.setAnsweredQuestionCount(counts.answeredQuestionCount());
                    item.setTotalQuestionCount(counts.totalQuestionCount());
                }
                CampaignProgressReader.Activity facts = activity.get(item.getAssessmentId());
                if (facts != null) {
                    item.setSubmittedAt(facts.firstSubmittedAt());
                    item.setLastActivityAt(facts.lastRespondentActivityAt());
                }
            }
            return item;
        }).toList());
        return response;
    }

    private CampaignParticipantResponse toParticipant(CampaignParticipant participant) {
        return CampaignAssignmentService.summary(participant);
    }

    private List<CampaignResultsResponse.MaturityLevelResult> buildMaturityLevelResults(
            List<Assessment> assessments
    ) {
        Map<String, Long> counts = assessments.stream()
                .collect(java.util.stream.Collectors.groupingBy(
                        assessment -> "withheld".equals(assessment.getScoreState()) ? "Withheld"
                                : !usable(assessment.getScoreState(), assessment.getOverallAverage()) || assessment.getOverallMaturityLevel() == null || assessment.getOverallMaturityLevel().isBlank()
                                ? "Not available" : assessment.getOverallMaturityLevel(),
                        LinkedHashMap::new,
                        java.util.stream.Collectors.counting()
                ));
        return counts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed()
                        .thenComparing(Map.Entry.comparingByKey()))
                .map(entry -> {
                    CampaignResultsResponse.MaturityLevelResult result =
                            new CampaignResultsResponse.MaturityLevelResult();
                    result.setMaturityLevel(entry.getKey());
                    result.setParticipantCount(entry.getValue());
                    result.setPercentage(assessments.isEmpty()
                            ? 0
                            : entry.getValue() * 100.0 / assessments.size());
                    return result;
                })
                .toList();
    }

    /** Dimension minimums (0..1) from the campaign target profile, keyed by dimension id. */
    private static Map<String, Double> dimensionTargets(Campaign campaign) {
        Map<String, Double> targets = new java.util.HashMap<>();
        var profile = campaign.getTargetProfile();
        if (profile == null || profile.requirements() == null) return targets;
        profile.requirements().stream()
                .filter(requirement -> "dimension".equals(requirement.elementType()) && requirement.minimumScore() != null)
                .forEach(requirement -> targets.put(dimensionKey(requirement.dimensionCode()), requirement.minimumScore()));
        return targets;
    }

    private static String dimensionKey(String code) {
        return java.util.Objects.toString(code, "").toLowerCase(Locale.ROOT);
    }

    /** Prefer the precise snapshot; pre-snapshot assessments retain their normalized percentage. */
    private static Double normalizedDimensionScore(DimensionResult result) {
        if (!usable(result.getScoreState(), result.getAverageScore())) return null;
        Assessment assessment = result.getAssessment();
        if (assessment != null && assessment.getElementResults() != null) {
            var snapshot = assessment.getElementResults().stream()
                    .filter(element -> "dimension".equals(element.elementType())
                            && dimensionKey(element.dimensionId()).equals(dimensionKey(result.getDimensionId())))
                    .findFirst();
            if (snapshot.isPresent()) {
                var element = snapshot.get();
                Double score = element.normalizedScore();
                return "computed".equals(element.state()) && score != null && Double.isFinite(score)
                        && score >= 0 && score <= 1 ? score : null;
            }
        }
        Double percentage = result.getPercentageScore();
        return percentage != null && Double.isFinite(percentage) && percentage >= 0 && percentage <= 100
                ? percentage / 100 : null;
    }

    private List<CampaignResultsResponse.DimensionResult> buildDimensionResults(
            List<DimensionResult> dimensionResults,
            Map<String, Double> targets
    ) {
        Map<String, DimensionAccumulator> dimensions = new LinkedHashMap<>();
        for (DimensionResult result : dimensionResults) {
            DimensionAccumulator accumulator = dimensions.computeIfAbsent(
                    result.getDimensionId(),
                    ignored -> new DimensionAccumulator(result.getDimensionName())
            );
            if ("withheld".equals(result.getScoreState())) accumulator.withheldCount++;
            else if (!usable(result.getScoreState(), result.getAverageScore())) accumulator.unavailableCount++;
            if (usable(result.getScoreState(), result.getAverageScore())) {
                accumulator.totalScore += result.getAverageScore();
                accumulator.responseCount += 1;
                accumulator.minScore = Math.min(accumulator.minScore, result.getAverageScore());
                accumulator.maxScore = Math.max(accumulator.maxScore, result.getAverageScore());
                Double normalized = normalizedDimensionScore(result);
                if (normalized != null) accumulator.normalized.accept(normalized);
            }
        }
        return dimensions.entrySet().stream()
                .map(entry -> {
                    CampaignResultsResponse.DimensionResult result =
                            new CampaignResultsResponse.DimensionResult();
                    result.setDimensionId(entry.getKey());
                    result.setDimensionName(entry.getValue().name);
                    result.setResponseCount(entry.getValue().responseCount);
                    result.setWithheldResultCount(entry.getValue().withheldCount);
                    result.setUnavailableResultCount(entry.getValue().unavailableCount);
                    result.setAverageScore(entry.getValue().responseCount == 0
                            ? null
                            : entry.getValue().totalScore / entry.getValue().responseCount);
                    if (entry.getValue().responseCount > 0) {
                        result.setMinScore(entry.getValue().minScore);
                        result.setMaxScore(entry.getValue().maxScore);
                    }
                    java.util.DoubleSummaryStatistics stats = entry.getValue().normalized;
                    // A partial cohort would make the marker and range disagree with the displayed average.
                    if (stats.getCount() > 0 && stats.getCount() == entry.getValue().responseCount) {
                        result.setAverageNormalizedScore(stats.getAverage());
                        result.setMinNormalizedScore(stats.getMin());
                        result.setMaxNormalizedScore(stats.getMax());
                    }
                    result.setTargetNormalizedScore(targets.get(dimensionKey(entry.getKey())));
                    return result;
                })
                .sorted(Comparator.comparing(CampaignResultsResponse.DimensionResult::getDimensionName))
                .toList();
    }

    private CampaignResultsResponse.ParticipantResult toParticipantResult(
            Assessment assessment, List<DimensionResult> dimensionResults, Map<String, Double> targets) {
        CampaignResultsResponse.ParticipantResult result =
                new CampaignResultsResponse.ParticipantResult();
        CampaignParticipant participant = assessment.getCampaignParticipant();
        result.setParticipantId(participant != null ? participant.getId() : null);
        result.setEmail(participant != null && !participant.isRecipientRejected() ? participant.getEmail() : null);
        result.setDisplayName(participant != null && participant.isRecipientRejected() ? "Rejected account" : participant != null && participant.getOrganization() != null ? participant.getOrganization().getName() : participant != null ? participant.getEmail() : "Unknown participant");
        result.setAssessmentId(assessment.getId());
        if (participant != null && participant.getOrganization() != null) {
            result.setOrganizationId(participant.getOrganization().getId()); result.setOrganizationName(participant.getOrganization().getName());
            result.setOrganizationClosed(participant.getOrganization().isClosed());
        }
        result.setScoreState("withheld".equals(assessment.getScoreState()) ? "withheld" : usable(assessment.getScoreState(), assessment.getOverallAverage()) ? "computed" : "unavailable");
        result.setOverallScore(usable(assessment.getScoreState(), assessment.getOverallAverage()) ? assessment.getOverallAverage() : null);
        result.setOverallMaturityLevel("withheld".equals(assessment.getScoreState()) ? "Withheld" : usable(assessment.getScoreState(), assessment.getOverallAverage()) ? assessment.getOverallMaturityLevel() : "Not available");
        result.setEvaluatedAt(assessment.getUpdatedAt());
        var comparison = assessment.getTargetProfileComparison();
        result.setTargetStatus(comparison == null ? null : comparison.status());
        Map<String, String> requirementStatus = new java.util.HashMap<>();
        if (comparison != null && comparison.requirements() != null) {
            comparison.requirements().stream().filter(requirement -> "dimension".equals(requirement.elementType()))
                    .forEach(requirement -> requirementStatus.put(dimensionKey(requirement.dimensionCode()), requirement.status()));
        }
        result.setDimensions(dimensionResults.stream().map(dimension -> {
            CampaignResultsResponse.ParticipantDimensionScore score = new CampaignResultsResponse.ParticipantDimensionScore();
            boolean computed = usable(dimension.getScoreState(), dimension.getAverageScore());
            score.setDimensionId(dimension.getDimensionId());
            score.setScore(computed ? dimension.getAverageScore() : null);
            score.setNormalizedScore(normalizedDimensionScore(dimension));
            String key = dimensionKey(dimension.getDimensionId());
            score.setTargetStatus(targets.containsKey(key)
                    ? requirementStatus.getOrDefault(key, "NOT_EVALUATED") : null);
            return score;
        }).toList());
        return result;
    }

    private static final class DimensionAccumulator {
        private final String name;
        private double totalScore;
        private long responseCount;
        private long withheldCount;
        private long unavailableCount;
        private double minScore = Double.POSITIVE_INFINITY;
        private double maxScore = Double.NEGATIVE_INFINITY;
        private final java.util.DoubleSummaryStatistics normalized = new java.util.DoubleSummaryStatistics();

        private DimensionAccumulator(String name) {
            this.name = name;
        }
    }

    private static boolean usable(String state, Double score) {
        return score != null && Double.isFinite(score) && (state == null || "computed".equals(state));
    }

    private void requirePersistedUser(User user) {
        OrganizationAuthorization.requireDataAccess(user);
        if (user == null || user.getId() == null) {
            throw new IllegalOperationException("USER_REQUIRED", "Authenticated user is required.");
        }
    }
}
