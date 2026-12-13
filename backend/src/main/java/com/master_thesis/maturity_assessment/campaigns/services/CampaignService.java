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
import com.master_thesis.maturity_assessment.maturity_models.services.CanonicalScore;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;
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

    @org.springframework.beans.factory.annotation.Autowired private CampaignMutationGuard guard;
    @org.springframework.beans.factory.annotation.Autowired private com.fasterxml.jackson.databind.ObjectMapper json;
    @org.springframework.beans.factory.annotation.Autowired private jakarta.persistence.EntityManager entities;
    @org.springframework.beans.factory.annotation.Autowired private org.springframework.jdbc.core.JdbcTemplate jdbc;
    @org.springframework.beans.factory.annotation.Autowired private com.master_thesis.maturity_assessment.assessments.services.ModuleContributionService contributions;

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
        if (campaign.getFrozenSummary() != null) return frozen(campaign,"results",CampaignResultsResponse.class);
        List<CampaignParticipant> targets = participantRepository.findWithAssessmentByCampaignId(campaignId);
        List<Assessment> campaignAssessments = CampaignReportScope.assessments(targets);
        List<Assessment> evaluatedAssessments = campaignAssessments.stream()
                .filter(assessment -> assessment.getStatus() == AssessmentStatus.COMPLETED)
                .toList();

        CampaignResultsResponse response = new CampaignResultsResponse();
        response.setCampaignId(campaign.getId());
        response.setParticipantCount(targets.stream().filter(CampaignReportScope::included).count());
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
        response.setParticipatingOrganizationCount(targets.stream().filter(CampaignReportScope::accepted).count());
        Set<String> invited = new HashSet<>();
        Set<Long> active = new HashSet<>(), historical = new HashSet<>();
        targets.stream().filter(CampaignReportScope::included).forEach(t -> invited.addAll(t.getInvitedEmails()));
        for (Assessment assessment : campaignAssessments) {
            Set<Long> saved = contributions.savedActorIds(assessment.getId());
            historical.addAll(saved);
            for (Long userId:saved) {
                User current=entities.find(User.class,userId);
                if(current!=null && access.canRead(assessment,current))active.add(userId);
            }
        }
        response.setInvitedPeopleCount(invited.size()); response.setActiveCollaboratorCount(active.size());
        response.setHistoricalContributorCount(historical.size());
        int scaleMaximum = new com.master_thesis.maturity_assessment.maturity_models.services.MaturityScoringService().resolveMaxLevelNumber(campaign.getMaturityModel().getLevels());
        response.setScoreScaleMaximum(scaleMaximum);
        List<CanonicalScore> canonical = included.stream().map(CampaignService::canonicalOverallScore).filter(java.util.Objects::nonNull).toList();
        if (!canonical.isEmpty() && canonical.size() == included.size()) {
            CanonicalScore mean = CanonicalScore.aggregate(canonical, List.of(), AggregationRule.AVERAGE);
            response.setOverallNormalizedScore(mean.value());
            response.setOverallAverage(mean.multiply(CanonicalScore.of(scaleMaximum - 1)).add(CanonicalScore.ONE).value());
        } else {
            response.setOverallAverage(included.stream().map(Assessment::getOverallAverage).mapToDouble(Double::doubleValue).average().stream().boxed().findFirst().orElse(null));
        }
        response.setMaturityLevels(buildMaturityLevelResults(evaluatedAssessments));
        List<DimensionResult> completedDimensions = dimensionResultRepository.findByCampaignIdAndAssessmentStatus(
                campaignId,
                AssessmentStatus.COMPLETED
        );
        Set<Long> scopedIds=evaluatedAssessments.stream().map(Assessment::getId).collect(java.util.stream.Collectors.toSet());
        completedDimensions=completedDimensions.stream().filter(d->d.getAssessment()!=null && scopedIds.contains(d.getAssessment().getId())).toList();
        Map<String, Double> dimensionTargets = dimensionTargets(campaign);
        response.setDimensions(buildDimensionResults(completedDimensions, dimensionTargets, scaleMaximum));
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
        identities.invitations();
        requirePersistedUser(creator);
        validateRequest(request);
        assignmentService.validateTargets(request.getMode(), request.getParticipantEmails(), request.getOrganizationIds());
        access.lockCampaignOrganizations(-1L,creator,request.getOrganizationIds()==null?List.of():request.getOrganizationIds());
        creator = access.lockActor(creator);
        CampaignPolicy.requireCurator(creator);

        MaturityModel model = maturityModelRepository.findById(request.getMaturityModelId())
                .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        if (!Boolean.TRUE.equals(model.getIsActive())) {
            throw new IllegalOperationException(
                    "CAMPAIGN_MODEL_INACTIVE",
                    "Campaigns can only be created for an active maturity model."
            );
        }

        Campaign campaign = new Campaign();
        campaign.setTargetProfile(profiles.resolve(model, request.getProfile()));
        campaign.setMode(CampaignMode.SHARED_ORGANIZATION);
        campaign.setName(request.getName().trim());
        campaign.setDescription(request.getDescription() == null ? null : request.getDescription().trim());
        campaign.setEndsAt(request.getEndsAt());
        campaign.setMaturityModel(model);
        campaign.setCreatedBy(creator);
        Campaign savedCampaign = campaignRepository.save(campaign);

        List<CampaignInvitationsCreatedEvent.Invitation> invitations = new ArrayList<>();
        List<CampaignParticipant> participants = assignmentService.organizationTargets(savedCampaign, request.getOrganizationIds());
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
    public void deleteCampaign(Long campaignId, User creator) { deleteCampaign(campaignId,creator,null); }
    @Transactional
    public void deleteCampaign(Long campaignId, User creator, Long revision) {
        Campaign c=guard.lock(campaignId,creator); CampaignPolicy.requireMutable(c);CampaignMutationGuard.revision(c,revision);
        if(assessmentRepository.existsByCampaignId(campaignId) || jdbc.queryForObject("SELECT count(*) FROM campaign_participation_history WHERE campaign_id_snapshot=?",Long.class,campaignId)>0)
            throw new IllegalOperationException("CAMPAIGN_HAS_ASSESSMENTS","Campaigns with retained work or participation history cannot be deleted.");
        participantRepository.deleteAll(participantRepository.findWithAssessmentByCampaignId(campaignId));participantRepository.flush();campaignRepository.delete(c);
    }

    @Transactional
    public CampaignInvitationResponse reissueInvitation(Long campaignId, Long participantId, User creator) {
        Campaign c=guard.lock(campaignId,creator); CampaignPolicy.requireMutable(c);
        CampaignParticipant target=participantRepository.findByIdAndCampaignIdAndCampaignCreatedById(participantId,campaignId,creator.getId())
            .orElseThrow(()->new ResourceNotFoundException("Campaign assignment not found"));
        if(!target.isIncluded() || target.getOrganization()==null || target.getInvitationStatus()!=CampaignInvitationStatus.PENDING)
            throw CampaignMutationGuard.error("CAMPAIGN_REQUEST_CLOSED","This organization request is no longer pending.");
        // A copyable Dashboard resource identity; issuing credentials or changing participation is unnecessary.
        return new CampaignInvitationResponse(target.getId(),c.getId());
    }

    public record Deadline(java.time.Instant endsAt, Long revision) { public Deadline(java.time.Instant endsAt){this(endsAt,null);} }
    public record Targets(List<String> participantEmails, List<Long> organizationIds, Long revision) { public Targets(List<String> emails,List<Long> ids){this(emails,ids,null);} }

    @Transactional
    public CampaignDetailResponse extend(Long id, Deadline request, User actor) {
        Campaign c = guard.lock(id,actor);
        CampaignPolicy.requireMutable(c); CampaignMutationGuard.revision(c,request==null?null:request.revision());
        if (request == null || request.endsAt() == null || !request.endsAt().isAfter(c.getEndsAt()) || !request.endsAt().isAfter(Instant.now()))
            throw new IllegalOperationException("INVALID_CAMPAIGN_END", "Choose a future deadline later than the current deadline.");
        if (CampaignPolicy.expired(c)) for (Assessment a : assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(id)) {
            assessmentRepository.lockIdentity(a.getId());
            if (a.getStatus() == AssessmentStatus.DRAFT) sessions.findByAssessmentId(a.getId()).forEach(PracticeSession::close);
        }
        c.setEndsAt(request.endsAt());
        campaignRepository.flush(); entities.refresh(c);
        return toDetail(c, participantRepository.findWithAssessmentByCampaignId(id));
    }

    @Transactional(readOnly = true)
    public List<CampaignParticipantResponse> preview(Long id, Targets request, User actor) {
        requirePersistedUser(actor);
        Campaign c = campaignRepository.findByIdAndCreatedById(id, actor.getId()).orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        CampaignPolicy.requireMutable(c); CampaignMutationGuard.revision(c,request==null?null:request.revision());
        return prepareTargets(c, request).stream().map(CampaignAssignmentService::summary).toList();
    }

    @Transactional
    public CampaignDetailResponse addTargets(Long id, Targets request, User actor) {
        if(request==null)throw new IllegalOperationException("INVALID_TARGETS","Targets are required.");
        Campaign c = guard.lock(id,actor,request==null || request.organizationIds()==null?List.of():request.organizationIds().stream().filter(java.util.Objects::nonNull).filter(n->n>0).toList());
        CampaignPolicy.requireMutable(c); CampaignMutationGuard.revision(c,request==null?null:request.revision());
        List<CampaignParticipant> targets = prepareTargets(c, request);
        for (CampaignParticipant target:targets) {
            if(target.getId()!=null) {
                entities.refresh(target);
                target.setIncluded(true); target.setInvitationRound(target.getInvitationRound()+1);
                target.setInvitationStatus(CampaignInvitationStatus.PENDING); target.setResolvedAt(null); target.setRevokedAt(null);
                // Notify the currently eligible administrators; past acceptors remain attribution only.
                var refreshed=assignmentService.organizationTargets(c,List.of(target.getOrganization().getId())).getFirst();
                target.setInvitedEmails(new java.util.LinkedHashSet<>(refreshed.getInvitedEmails()));
                assignmentService.record(target,"REINVITED",actor);
            }
        }
        participantRepository.saveAllAndFlush(targets);
        List<CampaignInvitationsCreatedEvent.Invitation> emails = new ArrayList<>();
        for (CampaignParticipant target : targets) if (!target.isRecipientRejected()) for (String email : target.getInvitedEmails())
            emails.add(invitationFor(target, email));
        eventPublisher.publishEvent(new CampaignInvitationsCreatedEvent(c.getName(), c.getMaturityModel().getName(), c.getMaturityModel().getVersion(), c.getEndsAt(), emails));
        campaignRepository.flush(); entities.refresh(c);
        return toDetail(c, participantRepository.findWithAssessmentByCampaignId(id));
    }

    private List<CampaignParticipant> prepareTargets(Campaign c, Targets request) {
        if (request == null) throw new IllegalOperationException("INVALID_TARGETS", "Targets are required.");
        assignmentService.validateTargets(null, request.participantEmails(), request.organizationIds());
        List<CampaignParticipant> proposed = assignmentService.organizationTargets(c, request.organizationIds());
        List<CampaignParticipant> existing = participantRepository.findWithAssessmentByCampaignId(c.getId());
        List<CampaignParticipant> targets=new ArrayList<>();
        for(CampaignParticipant target:proposed) {
            CampaignParticipant old=existing.stream().filter(p->p.getOrganization()!=null && p.getOrganization().getId().equals(target.getOrganization().getId())).findFirst().orElse(null);
            if(old!=null && old.isIncluded())throw new IllegalOperationException("DUPLICATE_ASSIGNMENT","Organization is already included.");
            targets.add(old==null?target:old);
        }
        long added=targets.stream().filter(t->t.getId()==null).count();
        if(existing.size()+added>1000)throw new IllegalOperationException("TOO_MANY_TARGETS","A campaign supports at most 1,000 assignments.");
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

    private CampaignSummaryResponse toSummary(Campaign campaign) {
        if(campaign.getFrozenSummary()!=null) {
            CampaignSummaryResponse result=frozen(campaign,"summary",CampaignSummaryResponse.class);
            result.setKind(campaign.getKind());result.setFinalizedAt(campaign.getFinalizedAt());result.setManagementRevision(campaign.getManagementRevision());result.setFrozenMetrics(true);return result;
        }
        CampaignSummaryResponse response = new CampaignSummaryResponse();
        response.setKind(campaign.getKind()); response.setFinalizedAt(campaign.getFinalizedAt());response.setManagementRevision(campaign.getManagementRevision());
        response.setId(campaign.getId());
        response.setMode(campaign.getMode());
        response.setName(campaign.getName());
        response.setEndsAt(campaign.getEndsAt());
        response.setMaturityModelId(campaign.getMaturityModel().getId());
        response.setMaturityModelName(campaign.getMaturityModel().getName());
        response.setMaturityModelVersion(campaign.getMaturityModel().getVersion());
        List<CampaignParticipant> scoped=participantRepository.findWithAssessmentByCampaignId(campaign.getId());
        response.setParticipantCount(scoped.stream().filter(CampaignReportScope::included).count());
        response.setCompletedParticipantCount(CampaignReportScope.assessments(scoped).stream().filter(a->a.getStatus()==AssessmentStatus.COMPLETED).count());
        response.setCreatedAt(campaign.getCreatedAt());
        response.setStageCounts(CampaignProgressReader.stageCounts(
                participantRepository.findWithAssessmentByCampaignId(campaign.getId())));
        return response;
    }

    private CampaignDetailResponse toDetail(
            Campaign campaign,
            List<CampaignParticipant> participants
    ) {
        if(campaign.getFrozenSummary()!=null) {
            CampaignDetailResponse result=frozen(campaign,"detail",CampaignDetailResponse.class);
            result.setKind(campaign.getKind());result.setFinalizedAt(campaign.getFinalizedAt());result.setManagementRevision(campaign.getManagementRevision());result.setFrozenMetrics(true);result.setProfileLocked(true);
            if(result.getParticipants()!=null) for(var item:result.getParticipants())participants.stream().filter(p->p.getId().equals(item.getId())).findFirst().ifPresent(p->{item.setCleanedAt(p.getCleanedAt());if(p.getCleanedAt()!=null)item.setRetainedWork(false);});
            return result;
        }
        CampaignDetailResponse response = new CampaignDetailResponse();
        response.setKind(campaign.getKind()); response.setFinalizedAt(campaign.getFinalizedAt());response.setManagementRevision(campaign.getManagementRevision());
        response.setId(campaign.getId());
        response.setMode(campaign.getMode());
        response.setName(campaign.getName());
        response.setDescription(campaign.getDescription());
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

    private static CanonicalScore canonicalOverallScore(Assessment assessment) {
        if (assessment.getElementResults() != null) {
            var global = assessment.getElementResults().stream().filter(element -> "global".equals(element.elementType())).findFirst();
            if (global.isPresent()) {
                var element = global.get();
                if (!usable(element.state(), element.normalizedScore())) return null;
                return element.exactScore() == null ? CanonicalScore.of(element.normalizedScore()) : CanonicalScore.parse(element.exactScore());
            }
        }
        Double percentage = assessment.getOverallPercentageScore();
        return percentage == null || !Double.isFinite(percentage) ? null : CanonicalScore.of(percentage).divide(CanonicalScore.HUNDRED);
    }

    /** Prefer the exact snapshot; pre-snapshot assessments retain their authoritative percentage. */
    private static CanonicalScore canonicalDimensionScore(DimensionResult result) {
        if (!usable(result.getScoreState(), result.getAverageScore())) return null;
        Assessment assessment = result.getAssessment();
        if (assessment != null && assessment.getElementResults() != null) {
            var snapshot = assessment.getElementResults().stream()
                    .filter(element -> "dimension".equals(element.elementType())
                            && dimensionKey(element.dimensionId()).equals(dimensionKey(result.getDimensionId()))).findFirst();
            if (snapshot.isPresent()) {
                var element = snapshot.get(); Double score = element.normalizedScore();
                return usable(element.state(), score) && score >= 0 && score <= 1
                        ? element.exactScore() == null ? CanonicalScore.of(score) : CanonicalScore.parse(element.exactScore()) : null;
            }
        }
        Double percentage = result.getPercentageScore();
        return percentage != null && Double.isFinite(percentage) && percentage >= 0 && percentage <= 100
                ? CanonicalScore.of(percentage).divide(CanonicalScore.HUNDRED) : null;
    }
    private static Double normalizedDimensionScore(DimensionResult result) {
        CanonicalScore score = canonicalDimensionScore(result); return score == null ? null : score.value();
    }

    private List<CampaignResultsResponse.DimensionResult> buildDimensionResults(
            List<DimensionResult> dimensionResults,
            Map<String, Double> targets, int scaleMaximum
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
                CanonicalScore exact = canonicalDimensionScore(result);
                Double normalized = exact == null ? null : exact.value();
                double display = exact != null ? exact.multiply(CanonicalScore.of(scaleMaximum - 1)).add(CanonicalScore.ONE).value() : result.getAverageScore();
                if (exact != null) accumulator.canonical.add(exact);
                accumulator.totalScore += display;
                accumulator.responseCount += 1;
                accumulator.minScore = Math.min(accumulator.minScore, display);
                accumulator.maxScore = Math.max(accumulator.maxScore, display);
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
                        CanonicalScore mean = CanonicalScore.aggregate(entry.getValue().canonical, List.of(), AggregationRule.AVERAGE);
                        result.setAverageNormalizedScore(mean.value());
                        result.setAverageScore(mean.multiply(CanonicalScore.of(scaleMaximum - 1)).add(CanonicalScore.ONE).value());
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
        result.setScoreState("withheld".equals(assessment.getScoreState()) ? "withheld" : usable(assessment.getScoreState(), assessment.getOverallAverage()) ? "flagForReview".equals(assessment.getScoreState()) ? "flagForReview" : "computed" : "unavailable");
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
        private final List<CanonicalScore> canonical = new ArrayList<>();

        private DimensionAccumulator(String name) {
            this.name = name;
        }
    }

    public com.fasterxml.jackson.databind.node.ObjectNode snapshot(Long id,User actor) {
        var snapshot=json.createObjectNode();snapshot.put("schemaVersion",1);
        snapshot.set("results",json.valueToTree(getCampaignResults(id,actor)));
        snapshot.set("detail",json.valueToTree(getCampaign(id,actor)));
        snapshot.set("summary",json.valueToTree(toSummary(campaignRepository.findById(id).orElseThrow())));
        return snapshot;
    }
    private <T> T frozen(Campaign campaign,String field,Class<T> type) {
        if(campaign.getFrozenSummary().path("schemaVersion").asInt()!=1)throw new IllegalStateException("Unsupported campaign snapshot version");
        T result=json.convertValue(campaign.getFrozenSummary().path(field),type);
        if(result instanceof CampaignResultsResponse r)r.setFrozenMetrics(true);
        return result;
    }
    private static boolean usable(String state, Double score) {
        return score != null && Double.isFinite(score) && (state == null || "computed".equals(state) || "flagForReview".equals(state));
    }

    private void requirePersistedUser(User user) {
        CampaignPolicy.requireCurator(user);
        if (user == null || user.getId() == null) {
            throw new IllegalOperationException("USER_REQUIRED", "Authenticated user is required.");
        }
    }
}
