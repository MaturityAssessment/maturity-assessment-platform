package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.DimensionResult;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult;
import com.master_thesis.maturity_assessment.assessments.models.TargetProfileComparison;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.repository.DimensionResultRepository;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.email.CampaignInvitationsCreatedEvent;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignDetailResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignSummaryResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignResultsResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignInvitationResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignParticipantRepository;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignRepository;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.Requirement;
import com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CampaignServiceTest {

    private CampaignRepository campaignRepository;
    private CampaignParticipantRepository participantRepository;
    private AssessmentRepository assessmentRepository;
    private DimensionResultRepository dimensionResultRepository;
    private MaturityModelRepository maturityModelRepository;
    private ApplicationEventPublisher eventPublisher;
    private com.master_thesis.maturity_assessment.auth.services.AccountProvisioningService provisioning;
    private CampaignService service;
    private User creator;
    private MaturityModel model;

    @BeforeEach
    void setUp() {
        campaignRepository = mock(CampaignRepository.class);
        participantRepository = mock(CampaignParticipantRepository.class);
        assessmentRepository = mock(AssessmentRepository.class);
        dimensionResultRepository = mock(DimensionResultRepository.class);
        maturityModelRepository = mock(MaturityModelRepository.class);
        eventPublisher = mock(ApplicationEventPublisher.class);
        provisioning = mock(com.master_thesis.maturity_assessment.auth.services.AccountProvisioningService.class);
        when(provisioning.findInvitee(org.mockito.ArgumentMatchers.anyString())).thenAnswer(call -> {
            User user = new User(); user.setId(55L); user.setEmail(call.getArgument(0)); return user;
        });
        var access = mock(com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess.class);
        when(access.lockActor(any())).thenAnswer(call -> call.getArgument(0));
        service = new CampaignService(
                campaignRepository,
                participantRepository,
                assessmentRepository,
                dimensionResultRepository,
                maturityModelRepository,
                provisioning,
                eventPublisher,
                mock(CampaignAssignmentService.class),
                mock(CampaignProfileService.class),
                access,
                mock(com.master_thesis.maturity_assessment.assessments.shared.PracticeSessionRepository.class),
                mock(com.master_thesis.maturity_assessment.assessments.shared.ModuleAssignmentRepository.class),
                mock(com.master_thesis.maturity_assessment.assessments.shared.CollaborationGrantRepository.class)
        );

        org.springframework.test.util.ReflectionTestUtils.setField(service, "identities", mock(com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock.class));
        org.springframework.test.util.ReflectionTestUtils.setField(service, "progress", mock(CampaignProgressReader.class));
        creator = new User();
        creator.setId(7L);
        creator.setEmail("curator@example.com");
        var organization = new com.master_thesis.maturity_assessment.organizations.Organization(); organization.setId(1L);
        creator.setOrganization(organization); creator.setOrganizationAccess(com.master_thesis.maturity_assessment.organizations.OrganizationAccess.ACTIVE);

        model = new MaturityModel();
        model.setId(9L);
        model.setName("Security");
        model.setVersion(3);
        model.setIsActive(true);
        when(campaignRepository.lockById(11L)).thenAnswer(call -> Optional.of(campaign()));
    }

    @Test
    void createCampaignNormalizesParticipantsAndLinksRealUsers() {
        CreateCampaignRequest request = request(
                List.of(" Alice@Example.com ", "BOB@example.com")
        );
        when(maturityModelRepository.findById(9L)).thenReturn(Optional.of(model));
        when(campaignRepository.save(any(Campaign.class))).thenAnswer(invocation -> {
            Campaign campaign = invocation.getArgument(0);
            campaign.setId(11L);
            campaign.setCreatedAt(Instant.parse("2026-07-26T10:00:00Z"));
            return campaign;
        });
        AtomicLong participantIds = new AtomicLong(20);
        when(participantRepository.saveAll(anyList())).thenAnswer(invocation -> {
            List<CampaignParticipant> participants = invocation.getArgument(0);
            participants.forEach(participant -> {
                participant.setId(participantIds.incrementAndGet());
                participant.setCreatedAt(Instant.parse("2026-07-26T10:00:00Z"));
            });
            return participants;
        });

        CampaignDetailResponse created = service.createCampaign(request, creator);

        assertEquals(11L, created.getId());
        assertEquals("Quarterly review", created.getName());
        assertEquals(2, created.getParticipants().size());
        assertEquals("alice@example.com", created.getParticipants().get(0).getEmail());
        assertEquals("bob@example.com", created.getParticipants().get(1).getEmail());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<CampaignParticipant>> participantCaptor =
                ArgumentCaptor.forClass(List.class);
        verify(participantRepository).saveAll(participantCaptor.capture());
        List<CampaignParticipant> storedParticipants = participantCaptor.getValue();
        assertEquals("alice@example.com", storedParticipants.get(0).getUser().getEmail());
        assertEquals("bob@example.com", storedParticipants.get(1).getUser().getEmail());

        ArgumentCaptor<CampaignInvitationsCreatedEvent> eventCaptor =
                ArgumentCaptor.forClass(CampaignInvitationsCreatedEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        CampaignInvitationsCreatedEvent event = eventCaptor.getValue();
        assertEquals("Quarterly review", event.campaignName());
        assertEquals("Security", event.maturityModelName());
        assertEquals(3, event.maturityModelVersion());
        assertEquals(2, event.invitations().size());
        assertEquals("alice@example.com", event.invitations().get(0).email());
        assertEquals("bob@example.com", event.invitations().get(1).email());
        assertEquals(11L, event.invitations().get(0).campaignId());
    }

    @Test
    void createCampaignRejectsDuplicateEmailsIgnoringCase() {
        when(maturityModelRepository.findById(9L)).thenReturn(Optional.of(model));

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> service.createCampaign(
                        request(List.of("person@example.com", " PERSON@example.com ")),
                        creator
                )
        );

        assertEquals("DUPLICATE_PARTICIPANT_EMAIL", exception.getErrorCode());
        verify(campaignRepository, never()).save(any(Campaign.class));
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void createCampaignRejectsInactiveModels() {
        model.setIsActive(false);
        when(maturityModelRepository.findById(9L)).thenReturn(Optional.of(model));

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> service.createCampaign(
                        request(List.of("person@example.com")),
                        creator
                )
        );

        assertEquals("CAMPAIGN_MODEL_INACTIVE", exception.getErrorCode());
        verify(campaignRepository, never()).save(any(Campaign.class));
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void detailLookupIsScopedToTheAuthenticatedCreator() {
        when(campaignRepository.findByIdAndCreatedById(44L, 7L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getCampaign(44L, creator)
        );
        verify(participantRepository, never()).findWithAssessmentByCampaignId(44L);
    }

    @Test
    void listingReturnsParticipantAndDerivedCompletionCounts() {
        Campaign campaign = campaign();
        when(campaignRepository.findByCreatedByIdOrderByCreatedAtDesc(7L))
                .thenReturn(List.of(campaign));
        when(participantRepository.countByCampaignId(11L)).thenReturn(5L);
        when(participantRepository.countCompletedByCampaignId(
                11L,
                List.of(AssessmentStatus.COMPLETED)
        )).thenReturn(2L);

        List<CampaignSummaryResponse> campaigns =
                service.getCampaignsCreatedBy(creator);

        assertEquals(1, campaigns.size());
        assertEquals(5L, campaigns.get(0).getParticipantCount());
        assertEquals(2L, campaigns.get(0).getCompletedParticipantCount());
        assertEquals("Security", campaigns.get(0).getMaturityModelName());
        assertEquals(List.of("completed", "review", "returned", "answering", "waiting", "closed"),
                List.copyOf(campaigns.get(0).getStageCounts().keySet()));
    }

    @Test
    void resultsExposeDimensionRangesTargetsAndPerAssessmentScoresWithoutAnswers() {
        Campaign campaign = campaign();
        campaign.setTargetProfile(new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile(
                "sme", "SME baseline", null,
                List.of(new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.Requirement("dimension", "people", null, 0.5)),
                3));
        Assessment low = evaluatedAssessment(31L, 21L, "low@example.com", 2.0, "Managed");
        Assessment high = evaluatedAssessment(32L, 22L, "high@example.com", 4.0, "Measured");
        low.setElementResults(List.of(new com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult(
                "dimension", "people", null, null, null, null, "People", "computed", 0.4, 1, 100)));
        high.setElementResults(List.of(new com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult(
                "dimension", "people", null, null, null, null, "People", "computed", 0.8, 1, 100)));
        low.setTargetProfileComparison(new com.master_thesis.maturity_assessment.assessments.models.TargetProfileComparison("NOT_MET", null, "sme", "SME baseline",
                List.of(new com.master_thesis.maturity_assessment.assessments.models.TargetProfileComparison.RequirementResult("dimension", "people", null, "People", 0.5, 0.4, "NOT_MET", null))));
        DimensionResult lowPeople = dimensionResult("people", "People", 2.0); lowPeople.setAssessment(low);
        DimensionResult highPeople = dimensionResult("people", "People", 4.0); highPeople.setAssessment(high);
        when(campaignRepository.findByIdAndCreatedById(11L, 7L)).thenReturn(Optional.of(campaign));
        when(assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(11L)).thenReturn(List.of(low, high));
        when(participantRepository.countByCampaignId(11L)).thenReturn(2L);
        when(dimensionResultRepository.findByCampaignIdAndAssessmentStatus(11L, AssessmentStatus.COMPLETED))
                .thenReturn(List.of(lowPeople, highPeople));

        CampaignResultsResponse results = service.getCampaignResults(11L, creator);

        CampaignResultsResponse.DimensionResult people = results.getDimensions().getFirst();
        assertEquals(2.0, people.getMinScore());
        assertEquals(4.0, people.getMaxScore());
        assertEquals(0.6, people.getAverageNormalizedScore(), 1e-9);
        assertEquals(0.4, people.getMinNormalizedScore());
        assertEquals(0.8, people.getMaxNormalizedScore());
        assertEquals(0.5, people.getTargetNormalizedScore());
        CampaignResultsResponse.ParticipantResult first = results.getParticipants().getFirst();
        assertEquals("NOT_MET", first.getTargetStatus());
        assertEquals(1, first.getDimensions().size());
        assertEquals(2.0, first.getDimensions().getFirst().getScore());
        assertEquals(0.4, first.getDimensions().getFirst().getNormalizedScore());
        assertEquals("NOT_MET", first.getDimensions().getFirst().getTargetStatus());
        assertEquals("NOT_EVALUATED", results.getParticipants().get(1).getDimensions().getFirst().getTargetStatus());
    }

    @Test
    void legacyDimensionPercentagesSupplyNormalizedScoresWithoutElementSnapshots() {
        Assessment legacy = evaluatedAssessment(31L, 21L, "legacy@example.com", 2.6, "Managed");
        DimensionResult people = dimensionResult("people", "People", 2.6);
        people.setAssessment(legacy);
        people.setPercentageScore(40.0);
        stubResults(campaign(), List.of(legacy), List.of(people));

        CampaignResultsResponse result = service.getCampaignResults(11L, creator);

        var dimension = result.getDimensions().getFirst();
        assertEquals(1, dimension.getResponseCount());
        assertEquals(0.4, dimension.getAverageNormalizedScore());
        assertEquals(0.4, dimension.getMinNormalizedScore());
        assertEquals(0.4, dimension.getMaxNormalizedScore());
        assertEquals(0.4, result.getParticipants().getFirst().getDimensions().getFirst().getNormalizedScore());
    }

    @Test
    void mixedLegacyAndCurrentResultsUseTheSameCohortForRawAndNormalizedStatistics() {
        Assessment legacy = evaluatedAssessment(31L, 21L, "legacy@example.com", 2.6, "Managed");
        Assessment current = evaluatedAssessment(32L, 22L, "current@example.com", 4.2, "Measured");
        current.setElementResults(List.of(new AssessmentElementResult(
                "dimension", "people", null, null, null, null, "People", "computed", 0.8, 1, 100)));
        DimensionResult low = dimensionResult("people", "People", 2.6);
        low.setAssessment(legacy); low.setPercentageScore(40.0);
        DimensionResult high = dimensionResult("people", "People", 4.2);
        high.setAssessment(current); high.setPercentageScore(79.9); // Prefer the precise snapshot when present.
        DimensionResult withheld = dimensionResult("people", "People", 99);
        withheld.setScoreState("withheld"); withheld.setPercentageScore(99.0);
        DimensionResult unavailable = dimensionResult("people", "People", 99);
        unavailable.setScoreState("unavailable"); unavailable.setPercentageScore(99.0);
        stubResults(campaign(), List.of(legacy, current), List.of(low, high, withheld, unavailable));

        var dimension = service.getCampaignResults(11L, creator).getDimensions().getFirst();

        assertEquals(2, dimension.getResponseCount());
        assertEquals(3.4, dimension.getAverageScore(), 1e-9);
        assertEquals(0.6, dimension.getAverageNormalizedScore(), 1e-9);
        assertEquals(0.4, dimension.getMinNormalizedScore());
        assertEquals(0.8, dimension.getMaxNormalizedScore());
        assertEquals(1, dimension.getWithheldResultCount());
        assertEquals(1, dimension.getUnavailableResultCount());
    }

    @Test
    void incompleteNormalizedDataDoesNotPublishStatisticsForOnlyPartOfTheIncludedCohort() {
        Assessment legacy = evaluatedAssessment(31L, 21L, "legacy@example.com", 2.6, "Managed");
        Assessment current = evaluatedAssessment(32L, 22L, "current@example.com", 4.2, "Measured");
        current.setElementResults(List.of(new AssessmentElementResult(
                "dimension", "people", null, null, null, null, "People", "computed", 0.8, 1, 100)));
        DimensionResult low = dimensionResult("people", "People", 2.6); low.setAssessment(legacy);
        low.setPercentageScore(Double.NaN);
        DimensionResult high = dimensionResult("people", "People", 4.2); high.setAssessment(current);
        stubResults(campaign(), List.of(legacy, current), List.of(low, high));

        var dimension = service.getCampaignResults(11L, creator).getDimensions().getFirst();

        assertEquals(2, dimension.getResponseCount());
        assertEquals(3.4, dimension.getAverageScore(), 1e-9);
        assertNull(dimension.getAverageNormalizedScore());
        assertNull(dimension.getMinNormalizedScore());
        assertNull(dimension.getMaxNormalizedScore());
    }

    @Test
    void computedDimensionsRemainIncludedWhenTheOverallScoreIsUnavailable() {
        Assessment assessment = evaluatedAssessment(31L, 21L, "person@example.com", 3, "Managed");
        assessment.setScoreState("unavailable");
        assessment.setElementResults(List.of(new AssessmentElementResult(
                "dimension", "people", null, null, null, null, "People", "computed", 0.6, 1, 100)));
        DimensionResult people = dimensionResult("people", "People", 3.4); people.setAssessment(assessment);
        stubResults(campaign(), List.of(assessment), List.of(people));

        var result = service.getCampaignResults(11L, creator);

        assertNull(result.getOverallAverage());
        assertEquals(1, result.getDimensions().getFirst().getResponseCount());
        assertEquals(0.6, result.getDimensions().getFirst().getAverageNormalizedScore());
        assertEquals(0.6, result.getParticipants().getFirst().getDimensions().getFirst().getNormalizedScore());
    }

    @ParameterizedTest
    @ValueSource(strings = {"withheld", "unavailable", "flagForReview"})
    void nonComputedDimensionsNeverExposeStaleNormalizedSnapshotsOrPercentages(String state) {
        Assessment assessment = evaluatedAssessment(31L, 21L, "person@example.com", 3, "Managed");
        assessment.setElementResults(List.of(new AssessmentElementResult(
                "dimension", "people", null, null, null, null, "People", "computed", 0.9, 1, 100)));
        DimensionResult people = dimensionResult("people", "People", 99); people.setAssessment(assessment);
        people.setScoreState(state); people.setPercentageScore(99.0);
        stubResults(campaign(), List.of(assessment), List.of(people));

        var result = service.getCampaignResults(11L, creator);

        assertEquals(0, result.getDimensions().getFirst().getResponseCount());
        assertNull(result.getDimensions().getFirst().getAverageNormalizedScore());
        assertNull(result.getParticipants().getFirst().getDimensions().getFirst().getScore());
        assertNull(result.getParticipants().getFirst().getDimensions().getFirst().getNormalizedScore());
    }

    @Test
    void dimensionTargetsScoresAndStatusesMatchCodesIgnoringCase() {
        Campaign campaign = campaign();
        campaign.setTargetProfile(new TargetProfile("p", "Profile", null,
                List.of(new Requirement("dimension", "PEOPLE", null, 0.7)), null));
        Assessment assessment = evaluatedAssessment(31L, 21L, "person@example.com", 2.6, "Managed");
        assessment.setElementResults(List.of(new AssessmentElementResult(
                "dimension", "People", null, null, null, null, "People", "computed", 0.4, 1, 100)));
        assessment.setTargetProfileComparison(new TargetProfileComparison("NOT_MET", null, "p", "Profile",
                List.of(new TargetProfileComparison.RequirementResult(
                        "dimension", "pEoPlE", null, "People", 0.7, 0.4, "NOT_MET", null))));
        DimensionResult people = dimensionResult("people", "People", 2.6); people.setAssessment(assessment);
        stubResults(campaign, List.of(assessment), List.of(people));

        var result = service.getCampaignResults(11L, creator);

        assertEquals("people", result.getDimensions().getFirst().getDimensionId());
        assertEquals(0.7, result.getDimensions().getFirst().getTargetNormalizedScore());
        assertEquals(0.4, result.getDimensions().getFirst().getAverageNormalizedScore());
        var cell = result.getParticipants().getFirst().getDimensions().getFirst();
        assertEquals("people", cell.getDimensionId());
        assertEquals(0.4, cell.getNormalizedScore());
        assertEquals("NOT_MET", cell.getTargetStatus());
    }

    private void stubResults(Campaign campaign, List<Assessment> assessments, List<DimensionResult> dimensions) {
        when(campaignRepository.findByIdAndCreatedById(11L, 7L)).thenReturn(Optional.of(campaign));
        when(assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(11L)).thenReturn(assessments);
        when(participantRepository.countByCampaignId(11L)).thenReturn((long) assessments.size());
        when(dimensionResultRepository.findByCampaignIdAndAssessmentStatus(11L, AssessmentStatus.COMPLETED))
                .thenReturn(dimensions);
    }

    @Test
    void aggregatesOnlyCompletedCampaignAssessments() {
        Campaign campaign = campaign();
        Assessment first = evaluatedAssessment(31L, 21L, "first@example.com", 3.0, "Managed");
        Assessment second = evaluatedAssessment(32L, 22L, "second@example.com", 5.0, "Optimised");
        Assessment pending = evaluatedAssessment(33L, 23L, "pending@example.com", 4.0, "Defined");
        pending.setStatus(AssessmentStatus.PENDING_REVIEW);
        when(campaignRepository.findByIdAndCreatedById(11L, 7L))
                .thenReturn(Optional.of(campaign));
        when(assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(11L))
                .thenReturn(List.of(first, pending, second));
        when(participantRepository.countByCampaignId(11L)).thenReturn(4L);
        when(dimensionResultRepository.findByCampaignIdAndAssessmentStatus(
                11L,
                AssessmentStatus.COMPLETED
        )).thenReturn(List.of(
                dimensionResult("people", "People", 2.0),
                dimensionResult("people", "People", 4.0)
        ));

        CampaignResultsResponse results = service.getCampaignResults(11L, creator);

        assertEquals(4L, results.getParticipantCount());
        assertEquals(3L, results.getSubmittedParticipantCount());
        assertEquals(2L, results.getEvaluatedParticipantCount());
        assertEquals(4.0, results.getOverallAverage());
        assertEquals(3.0, results.getDimensions().get(0).getAverageScore());
        assertEquals(2L, results.getDimensions().get(0).getResponseCount());
        assertEquals(2, results.getParticipants().size());
        assertEquals("first@example.com", results.getParticipants().get(0).getEmail());
        assertEquals(2, results.getMaturityLevels().size());
    }

    @Test
    void reportingKeepsReturnedWithheldUnavailableAndAssignmentDenominatorsSeparate() {
        Assessment computed = evaluatedAssessment(31L, 21L, "computed@example.com", 3.0, "Managed");
        Assessment withheld = evaluatedAssessment(32L, 22L, "withheld@example.com", 99.0, "Stale level"); withheld.setScoreState("withheld");
        Assessment unavailable = evaluatedAssessment(33L, 23L, "unavailable@example.com", 98.0, "Stale level"); unavailable.setScoreState("unavailable");
        Assessment pending = evaluatedAssessment(34L, 24L, "pending@example.com", 1.0, "Initial"); pending.setStatus(AssessmentStatus.PENDING_REVIEW);
        Assessment returned = evaluatedAssessment(35L, 25L, "returned@example.com", 1.0, "Initial"); returned.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        when(campaignRepository.findByIdAndCreatedById(11L,7L)).thenReturn(Optional.of(campaign()));
        when(assessmentRepository.findByCampaignIdOrderByCreatedAtDescIdDesc(11L)).thenReturn(List.of(computed,withheld,unavailable,pending,returned));
        when(participantRepository.countByCampaignId(11L)).thenReturn(5L);
        DimensionResult hidden = dimensionResult("people","People",99.0); hidden.setScoreState("withheld");
        DimensionResult missing = dimensionResult("people","People",0.0); missing.setAverageScore(null);
        when(dimensionResultRepository.findByCampaignIdAndAssessmentStatus(11L,AssessmentStatus.COMPLETED)).thenReturn(List.of(dimensionResult("people","People",2.0),dimensionResult("people","People",4.0),hidden,missing));
        var result=service.getCampaignResults(11L,creator);
        assertEquals(5,result.getRequestedAssignmentCount());assertEquals(4,result.getSubmittedAssessmentCount());assertEquals(1,result.getReturnedAssessmentCount());assertEquals(3,result.getCompletedAssessmentCount());assertEquals(0.6,result.getCompletionRate());
        assertEquals(1,result.getIncludedResultCount());assertEquals(1,result.getWithheldResultCount());assertEquals(1,result.getUnavailableResultCount());assertEquals(3.0,result.getOverallAverage());
        assertEquals(3.0,result.getDimensions().getFirst().getAverageScore());assertEquals(2,result.getDimensions().getFirst().getResponseCount());assertEquals(1,result.getDimensions().getFirst().getWithheldResultCount());assertEquals(1,result.getDimensions().getFirst().getUnavailableResultCount());
        assertTrue(result.getMaturityLevels().stream().noneMatch(r->"Stale level".equals(r.getMaturityLevel())));
        assertTrue(result.getParticipants().stream().filter(r->!"computed".equals(r.getScoreState())).allMatch(r->r.getOverallScore()==null));
    }

    @Test
    void deletesCreatorOwnedCampaignWithoutAssessmentHistory() {
        Campaign campaign = campaign();
        when(campaignRepository.findByIdAndCreatedById(11L, 7L))
                .thenReturn(Optional.of(campaign));
        when(assessmentRepository.existsByCampaignId(11L)).thenReturn(false);

        service.deleteCampaign(11L, creator);

        verify(campaignRepository).delete(campaign);
    }

    @Test
    void deleteCampaignIsScopedToTheAuthenticatedCreator() {
        when(campaignRepository.findByIdAndCreatedById(44L, 7L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.deleteCampaign(44L, creator)
        );
        verify(assessmentRepository, never()).existsByCampaignId(44L);
        verify(campaignRepository, never()).delete(any(Campaign.class));
    }

    @Test
    void rejectsDeletingCampaignWithAssessmentHistory() {
        Campaign campaign = campaign();
        when(campaignRepository.findByIdAndCreatedById(11L, 7L))
                .thenReturn(Optional.of(campaign));
        when(assessmentRepository.existsByCampaignId(11L)).thenReturn(true);

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> service.deleteCampaign(11L, creator)
        );

        assertEquals("CAMPAIGN_HAS_ASSESSMENTS", exception.getErrorCode());
        verify(campaignRepository, never()).delete(any(Campaign.class));
    }

    @Test
    void invitationLinkUsesCampaignId() {
        Campaign campaign = campaign();
        CampaignParticipant participant = new CampaignParticipant();
        participant.setId(21L);
        participant.setCampaign(campaign);
        participant.setEmail("person@example.com");
        when(participantRepository.findByIdAndCampaignIdAndCampaignCreatedById(
                21L,
                11L,
                7L
        )).thenReturn(Optional.of(participant));

        CampaignInvitationResponse invitation =
                service.reissueInvitation(11L, 21L, creator);

        assertEquals(21L, invitation.getParticipantId());
        assertEquals(11L, invitation.getCampaignId());
        verify(participantRepository).save(participant);
    }

    private CreateCampaignRequest request(List<String> participantEmails) {
        CreateCampaignRequest request = new CreateCampaignRequest();
        request.setName("  Quarterly review  ");
        request.setEndsAt(Instant.now().plusSeconds(86_400));
        request.setMaturityModelId(9L);
        request.setParticipantEmails(participantEmails);
        return request;
    }

    private Campaign campaign() {
        Campaign campaign = new Campaign();
        campaign.setId(11L);
        campaign.setName("Quarterly review");
        campaign.setEndsAt(Instant.now().plusSeconds(86_400));
        campaign.setMaturityModel(model);
        campaign.setCreatedBy(creator);
        campaign.setCreatedAt(Instant.parse("2026-07-26T10:00:00Z"));
        return campaign;
    }

    private Assessment evaluatedAssessment(
            Long assessmentId,
            Long participantId,
            String email,
            double score,
            String level
    ) {
        CampaignParticipant participant = new CampaignParticipant();
        participant.setId(participantId);
        participant.setEmail(email);
        Assessment assessment = new Assessment();
        assessment.setId(assessmentId);
        assessment.setCampaignParticipant(participant);
        assessment.setStatus(AssessmentStatus.COMPLETED);
        assessment.setOverallAverage(score);
        assessment.setOverallMaturityLevel(level);
        return assessment;
    }

    private DimensionResult dimensionResult(String id, String name, double score) {
        DimensionResult result = new DimensionResult();
        result.setDimensionId(id);
        result.setDimensionName(name);
        result.setAverageScore(score);
        return result;
    }
}
