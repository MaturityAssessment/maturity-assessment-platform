package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit;
import com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule;
import com.master_thesis.maturity_assessment.assessments.dto.AssessmentRequest;
import com.master_thesis.maturity_assessment.assessments.dto.AssessmentResponse;
import com.master_thesis.maturity_assessment.assessments.dto.ManualEvaluationRequest;
import com.master_thesis.maturity_assessment.assessments.dto.QuestionEvaluationRequest;
import com.master_thesis.maturity_assessment.assessments.dto.QuestionResponseRequest;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.models.Evidence;
import com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluation;
import com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluationStatus;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.repository.DimensionResultRepository;
import com.master_thesis.maturity_assessment.assessments.repository.EvidenceRepository;
import com.master_thesis.maturity_assessment.assessments.repository.QuestionEvaluationRepository;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.maturity_models.models.Dimension;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityLevel;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.maturity_models.services.MaturityScoringService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AssessmentServiceLifecycleTest {

    private static final long USER_ID = 7L;
    private static final long MODEL_ID = 11L;
    private static final long ASSESSMENT_ID = 23L;

    @Mock
    private AssessmentRepository assessmentRepository;

    @Mock
    private DimensionResultRepository dimensionResultRepository;

    @Mock
    private MaturityModelRepository maturityModelRepository;

    @Mock
    private EvidenceRepository evidenceRepository;

    @Mock
    private QuestionEvaluationRepository questionEvaluationRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private com.master_thesis.maturity_assessment.assessments.repository.AssessmentLogRepository auditLogs;

    private final com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess access = org.mockito.Mockito.mock(com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess.class);
    private AssessmentService assessmentService;
    private User user;

    @BeforeEach
    void setUp() {
        assessmentService = new AssessmentService(
                assessmentRepository,
                dimensionResultRepository,
                maturityModelRepository,
                evidenceRepository,
                questionEvaluationRepository,
                userRepository,
                new MaturityScoringService(),
                new ObjectMapper(),
                org.mockito.Mockito.mock(EvidenceLifecycleService.class),
                new AssessmentAuditService(auditLogs,
                        org.mockito.Mockito.mock(com.master_thesis.maturity_assessment.maturity_models.repository.QuestionRepository.class),
                        new ObjectMapper()),
                access
        );

        user = new User();
        user.setId(USER_ID);
        var organization = new com.master_thesis.maturity_assessment.organizations.Organization(); organization.setId(1L);
        user.setOrganization(organization); user.setOrganizationAccess(com.master_thesis.maturity_assessment.organizations.OrganizationAccess.ACTIVE);

        org.springframework.test.util.ReflectionTestUtils.setField(assessmentService,"availability", new com.master_thesis.maturity_assessment.assessments.shared.AssessmentAvailabilityPolicy());
        org.springframework.test.util.ReflectionTestUtils.setField(assessmentService,"collaborationGrants", org.mockito.Mockito.mock(com.master_thesis.maturity_assessment.assessments.shared.CollaborationGrantRepository.class));
        lenient().when(access.lockActor(any())).thenAnswer(i -> i.getArgument(0));
        lenient().when(access.lockForMutation(any(),any())).thenAnswer(i -> assessmentRepository.findByIdForUpdate(i.getArgument(0))
            .or(() -> assessmentRepository.findById(i.getArgument(0))).orElseThrow(() -> new com.master_thesis.maturity_assessment.config.ResourceNotFoundException("Assessment not found")));
        lenient().doAnswer(i -> {
            Assessment a=i.getArgument(0); User viewer=i.getArgument(1);
            if (a.getAssessedOrganization() == null || viewer.getOrganization() == null || !a.getAssessedOrganization().getId().equals(viewer.getOrganization().getId())) {
                if (viewer.getRole() != com.master_thesis.maturity_assessment.auth.models.UserRole.ADMIN && viewer.getRole() != com.master_thesis.maturity_assessment.auth.models.UserRole.CURATOR)
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Access denied");
            }
            return null;
        }).when(access).requireRead(any(),any());
        lenient().when(access.canRead(any(),any())).thenAnswer(i -> {
            Assessment a=i.getArgument(0); User viewer=i.getArgument(1);
            return a.getAssessedOrganization()!=null && viewer.getOrganization()!=null && a.getAssessedOrganization().getId().equals(viewer.getOrganization().getId());
        });
        lenient().when(assessmentRepository.save(any(Assessment.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        lenient().when(assessmentRepository.saveAndFlush(any(Assessment.class)))
                .thenAnswer(invocation -> {
                    Assessment assessment = invocation.getArgument(0);
                    if (assessment.getId() == null) {
                        assessment.setId(ASSESSMENT_ID);
                    }
                    return assessment;
                });
        lenient().when(userRepository.findByIdForUpdate(USER_ID))
                .thenReturn(Optional.of(user));
        lenient().when(assessmentRepository.findByIdWithUser(any())).thenAnswer(i -> assessmentRepository.findById(i.getArgument(0)));
        lenient().when(evidenceRepository.findByAssessmentIdOrderByIdAsc(any()))
                .thenReturn(List.of());
        lenient().when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(any()))
                .thenReturn(List.of());
    }

    @Test
    void auditCapturesAnswerBeforeManagedRowIsOverwrittenAndSkipsRepeatedAutosave() {
        Assessment draft = draftAssessment();
        draft.setReferenceDate(java.time.LocalDate.now(java.time.ZoneOffset.UTC));
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(manualModelWithOpenQuestion()));
        QuestionEvaluation row = questionRow(draft, "D1_M1_101_1001", 1, null);
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(row));
        assessmentService.saveDraft(ASSESSMENT_ID, request(Map.of("D1_M1_101_1001", 2)), user);
        verify(auditLogs).save(argThat(log -> "ANSWER_CHANGED".equals(log.getAction())
                && log.getActorUserId().equals(USER_ID)
                && log.getBeforeValue().get("response").asInt() == 1
                && log.getAfterValue().get("response").asInt() == 2));
        org.mockito.Mockito.clearInvocations(auditLogs);
        assessmentService.saveDraft(ASSESSMENT_ID, request(Map.of("D1_M1_101_1001", 2)), user);
        org.mockito.Mockito.verifyNoInteractions(auditLogs);
    }

    @Test
    void ordinaryLogsRejectUnrelatedOrganizations() {
        user.setRole(com.master_thesis.maturity_assessment.auth.models.UserRole.USER);
        Assessment other = draftAssessment();
        var otherOrg = new com.master_thesis.maturity_assessment.organizations.Organization(); otherOrg.setId(99L);
        other.setAssessedOrganization(otherOrg);
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(other));
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(ResponseStatusException.class,
                () -> assessmentService.getLogs(ASSESSMENT_ID, user, 0)).getStatusCode());
        org.mockito.Mockito.verifyNoInteractions(auditLogs);
    }

    @Test
    void evidenceValidityRetainsOptionIdentityWhenTestingQuestionActivation() {
        var parent = new Question(); parent.setId(1L); parent.setType("multiple_choice");
        parent.setChoiceOptions("[{\"id\":\"A\",\"label\":\"First\",\"score\":1},{\"id\":\"B\",\"label\":\"Second\",\"score\":1}]");
        var child = new Question(); child.setId(2L); child.setDependsOnQuestion(parent);
        var condition = new com.master_thesis.maturity_assessment.maturity_models.dto.DependencyCondition();
        condition.setType("multiple_choice"); condition.setOptionIds(List.of("B")); child.setDependencyCondition(condition);
        var answer = new com.master_thesis.maturity_assessment.assessments.dto.QuestionEvaluationResponse();
        answer.setQuestionId(1L); answer.setResponse(1); answer.setChoiceIndex(1);
        var response = new AssessmentResponse(); response.setQuestionEvaluations(Map.of("D_M_1_1", answer));
        var lifecycle = (EvidenceLifecycleService) org.springframework.test.util.ReflectionTestUtils.getField(assessmentService, "evidenceLifecycleService");
        org.mockito.Mockito.doAnswer(invocation -> {
            java.util.function.BiPredicate<Question, AssessmentResponse> active = invocation.getArgument(1);
            assertTrue(active.test(child, response));
            return null;
        }).when(lifecycle).enrich(any(), any());
        assessmentService.refreshEvidenceValidity(response);
        verify(assessmentRepository, org.mockito.Mockito.never()).save(any());
    }

    @Test
    void submittingSavedDraftForManualModelMovesItToPendingReview() {
        MaturityModel model = model(false);
        Assessment draft = draftAssessment();
        AssessmentRequest request = request(Map.of());

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request, user);

        assertEquals(ASSESSMENT_ID, response.getId());
        assertEquals("PENDING_REVIEW", response.getStatus());
        assertFalse(response.getIsCompleted());
        assertEquals(AssessmentStatus.PENDING_REVIEW, draft.getStatus());
        assertFalse(draft.getIsCompleted());
    }

    @Test
    void legacyResponsesPayloadIsRejected() {
        assertThrows(
                Exception.class,
                () -> new ObjectMapper().readValue(
                        """
                        {
                          "maturityModelId": 11,
                          "responses": {"D1_M1_101_1001": 1}
                        }
                        """,
                        AssessmentRequest.class
                )
        );
    }

    @Test
    void submittingSavedDraftForAutoEvaluatedModelCompletesIt() {
        MaturityModel model = model(true);
        Assessment draft = draftAssessment();
        AssessmentRequest request = request(Map.of());

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request, user);

        assertEquals("COMPLETED", response.getStatus());
        assertTrue(response.getIsCompleted());
        assertEquals(AssessmentStatus.COMPLETED, draft.getStatus());
        assertTrue(draft.getIsCompleted());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.EnumSource(AggregationRule.class)
    void hiddenModulesDoNotAffectAggregationGatingMappingOrRequiredAnswers(AggregationRule aggregation) {
        MaturityModel model = hierarchicalAggregationModel();
        Dimension dimension = model.getDimensions().getFirst();
        dimension.setAggregationRule(aggregation);
        dimension.getModules().get(1).setVisible(false);
        model.getDimensions().get(1).getModules().getFirst().setVisible(false);
        dimension.getModules().get(1).getPractices().getFirst().getQuestions().getFirst().setRequired(true);
        dimension.setMinimumIncludedCount(100.0);
        dimension.setMinimumCoverage(100.0);
        Assessment draft = draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request(Map.of(
                "D1_M1_101_1001", 5, "D1_M1_101_1002", 2, "D1_M1_102_1003", 4)), user);

        assertEquals(1, response.getDimensionResults().size());
        assertEquals("D1", response.getDimensionResults().getFirst().getDimensionId());
        assertEquals(75.0, response.getDimensionResults().getFirst().getPercentageScore());
        assertEquals(4, response.getDimensionResults().getFirst().getMaturityLevelNumber());
        assertEquals(3, response.getDimensionResults().getFirst().getTotalQuestions());
        assertEquals(4.0, response.getOverallAverage());
        assertEquals("COMPLETED", response.getStatus());
        assertEquals(100.0, response.getDimensionResults().getFirst().getIncludedCount());
        assertEquals(100.0, response.getDimensionResults().getFirst().getCoverage());

    }

    @Test
    void modulePrerequisitesRequireAnswersAndEvidenceWithoutAQualifyingScore() {
        MaturityModel model = prerequisiteModel();
        var first = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        first.setRequiresEvidence(true);
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var incoming = request(Map.of("D1_M1_101_1001", 1, "D1_M2_102_1002", 1, "D1_M3_103_1003", 1));
        var response = new AssessmentResponse();
        response.setId(ASSESSMENT_ID);
        response.setEvidence(List.of());
        var error = assertThrows(IllegalOperationException.class,
                () -> assessmentService.validateModulePrerequisiteAccess(incoming, response, null, true));
        assertEquals("MODULE_PREREQUISITES_INCOMPLETE", error.getErrorCode());
        response.setEvidence(List.of(com.master_thesis.maturity_assessment.assessments.dto.EvidenceDTO.builder()
                .id(1L).practiceId(101L).build()));
        assessmentService.validateModulePrerequisiteAccess(incoming, response, null, true);
    }

    @Test
    void modulePrerequisitesRequireEveryNamedEvidenceIndicator() {
        var model = prerequisiteModel();
        var first = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        first.setRequiresEvidence(true);
        first.setEvidenceRequirements(List.of(
                new com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement("report", "Report", "", true,
                        com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement.Format.FILE_OR_URL),
                new com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement("policy", "Policy", "", true,
                        com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement.Format.FILE_OR_URL)));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var incoming = request(Map.of("D1_M1_101_1001", 1, "D1_M2_102_1002", 1, "D1_M3_103_1003", 1));
        var response = new AssessmentResponse(); response.setId(ASSESSMENT_ID);
        var report = com.master_thesis.maturity_assessment.assessments.dto.EvidenceDTO.builder()
                .id(1L).practiceId(101L).requirementCode("report").build();
        response.setEvidence(List.of(report));
        assertThrows(IllegalOperationException.class,
                () -> assessmentService.validateModulePrerequisiteAccess(incoming, response, null, true));
        var policy = com.master_thesis.maturity_assessment.assessments.dto.EvidenceDTO.builder()
                .id(2L).practiceId(101L).requirementCode("policy").build();
        response.setEvidence(List.of(report, policy));
        assessmentService.validateModulePrerequisiteAccess(incoming, response, null, true);
    }

    @Test
    void incompletePrerequisitesAllowEmptyDraftsButRejectNewDownstreamAnswers() {
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(prerequisiteModel()));
        var response = new AssessmentResponse();
        response.setId(ASSESSMENT_ID);
        response.setEvidence(List.of());
        assessmentService.validateModulePrerequisiteAccess(request(Map.of()), response, null, false);
        var error = assertThrows(IllegalOperationException.class, () -> assessmentService.validateModulePrerequisiteAccess(
                request(Map.of("D1_M2_102_1002", 3)), response, null, false));
        assertEquals("MODULE_PREREQUISITES_INCOMPLETE", error.getErrorCode());
        assertThrows(IllegalOperationException.class, () -> assessmentService.validateModulePrerequisiteAccess(
                request(Map.of("D1_M1_101_1001", 3, "D1_M3_103_1003", 3)), response, null, false));
    }

    @Test
    void relockingPreservesDownstreamAnswersButRejectsEditingAndSubmissionUntilRestored() {
        MaturityModel model = prerequisiteModel();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var draft = draftAssessment();
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(draft));
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(
                questionRow(draft, "D1_M1_101_1001", 3, 3),
                questionRow(draft, "D1_M2_102_1002", 3, 3),
                questionRow(draft, "D1_M3_103_1003", 3, 3)));
        var original = request(Map.of("D1_M1_101_1001", 3, "D1_M2_102_1002", 3, "D1_M3_103_1003", 3));
        var snapshot = assessmentService.capturePrerequisiteSnapshot(original, ASSESSMENT_ID, user, null);
        var relocked = request(Map.of("D1_M2_102_1002", 3, "D1_M3_103_1003", 3));
        var response = new AssessmentResponse();
        response.setId(ASSESSMENT_ID);
        response.setEvidence(List.of());
        assessmentService.validateModulePrerequisiteAccess(relocked, response, snapshot, false);
        assertThrows(IllegalOperationException.class,
                () -> assessmentService.validateModulePrerequisiteAccess(relocked, response, snapshot, true));
        assertThrows(IllegalOperationException.class,
                () -> assessmentService.validateModulePrerequisiteAccess(
                        request(Map.of("D1_M2_102_1002", 4, "D1_M3_103_1003", 3)), response, snapshot, false));
        assessmentService.validateModulePrerequisiteAccess(original, response, snapshot, true);
    }

    @Test
    void retainedAnswersSurviveJsonNumberAndBooleanRepresentationsWhileRelocked() {
        MaturityModel model = prerequisiteModel();
        model.getDimensions().getFirst().getModules().get(2).getPractices().getFirst().getQuestions().getFirst().setType("boolean");
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var draft = draftAssessment();
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(draft));
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(
                questionRow(draft, "D1_M2_102_1002", 3.0, 3),
                questionRow(draft, "D1_M3_103_1003", true, 1)));
        var incoming = request(Map.of("D1_M2_102_1002", 3, "D1_M3_103_1003", 1));
        var snapshot = assessmentService.capturePrerequisiteSnapshot(incoming, ASSESSMENT_ID, user, null);
        var response = new AssessmentResponse(); response.setId(ASSESSMENT_ID); response.setEvidence(List.of());
        assessmentService.validateModulePrerequisiteAccess(incoming, response, snapshot, false);
    }

    @Test
    void lockedModulesCannotReceiveNewEvidenceThroughDraftSaving() {
        MaturityModel model = prerequisiteModel();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        Evidence added = new Evidence();
        added.setId(90L);
        added.setPractice(model.getDimensions().getFirst().getModules().get(1).getPractices().getFirst());
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(added));
        var response = new AssessmentResponse();
        response.setId(ASSESSMENT_ID);
        response.setEvidence(List.of(com.master_thesis.maturity_assessment.assessments.dto.EvidenceDTO.builder()
                .id(90L).practiceId(102L).build()));
        assertThrows(IllegalOperationException.class,
                () -> assessmentService.validateModulePrerequisiteAccess(request(Map.of()), response, null, false));
    }

    @Test
    void standaloneEvidenceAccessUsesPersistedPrerequisiteCompletion() {
        MaturityModel model = prerequisiteModel();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var target = model.getDimensions().getFirst().getModules().get(1).getPractices().getFirst();
        var draft = draftAssessment();
        assertThrows(IllegalOperationException.class,
                () -> assessmentService.requireModuleUnlockedForEvidence(draft, target));
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of(questionRow(draft, "D1_M1_101_1001", 1, 1)));
        assessmentService.requireModuleUnlockedForEvidence(draft, target);
    }

    private MaturityModel prerequisiteModel() {
        Question first = question(1001L); first.setRequired(true);
        Question second = question(1002L); second.setRequired(true);
        Question third = question(1003L); third.setRequired(true);
        Module a = module("M1", practice(101L, "P1", first));
        Module b = module("M2", practice(102L, "P2", second));
        Module c = module("M3", practice(103L, "P3", third));
        b.setPrerequisiteModuleCodes(List.of("m1"));
        c.setPrerequisiteModuleCodes(List.of("M2"));
        MaturityModel model = model(true);
        Dimension dimension = dimension("D1", a, b, c);
        dimension.setMaturityModel(model);
        model.setDimensions(List.of(dimension));
        return model;
    }

    @Test
    void hiddenModuleAnswersCannotBeSubmittedDirectly() {
        MaturityModel model = booleanScoringModel();
        model.getDimensions().getFirst().getModules().getFirst().setVisible(false);
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> assessmentService.createAssessment(request(Map.of("D1_M1_101_1001", true)), user));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void configuredRulesAggregateScoresThroughEveryHierarchyLevel() {
        MaturityModel model = hierarchicalAggregationModel();
        Assessment draft = draftAssessment();
        Map<String, Object> responses = Map.of(
                "D1_M1_101_1001", 5,
                "D1_M1_101_1002", 2,
                "D1_M1_102_1003", 4,
                "D1_M2_103_1004", 3,
                "D2_M3_104_1005", 5
        );

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request(responses), user);

        assertEquals(2, response.getDimensionResults().size());
        assertEquals(3.0, response.getDimensionResults().get(0).getAverageScore());
        assertEquals(5.0, response.getDimensionResults().get(1).getAverageScore());
        assertEquals(5.0, response.getOverallAverage());
        assertEquals("Level 5", response.getOverallMaturityLevel());
    }

    @Test
    void booleanAnswersStayNormalizedUntilDimensionAndOverallProjection() {
        MaturityModel model = booleanScoringModel();
        Assessment draft = draftAssessment();
        Map<String, Object> responses = Map.of(
                "D1_M1_101_1001", true,
                "D1_M1_101_1002", true
        );

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request(responses), user);

        assertEquals(1, response.getDimensionResults().size());
        assertEquals(3.0, response.getDimensionResults().getFirst().getAverageScore());
        assertEquals(50.0, response.getDimensionResults().getFirst().getPercentageScore());
        assertEquals("Level 3", response.getDimensionResults().getFirst().getMaturityLevel());
        assertEquals(3.0, response.getOverallAverage());
        assertEquals(50.0, response.getOverallPercentageScore());
        assertEquals("Level 3", response.getOverallMaturityLevel());
    }



    @Test
    void booleanScoresRetainLegacyMeaningWhenMixedWithUnnormalizedFormats() {
        MaturityModel model = booleanScoringModel();
        model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst()
                .getQuestions().get(1).setType("likert");
        Assessment draft = draftAssessment();
        Map<String, Object> responses = Map.of(
                "D1_M1_101_1001", true,
                "D1_M1_101_1002", 5
        );

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request(responses), user);

        assertEquals(5.0, response.getDimensionResults().getFirst().getAverageScore());
        assertEquals(5.0, response.getOverallAverage());
    }

    @Test
    void scaleAnswersNormalizeByPointCountAndConfiguredDirection() {
        MaturityModel model = booleanScoringModel();
        List<Question> questions = model.getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getQuestions();
        questions.forEach(question -> {
            question.setType("likert");
            question.setScalePointCount(5);
        });
        questions.get(0).setScaleHighPointIsMaximum(true);
        questions.get(1).setScaleHighPointIsMaximum(false);
        Assessment draft = draftAssessment();

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request(Map.of(
                "D1_M1_101_1001", 3,
                "D1_M1_101_1002", 2
        )), user);

        assertEquals(3.5, response.getDimensionResults().getFirst().getAverageScore());
        assertEquals(63.0, response.getDimensionResults().getFirst().getPercentageScore());
        assertEquals(4, response.getDimensionResults().getFirst().getMaturityLevelNumber());
        assertEquals(4.0, response.getOverallAverage());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            Set<Double> scores = new java.util.HashSet<>();
            items.forEach(item -> scores.add(item.getInitialScore()));
            return scores.equals(Set.of(0.5, 0.75));
        }));
    }

    @Test
    void singleChoicePersistsDistinctEqualScoreOptions() {
        MaturityModel model = booleanScoringModel();
        model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst()
                .getQuestions().forEach(question -> {
                    question.setType("multiple_choice");
                    question.setChoiceOptions("[{\"label\":\"Yes\",\"score\":1},{\"label\":\"No\",\"score\":0},{\"label\":\"Not Applicable\",\"score\":1}]");
                });
        Assessment draft = draftAssessment();
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        AssessmentRequest request = request(Map.of("D1_M1_101_1001", 1, "D1_M1_101_1002", 1));
        request.getQuestionResponses().get("D1_M1_101_1001").setChoiceIndex(0);
        request.getQuestionResponses().get("D1_M1_101_1002").setChoiceIndex(2);

        assessmentService.saveDraft(ASSESSMENT_ID, request, user);

        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            Set<Integer> indexes = new java.util.HashSet<>();
            items.forEach(item -> {
                assertEquals(1, item.getResponse().asInt());
                indexes.add(item.getChoiceIndex());
            });
            return indexes.equals(Set.of(0, 2));
        }));
    }

    @Test
    void singleChoiceRejectsIndexWithDifferentScoreOrOutOfRange() {
        MaturityModel model = booleanScoringModel();
        model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst()
                .getQuestions().forEach(question -> {
                    question.setType("multiple_choice");
                    question.setChoiceOptions("[{\"label\":\"Yes\",\"score\":1},{\"label\":\"No\",\"score\":0}]");
                });
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(draftAssessment()));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        for (int index : List.of(-1, 1, 2)) {
            AssessmentRequest request = request(Map.of("D1_M1_101_1001", 1));
            request.getQuestionResponses().get("D1_M1_101_1001").setChoiceIndex(index);
            ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                    () -> assessmentService.saveDraft(ASSESSMENT_ID, request, user));
            assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        }
    }

    @Test
    void multipleChoiceUsesConfiguredNormalizedScoresUntilDimensionProjection() {
        MaturityModel model = booleanScoringModel();
        List<Question> questions = model.getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getQuestions();
        questions.forEach(question -> {
            question.setType("multiple_choice");
            question.setChoiceOptions("""
                    [{"label":"Developing","score":0.25},{"label":"Established","score":0.75}]
                    """);
        });
        Assessment draft = draftAssessment();

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request(Map.of(
                "D1_M1_101_1001", 0.25,
                "D1_M1_101_1002", 0.75
        )), user);

        assertEquals(3.0, response.getDimensionResults().getFirst().getAverageScore());
        assertEquals(50.0, response.getDimensionResults().getFirst().getPercentageScore());
        assertEquals(3.0, response.getOverallAverage());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            Set<Double> scores = new java.util.HashSet<>();
            items.forEach(item -> scores.add(item.getInitialScore()));
            return scores.equals(Set.of(0.25, 0.75));
        }));
    }

    @Test
    void multipleSelectionPersistsIndexesAndNormalizesCumulativeValues() {
        MaturityModel model = booleanScoringModel();
        List<Question> questions = model.getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getQuestions();
        questions.forEach(question -> {
            question.setType("multiple_selection");
            question.setSelectionOptions("""
                    [{"label":"Policy","rawValue":2},{"label":"Training","rawValue":3},{"label":"Audit","rawValue":5}]
                    """);
        });
        Assessment draft = draftAssessment();

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(request(Map.of(
                "D1_M1_101_1001", List.of(0, 1),
                "D1_M1_101_1002", List.of(2)
        )), user);

        assertEquals(3.0, response.getDimensionResults().getFirst().getAverageScore());
        assertEquals(50.0, response.getDimensionResults().getFirst().getPercentageScore());
        assertEquals(3.0, response.getOverallAverage());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            Set<Double> scores = new java.util.HashSet<>();
            items.forEach(item -> scores.add(item.getInitialScore()));
            return scores.equals(Set.of(0.5));
        }));
    }

    @Test
    void ordinaryAssessmentRoutesReadOrganizationCampaignButRequireCampaignSaveWorkflow() {
        user.setRole(com.master_thesis.maturity_assessment.auth.models.UserRole.USER);
        Assessment assessment = draftAssessment();
        assessment.setCampaign(new Campaign());
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        assertEquals(ASSESSMENT_ID, assessmentService.getAssessmentById(ASSESSMENT_ID, user).getId());
        assertThrows(ResponseStatusException.class, () -> assessmentService.saveDraft(ASSESSMENT_ID, request(Map.of()), user));
    }

    @Test
    void campaignParticipantLazilyCreatesAndSubmitsOneOwnedAssessment() {
        MaturityModel model = model(true);
        Campaign campaign = new Campaign();
        campaign.setId(41L);
        campaign.setEndsAt(java.time.Instant.now().plusSeconds(3600));
        campaign.setMaturityModel(model);
        CampaignParticipant participant = new CampaignParticipant();
        participant.setId(51L);
        participant.setUser(user);
        participant.setCampaign(campaign);
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID))
                .thenReturn(List.of());

        AssessmentResponse opened =
                assessmentService.ensureCampaignAssessment(participant);

        Assessment created = participant.getAssessment();
        assertEquals(ASSESSMENT_ID, opened.getId());
        assertEquals(AssessmentStatus.DRAFT, created.getStatus());
        assertEquals(user, created.getUser());
        assertEquals(campaign, created.getCampaign());
        assertEquals(participant, created.getCampaignParticipant());

        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(created));
        when(maturityModelRepository.findById(MODEL_ID))
                .thenReturn(Optional.of(model));

        AssessmentResponse submitted = assessmentService.submitCampaignAssessment(
                request(Map.of()),
                participant
        );

        assertEquals("COMPLETED", submitted.getStatus());
        assertTrue(submitted.getIsCompleted());
        assertEquals(user, created.getUser());
        assertEquals(campaign, created.getCampaign());
        verify(assessmentRepository, times(1)).saveAndFlush(created);
    }

    @Test
    void exactSubmissionReusesDraftAndRejectsLostResponseRetry() {
        MaturityModel model = model(true);
        Assessment draft = draftAssessment();
        AssessmentRequest request = request(Map.of());

        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.submitDraft(
                ASSESSMENT_ID,
                request,
                user
        );

        assertEquals(ASSESSMENT_ID, response.getId());
        assertEquals("COMPLETED", response.getStatus());
        ResponseStatusException retry = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.submitDraft(ASSESSMENT_ID, request, user),
                "A retry must reject the row after its DRAFT transition."
        );
        assertEquals(HttpStatus.CONFLICT, retry.getStatusCode());
        verify(assessmentRepository, times(1)).save(draft);
        verify(assessmentRepository, never())
                .findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(any(), any(), any());
    }

    @Test
    void exactSubmissionRejectsMismatchedModelBeforeEvaluation() {
        AssessmentRequest mismatchedRequest = request(Map.of());
        mismatchedRequest.setMaturityModelId(99L);
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draftAssessment()));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.submitDraft(
                        ASSESSMENT_ID,
                        mismatchedRequest,
                        user
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verify(maturityModelRepository, never()).findById(any());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void submittingAssessmentRejectsMissingRequiredResponse() {
        MaturityModel model = autoModelWithRequiredBooleanDependency();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> assessmentService.createAssessment(request(Map.of()), user)
        );

        assertEquals("REQUIRED_QUESTIONS_UNANSWERED", exception.getErrorCode());
        assertEquals("1 required question(s) still need an answer.", exception.getMessage());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void negativeParentResponseSatisfiesRequirementAndHidesRequiredDependent() {
        String parentKey = "D1_M1_101_1001";
        MaturityModel model = autoModelWithRequiredBooleanDependency();
        Assessment draft = draftAssessment();

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(
                request(Map.of(parentKey, 0)),
                user
        );

        assertEquals("COMPLETED", response.getStatus());
        assertTrue(response.getIsCompleted());
    }

    @Test
    void affirmativeParentResponseMakesRequiredDependentMandatory() {
        String parentKey = "D1_M1_101_1001";
        MaturityModel model = autoModelWithRequiredBooleanDependency();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> assessmentService.createAssessment(
                        request(Map.of(parentKey, 1)),
                        user
                )
        );

        assertEquals("REQUIRED_QUESTIONS_UNANSWERED", exception.getErrorCode());
        assertEquals("1 required question(s) still need an answer.", exception.getMessage());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void selectedChoiceIdentityControlsRequiredDependenciesEvenWithEqualScores() throws Exception {
        MaturityModel model = autoModelWithRequiredBooleanDependency();
        var questions = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions();
        Question parent = questions.getFirst(); parent.setType("multiple_choice");
        parent.setChoiceOptions("[{\"id\":\"a\",\"label\":\"A\",\"score\":0.5},{\"id\":\"b\",\"label\":\"B\",\"score\":0.5}]");
        var condition = new com.master_thesis.maturity_assessment.maturity_models.dto.DependencyCondition();
        condition.setType("multiple_choice"); condition.setOptionIds(List.of("b"));
        questions.getLast().setDependencyCondition(condition);
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        AssessmentRequest incoming = request(Map.of("D1_M1_101_1001", 0.5));
        incoming.getQuestionResponses().get("D1_M1_101_1001").setChoiceIndex(1);
        assertThrows(IllegalOperationException.class, () -> assessmentService.createAssessment(incoming, user));
        incoming.getQuestionResponses().get("D1_M1_101_1001").setChoiceIndex(0);
        Assessment draft = draftAssessment();
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        assertEquals("COMPLETED", assessmentService.createAssessment(incoming, user).getStatus());
    }

    @Test
    void scaleDependencyMatchesRawPointAndDiscardsInactiveChildResponses() {
        MaturityModel model = autoModelWithRequiredBooleanDependency();
        var questions = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions();
        questions.getFirst().setType("likert"); questions.getFirst().setScaleHighPointIsMaximum(false);
        var condition = new com.master_thesis.maturity_assessment.maturity_models.dto.DependencyCondition();
        condition.setType("likert"); condition.setPoints(List.of(3, 4)); questions.getLast().setDependencyCondition(condition);
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        assertThrows(IllegalOperationException.class, () -> assessmentService.createAssessment(request(Map.of("D1_M1_101_1001", 3)), user));
        Assessment draft = draftAssessment();
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        var result = assessmentService.createAssessment(request(Map.of("D1_M1_101_1001", 1, "D1_M1_101_1002", 1)), user);
        assertEquals("COMPLETED", result.getStatus());
        org.mockito.ArgumentCaptor<List<QuestionEvaluation>> saved = org.mockito.ArgumentCaptor.forClass(List.class);
        verify(questionEvaluationRepository).saveAll(saved.capture());
        assertEquals(List.of(1001L), saved.getValue().stream().map(QuestionEvaluation::getQuestionId).toList());
    }

    @Test
    void hiddenIntermediateResponseDoesNotMakeNestedRequiredDependentVisible() {
        String rootKey = "D1_M1_101_1001";
        String intermediateKey = "D1_M1_101_1002";
        MaturityModel model = autoModelWithNestedRequiredBooleanDependency();
        Assessment draft = draftAssessment();

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(
                request(Map.of(rootKey, 0, intermediateKey, 1)),
                user
        );

        assertEquals("COMPLETED", response.getStatus());
        assertTrue(response.getIsCompleted());
    }

    @Test
    void evaluatingPendingAssessmentCompletesIt() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setManualScores(Map.of(responseKey, 4.0));
        request.setEvaluatorInsight("Prioritize repeatable measurement.");

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response = assessmentService.evaluateAssessment(
                ASSESSMENT_ID,
                request,
                user
        );

        assertEquals("COMPLETED", response.getStatus());
        assertTrue(response.getIsCompleted());
        assertEquals(AssessmentStatus.COMPLETED, assessment.getStatus());
        assertTrue(assessment.getIsCompleted());
        assertEquals(4.0, response.getOverallAverage());
        assertEquals(0.75, response.getDimensionResults().getFirst().getTotalScore());
    }

    @Test
    void strictEvaluationSavesQuestionEvaluationsAndPreservesOriginalResponses() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest questionEvaluation = new QuestionEvaluationRequest();
        questionEvaluation.setQuestionId(1001L);
        questionEvaluation.setValidationStatus("ACCEPTED");
        questionEvaluation.setManualScore(4.0);
        questionEvaluation.setReviewerNote("Evidence and answer are consistent.");
        request.setQuestionEvaluations(Map.of(responseKey, questionEvaluation));
        request.setEvaluatorInsight("Prioritize repeatable measurement.");

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response = assessmentService.evaluateAssessment(
                ASSESSMENT_ID,
                request,
                user
        );

        assertEquals("computed", response.getScoreState());
        assertEquals(100.0, response.getIncludedCount());
        assertEquals(100.0, element(response, "practice", null).includedCount());
        assertEquals(0.75, element(response, "question", null).normalizedScore());
        assertEquals(response.getElementResults(), assessment.getElementResults());
        assertEquals("COMPLETED", response.getStatus());
        assertEquals(4.0, response.getOverallAverage());
        QuestionEvaluation persistedAnswer =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).get(0);
        assertEquals("A detailed answer", persistedAnswer.getResponse().asText());
        assertEquals(4.0, persistedAnswer.getManualScore());
        assertEquals(0.75, response.getDimensionResults().getFirst().getTotalScore());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            var iterator = items.iterator();
            return iterator.hasNext()
                    && iterator.next().toString().contains(responseKey)
                    && !iterator.hasNext();
        }));
    }

    @Test
    void strictEvaluationRejectsUnreviewedSubmittedAnswer() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest unrelatedEvaluation = new QuestionEvaluationRequest();
        unrelatedEvaluation.setValidationStatus("ACCEPTED");
        request.setQuestionEvaluations(Map.of("D1_M1_101_9999", unrelatedEvaluation));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user)
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void strictEvaluationRejectsMissingManualScoreForOpenAnswer() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest questionEvaluation = new QuestionEvaluationRequest();
        questionEvaluation.setQuestionId(1001L);
        questionEvaluation.setValidationStatus("ACCEPTED");
        request.setQuestionEvaluations(Map.of(responseKey, questionEvaluation));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user)
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void strictEvaluationRejectsNormalizedValueInsteadOfOpenAnswerMaturityLevel() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest questionEvaluation = new QuestionEvaluationRequest();
        questionEvaluation.setQuestionId(1001L);
        questionEvaluation.setValidationStatus("ACCEPTED");
        questionEvaluation.setManualScore(0.75);
        request.setQuestionEvaluations(Map.of(responseKey, questionEvaluation));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user)
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertTrue(exception.getReason().contains("between 1 and 5"));
    }

    @Test
    void strictEvaluationAcceptsEvidenceRequiredNonOpenAnswerWithoutManualScore() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithEvidenceBooleanQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, 1))
        );
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest questionEvaluation = new QuestionEvaluationRequest();
        questionEvaluation.setQuestionId(1001L);
        questionEvaluation.setValidationStatus("ACCEPTED");
        request.setQuestionEvaluations(Map.of(responseKey, questionEvaluation));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response = assessmentService.evaluateAssessment(
                ASSESSMENT_ID,
                request,
                user
        );

        assertEquals("COMPLETED", response.getStatus());
        assertEquals(5.0, response.getOverallAverage());
    }

    @Test
    void manualOverridePreservesResponseAndInitialScore() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithEvidenceBooleanQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, 1))
        );
        QuestionEvaluation persisted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).get(0);
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest questionEvaluation = new QuestionEvaluationRequest();
        questionEvaluation.setQuestionId(1001L);
        questionEvaluation.setValidationStatus("ADJUSTED");
        questionEvaluation.setManualScore(0.0);
        questionEvaluation.setReviewerNote("Evidence supports a lower score.");
        request.setQuestionEvaluations(Map.of(responseKey, questionEvaluation));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response = assessmentService.evaluateAssessment(
                ASSESSMENT_ID,
                request,
                user
        );

        assertEquals(1.0, response.getOverallAverage());
        assertEquals(1, persisted.getResponse().asInt());
        assertEquals(1.0, persisted.getInitialScore());
        assertEquals(0.0, persisted.getManualScore());
        assertEquals(QuestionEvaluationStatus.ADJUSTED, persisted.getValidationStatus());
    }

    @Test
    void strictEvaluationRejectsAdjustedAnswerWithoutManualScoreAndNote() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithEvidenceBooleanQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, 1))
        );
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest questionEvaluation = new QuestionEvaluationRequest();
        questionEvaluation.setQuestionId(1001L);
        questionEvaluation.setValidationStatus("ADJUSTED");
        request.setQuestionEvaluations(Map.of(responseKey, questionEvaluation));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user)
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void evaluationProgressUpdatesReviewFieldsWithoutCompletingAssessment() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        QuestionEvaluation persisted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest review = new QuestionEvaluationRequest();
        review.setQuestionId(1001L);
        review.setValidationStatus("FLAGGED");
        request.setQuestionEvaluations(Map.of(responseKey, review));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response =
                assessmentService.saveEvaluationProgress(ASSESSMENT_ID, request, user);

        assertEquals("PENDING_REVIEW", response.getStatus());
        assertFalse(response.getIsCompleted());
        assertEquals(QuestionEvaluationStatus.FLAGGED, persisted.getValidationStatus());
        assertEquals("A detailed answer", persisted.getResponse().asText());
        assertNull(persisted.getReviewerNote());
    }

    @Test
    void remarksOnlyEvaluationProgressPreservesExistingReview() throws Exception {
        String key = "D1_M1_101_1001";
        Assessment assessment = pendingAssessment(new ObjectMapper().writeValueAsString(Map.of(key, "Answer")));
        QuestionEvaluation persisted = questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        persisted.setValidationStatus(QuestionEvaluationStatus.ACCEPTED);
        persisted.setManualScore(3.0);
        persisted.setReviewerNote("Existing review");
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(manualModelWithOpenQuestion()));
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setEvaluatorInsight("Updated final remarks");

        AssessmentResponse response = assessmentService.saveEvaluationProgress(ASSESSMENT_ID, request, user);

        assertEquals("PENDING_REVIEW", response.getStatus());
        assertEquals("Updated final remarks", response.getEvaluatorInsight());
        assertEquals(QuestionEvaluationStatus.ACCEPTED, persisted.getValidationStatus());
        assertEquals(3.0, persisted.getManualScore());
        assertEquals("Existing review", persisted.getReviewerNote());
    }

    @Test
    void remarksOnlyEvaluationProgressAllowsNoAnsweredQuestionsAndClearingRemarks() throws Exception {
        Assessment assessment = pendingAssessment("{}");
        assessment.setEvaluatorInsight("Previous remarks");
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(manualModelWithOpenQuestion()));
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setQuestionEvaluations(Map.of());
        request.setEvaluatorInsight("New remarks");

        AssessmentResponse response = assessmentService.saveEvaluationProgress(ASSESSMENT_ID, request, user);
        assertEquals("New remarks", response.getEvaluatorInsight());
        assertFalse(response.getIsCompleted());
        request.setEvaluatorInsight("");
        response = assessmentService.saveEvaluationProgress(ASSESSMENT_ID, request, user);
        assertNull(response.getEvaluatorInsight());
    }

    @Test
    void remarksOnlyProgressRetainsTextAndLifecycleValidation() throws Exception {
        Assessment assessment = pendingAssessment("{}");
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(manualModelWithOpenQuestion()));
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setEvaluatorInsight("x".repeat(2001));
        assertThrows(IllegalOperationException.class,
                () -> assessmentService.saveEvaluationProgress(ASSESSMENT_ID, request, user));
        assessment.setStatus(AssessmentStatus.COMPLETED);
        request.setEvaluatorInsight("Valid remarks");
        assertThrows(ResponseStatusException.class,
                () -> assessmentService.saveEvaluationProgress(ASSESSMENT_ID, request, user));
    }

    @Test
    void evaluationProgressMatchesExistingRowByCanonicalQuestionId() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        QuestionEvaluation persisted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        persisted.setResponseKey("legacy_response_key_1001");

        Evidence evidence = new Evidence();
        evidence.setAssessment(assessment);
        evidence.setPractice(
                model.getDimensions().getFirst()
                        .getModules().getFirst()
                        .getPractices().getFirst()
        );
        lenient().when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of(evidence));

        ManualEvaluationRequest request = new ManualEvaluationRequest();
        QuestionEvaluationRequest review = new QuestionEvaluationRequest();
        review.setQuestionId(1001L);
        review.setValidationStatus("ACCEPTED");
        review.setManualScore(4.0);
        request.setQuestionEvaluations(Map.of(responseKey, review));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        assessmentService.saveEvaluationProgress(ASSESSMENT_ID, request, user);

        assertEquals(responseKey, persisted.getResponseKey());
        assertEquals(QuestionEvaluationStatus.ACCEPTED, persisted.getValidationStatus());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            var iterator = items.iterator();
            return iterator.hasNext()
                    && iterator.next() == persisted
                    && !iterator.hasNext();
        }));
    }

    @Test
    void finishEvaluationUsesPersistedQuestionReviews() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer"))
        );
        QuestionEvaluation persisted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        persisted.setValidationStatus(QuestionEvaluationStatus.ACCEPTED);
        persisted.setManualScore(4.0);

        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setEvaluatorInsight("Keep measuring the process.");
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response =
                assessmentService.finishEvaluation(ASSESSMENT_ID, request, user);

        assertEquals("COMPLETED", response.getStatus());
        assertTrue(response.getIsCompleted());
        assertEquals(4.0, response.getOverallAverage());
        assertEquals("Keep measuring the process.", response.getEvaluatorInsight());
    }

    @Test
    void finalEvaluationAppliesLimitsToEffectiveReviewedScoresAndStoresTheLimitedSnapshot() throws Exception {
        String responseKey = "D1_M1_101_1001";
        var model = manualModelWithOpenQuestion();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        practice.setChildStateGatingRules(List.of(flag));
        practice.setScoreLimits(List.of(new ScoreLimit("ceiling", 0.3, flag, null)));
        var assessment = pendingAssessment(new ObjectMapper().writeValueAsString(Map.of(responseKey, "A detailed answer")));
        var reviewed = questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        reviewed.setValidationStatus(QuestionEvaluationStatus.ACCEPTED);
        reviewed.setManualScore(4.0);
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var response = assessmentService.finishEvaluation(ASSESSMENT_ID, new ManualEvaluationRequest(), user);
        assertEquals("COMPLETED", response.getStatus());
        assertEquals(0.75, element(response, "question", null).normalizedScore());
        assertEquals(0.3, element(response, "practice", null).normalizedScore());
        assertEquals("flagForReview", element(response, "practice", null).state());
        assertEquals(0.3, element(response, "dimension", "D1").normalizedScore());
        assertEquals(response.getElementResults(), assessment.getElementResults());
    }

    @Test
    void finishEvaluationRejectsPersistedFlaggedItems() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "Needs clarification"))
        );
        QuestionEvaluation persisted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        persisted.setValidationStatus(QuestionEvaluationStatus.FLAGGED);
        persisted.setManualScore(3.0);
        persisted.setReviewerNote("Clarify the ownership model.");

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.finishEvaluation(
                        ASSESSMENT_ID,
                        new ManualEvaluationRequest(),
                        user
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertTrue(exception.getReason().contains("must be resolved or sent back"));
        assertEquals(AssessmentStatus.PENDING_REVIEW, assessment.getStatus());
    }

    @Test
    void sendBackRequiresFlaggedReviewNotesAndPreservesAssessmentLink() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "Needs clarification"))
        );
        QuestionEvaluation persisted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        persisted.setValidationStatus(QuestionEvaluationStatus.FLAGGED);
        persisted.setReviewerNote("Explain who owns this process and attach supporting evidence.");

        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setEvaluatorInsight("Please address the flagged response.");
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response =
                assessmentService.sendEvaluationBack(ASSESSMENT_ID, request, user);

        assertEquals("CHANGES_REQUESTED", response.getStatus());
        assertFalse(response.getIsCompleted());
        assertEquals(AssessmentStatus.CHANGES_REQUESTED, assessment.getStatus());
        assertEquals(assessment, persisted.getAssessment());
        assertEquals(
                "Explain who owns this process and attach supporting evidence.",
                persisted.getReviewerNote()
        );
    }

    @Test
    void sendBackRejectsFlagWithoutReviewerNote() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "Needs clarification"))
        );
        QuestionEvaluation persisted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        persisted.setValidationStatus(QuestionEvaluationStatus.FLAGGED);

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.sendEvaluationBack(
                        ASSESSMENT_ID,
                        new ManualEvaluationRequest(),
                        user
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        assertEquals(AssessmentStatus.PENDING_REVIEW, assessment.getStatus());
    }

    @Test
    void respondentSaveMarksReturnedFlagAsUpdatedWithoutLeavingReturnedState() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "Original"))
        );
        assessment.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        QuestionEvaluation flagged =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        flagged.setValidationStatus(QuestionEvaluationStatus.FLAGGED);
        flagged.setReviewerNote("Add ownership details.");

        AssessmentRequest request = request(Map.of(responseKey, "Updated with an owner"));
        request.setRespondentUpdatedResponseKeys(Set.of(responseKey));
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        AssessmentResponse response =
                assessmentService.saveDraft(ASSESSMENT_ID, request, user);

        assertEquals("CHANGES_REQUESTED", response.getStatus());
        assertTrue(flagged.getRespondentUpdated());
        assertEquals(QuestionEvaluationStatus.FLAGGED, flagged.getValidationStatus());
    }

    @Test
    void respondentCannotSwitchAcceptedChoiceToEqualScoreOption() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Question question = model.getDimensions().getFirst().getModules().getFirst()
                .getPractices().getFirst().getQuestions().getFirst();
        question.setType("multiple_choice");
        question.setChoiceOptions("[{\"label\":\"Yes\",\"score\":1},{\"label\":\"Not Applicable\",\"score\":1}]");
        Assessment assessment = pendingAssessment(new ObjectMapper().writeValueAsString(Map.of(responseKey, 1)));
        assessment.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        QuestionEvaluation accepted = questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        accepted.setValidationStatus(QuestionEvaluationStatus.ACCEPTED);
        accepted.setChoiceIndex(0);
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        AssessmentRequest request = request(Map.of(responseKey, 1));
        request.getQuestionResponses().get(responseKey).setChoiceIndex(1);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> assessmentService.saveDraft(ASSESSMENT_ID, request, user));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
    }

    @Test
    void respondentCannotDeactivateAcceptedChildByKeepingItsStaleAnswer() throws Exception {
        String parentKey = "D1_M1_101_1001";
        String childKey = "D1_M1_101_1002";
        MaturityModel model = autoModelWithRequiredBooleanDependency();
        Assessment assessment = pendingAssessment(new ObjectMapper().writeValueAsString(Map.of(parentKey, 1, childKey, 1)));
        assessment.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        var rows = questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID);
        rows.stream().filter(row -> childKey.equals(row.getResponseKey())).forEach(row -> row.setValidationStatus(QuestionEvaluationStatus.ACCEPTED));
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var exception = assertThrows(ResponseStatusException.class,
                () -> assessmentService.saveDraft(ASSESSMENT_ID, request(Map.of(parentKey, 0, childKey, 1)), user));
        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
    }

    @Test
    void respondentCannotChangeAcceptedReturnedResponse() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "Accepted answer"))
        );
        assessment.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        QuestionEvaluation accepted =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        accepted.setValidationStatus(QuestionEvaluationStatus.ACCEPTED);

        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.saveDraft(
                        ASSESSMENT_ID,
                        request(Map.of(responseKey, "Changed answer")),
                        user
                )
        );

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        assertEquals(AssessmentStatus.CHANGES_REQUESTED, assessment.getStatus());
    }

    @Test
    void returnedAssessmentRequiresEveryFlaggedItemUpdateBeforeResubmission() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment assessment = pendingAssessment(
                new ObjectMapper().writeValueAsString(Map.of(responseKey, "Needs clarification"))
        );
        assessment.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        QuestionEvaluation flagged =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID).getFirst();
        flagged.setValidationStatus(QuestionEvaluationStatus.FLAGGED);
        flagged.setReviewerNote("Clarify the accountable owner.");

        AssessmentRequest request =
                request(Map.of(responseKey, "The security lead is accountable."));
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID))
                .thenReturn(List.of());

        ResponseStatusException unresolved = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.submitDraft(ASSESSMENT_ID, request, user)
        );
        assertEquals(HttpStatus.CONFLICT, unresolved.getStatusCode());

        request.setRespondentUpdatedResponseKeys(Set.of(responseKey));
        AssessmentResponse response =
                assessmentService.submitDraft(ASSESSMENT_ID, request, user);

        assertEquals("PENDING_REVIEW", response.getStatus());
        assertNull(flagged.getValidationStatus());
        assertTrue(flagged.getRespondentUpdated());
    }

    @Test
    void completingPendingAssessmentWithoutManualQuestionsMarksItCompleted() {
        Assessment assessment = pendingAssessment("{}");
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setEvaluatorInsight("No manual scoring was required.");

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.completeAssessment(
                ASSESSMENT_ID,
                request,
                user
        );

        assertEquals("COMPLETED", response.getStatus());
        assertTrue(response.getIsCompleted());
        assertEquals(AssessmentStatus.COMPLETED, assessment.getStatus());
    }

    @Test
    void completedAssessmentCannotBeReviewedAgain() {
        Assessment assessment = pendingAssessment("{}");
        assessment.setStatus(AssessmentStatus.COMPLETED);
        assessment.setIsCompleted(true);
        ManualEvaluationRequest request = new ManualEvaluationRequest();
        request.setManualScores(Map.of("irrelevant", 3.0));

        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user)
        );

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"boolean", "likert", "multiple_choice", "multiple_selection", "numeric", "percentage", "open_answer"})
    void notApplicableUsesCuratorScoreAndPersistsDistinctAnswer(String type) throws Exception {
        String key = "D1_M1_101_1001";
        var model = autoModelWithNumericQuestion();
        model.setAutoEvaluated(false);
        var question = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
        question.setType(type);
        question.setRequired(true);
        question.setAllowNotApplicable(true);
        question.setNotApplicableScore(0.65);
        question.setSelectionOptions("[{\"label\":\"A\",\"rawValue\":1}]");
        var draft = draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());
        var answer = Map.of("notApplicable", true);
        var response = assessmentService.createAssessment(request(Map.of(key, answer)), user);
        assertEquals("PENDING_REVIEW", response.getStatus());
        assertEquals(65.0, response.getDimensionResults().getFirst().getPercentageScore());
        assertEquals(1, response.getDimensionResults().getFirst().getTotalQuestions());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            var rows = new java.util.ArrayList<QuestionEvaluation>();
            items.forEach(rows::add);
            return rows.size() == 1 && rows.getFirst().getInitialScore().equals(0.65)
                    && rows.getFirst().getResponse().equals(new ObjectMapper().valueToTree(answer))
                    && rows.getFirst().getChoiceIndex() == null;
        }));
    }

    @Test
    void notApplicableIsRejectedWhenDisabledOrMalformed() throws Exception {
        var model = autoModelWithNumericQuestion();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        for (var answer : List.of(Map.of("notApplicable", true), Map.of("notApplicable", false),
                Map.of("notApplicable", true, "score", 1))) {
            var exception = assertThrows(ResponseStatusException.class,
                    () -> assessmentService.createAssessment(request(Map.of("D1_M1_101_1001", answer)), user));
            assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        }
        verify(questionEvaluationRepository, never()).saveAll(any());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(doubles = {0, 0.65, 1})
    void acceptingNotApplicableOpenAnswerKeepsNormalizedScoreWithoutManualScore(double score) throws Exception {
        String key = "D1_M1_101_1001";
        var model = manualModelWithOpenQuestion();
        var question = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
        question.setAllowNotApplicable(true);
        question.setNotApplicableScore(score);
        var assessment = pendingAssessment("{}");
        var row = questionRow(assessment, key, Map.of("notApplicable", true), null);
        row.setInitialScore(score);
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(row));
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var review = new QuestionEvaluationRequest();
        review.setQuestionId(1001L);
        review.setValidationStatus("ACCEPTED");
        var request = new ManualEvaluationRequest();
        request.setQuestionEvaluations(Map.of(key, review));
        var response = assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user);
        assertEquals("COMPLETED", response.getStatus());
        assertEquals(score * 100, response.getDimensionResults().getFirst().getPercentageScore());
        assertNull(row.getManualScore());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"boolean", "multiple_choice", "open_answer"})
    void adjustedNotApplicableUsesNormalizedScoreRegardlessOfQuestionType(String type) {
        String key = "D1_M1_101_1001";
        var model = manualModelWithOpenQuestion();
        var question = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst().getQuestions().getFirst();
        question.setType(type);
        question.setAllowNotApplicable(true);
        question.setNotApplicableScore(0.65);
        var assessment = pendingAssessment("{}");
        var row = questionRow(assessment, key, Map.of("notApplicable", true), null);
        row.setInitialScore(0.65);
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(row));
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var review = new QuestionEvaluationRequest();
        review.setValidationStatus("ADJUSTED");
        review.setReviewerNote("Adjusted after checking applicability.");
        var request = new ManualEvaluationRequest();
        request.setQuestionEvaluations(Map.of(key, review));
        for (double invalid : new double[] {-0.1, 1.1, Double.NaN}) {
            review.setManualScore(invalid);
            assertThrows(ResponseStatusException.class,
                    () -> assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user));
        }
        review.setManualScore(0.35);
        var response = assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user);
        assertEquals(35.0, response.getDimensionResults().getFirst().getPercentageScore());
        assertEquals(0.35, row.getManualScore());
    }

    @Test
    void numericResponseNormalizesLinearlyWithinConfiguredIntegerBounds() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = autoModelWithNumericQuestion();
        Assessment draft = draftAssessment();

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(
                request(Map.of(responseKey, 75)),
                user);

        assertEquals(3.0, response.getOverallAverage());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            var iterator = items.iterator();
            if (!iterator.hasNext()) return false;
            QuestionEvaluation first = iterator.next();
            return !iterator.hasNext() && Double.compare(first.getInitialScore(), 0.75) == 0;
        }));
    }

    @Test
    void numericResponseCanTreatLowerBoundAsMaximumScore() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = autoModelWithNumericQuestion();
        model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst()
                .getQuestions().getFirst().setRangeHighValueIsMaximum(false);
        Assessment draft = draftAssessment();

        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        AssessmentResponse response = assessmentService.createAssessment(
                request(Map.of(responseKey, 25)), user);

        assertEquals(3.0, response.getOverallAverage());
    }

    @Test
    void submittingNumericResponseOutsideConfiguredBoundsIsRejected() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = autoModelWithNumericQuestion();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> assessmentService.createAssessment(
                        request(Map.of(responseKey, 101)),
                        user));

        assertEquals("INVALID_NUMERIC_RESPONSE", exception.getErrorCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void savingDraftWithNonNumericValueForNumericQuestionIsRejected() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = autoModelWithNumericQuestion();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> assessmentService.saveDraft(
                        request(Map.of(responseKey, "not-a-number")),
                        user));

        assertEquals("INVALID_NUMERIC_RESPONSE", exception.getErrorCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void savingFractionalNumericResponseIsRejected() throws Exception {
        String responseKey = "D1_M1_101_1001";
        MaturityModel model = autoModelWithNumericQuestion();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        IllegalOperationException exception = assertThrows(
                IllegalOperationException.class,
                () -> assessmentService.saveDraft(request(Map.of(responseKey, 42.5)), user));

        assertEquals("INVALID_NUMERIC_RESPONSE", exception.getErrorCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void userAssessmentListIncludesMaturityModelVersion() {
        Assessment assessment = draftAssessment();

        when(assessmentRepository.findByAssessedOrganization(1L))
                .thenReturn(List.of(assessment));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID))
                .thenReturn(List.of());
        when(maturityModelRepository.findAssessmentMetadataByIdIn(any()))
                .thenReturn(List.<Object[]>of(new Object[] { MODEL_ID, "Governance", 3 }));

        AssessmentResponse response = assessmentService.getAssessmentsByUser(user).getFirst();

        assertEquals("Governance", response.getDomainName());
        assertEquals(3, response.getMaturityModelVersion());
    }

    @Test
    void allAssessmentListIdentifiesCampaignAssessments() {
        Campaign campaign = new Campaign();
        campaign.setId(41L);
        campaign.setEndsAt(java.time.Instant.now().plusSeconds(3600));
        campaign.setName("Quarterly security review");

        CampaignParticipant participant = new CampaignParticipant();
        participant.setId(51L);
        participant.setUser(user);
        participant.setEmail("participant@example.com");
        participant.setCampaign(campaign);

        Assessment assessment = draftAssessment();
        assessment.setUser(null);
        assessment.setCampaign(campaign);
        assessment.setCampaignParticipant(participant);

        when(assessmentRepository.findAllWithUser()).thenReturn(List.of(assessment));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID))
                .thenReturn(List.of());

        AssessmentResponse response = assessmentService.getAllAssessments(user).getFirst();

        assertEquals(41L, response.getCampaignId());
        assertEquals("Quarterly security review", response.getCampaignName());
        assertEquals(51L, response.getCampaignParticipantId());
        assertNull(response.getUserEmail()); // Unknown historical creator is not inferred from recipient email.
        assertNull(response.getUserId());
    }

    @Test
    void modelLineageDraftLookupReturnsCurrentAndLegacyVersions() {
        long legacyModelId = 10L;
        MaturityModel currentModel = model(true);
        currentModel.setBaseModelId(legacyModelId);
        currentModel.setVersion(2);

        MaturityModel legacyModel = model(true);
        legacyModel.setId(legacyModelId);
        legacyModel.setBaseModelId(legacyModelId);
        legacyModel.setVersion(1);

        Assessment currentDraft = draftAssessment();
        Assessment legacyDraft = draftAssessment();
        legacyDraft.setId(24L);
        legacyDraft.setMaturityModelId(legacyModelId);

        when(maturityModelRepository.findById(MODEL_ID))
                .thenReturn(Optional.of(currentModel));
        when(maturityModelRepository.findByBaseModelIdOrderByVersionAsc(legacyModelId))
                .thenReturn(List.of(legacyModel, currentModel));
        when(assessmentRepository
                .findByCampaignIsNullAndSharedFalseAndUserIdAndStatusAndMaturityModelIdInOrderByUpdatedAtDescIdDesc(
                        eq(USER_ID),
                        eq(AssessmentStatus.DRAFT),
                        argThat(ids -> ids.containsAll(List.of(legacyModelId, MODEL_ID)))
                ))
                .thenReturn(List.of(currentDraft, legacyDraft));
        when(maturityModelRepository.findAssessmentMetadataByIdIn(any()))
                .thenReturn(List.of(
                        new Object[] { MODEL_ID, "Governance", 2 },
                        new Object[] { legacyModelId, "Governance", 1 }
                ));

        List<AssessmentResponse> responses =
                assessmentService.getDraftsByMaturityModelLineage(MODEL_ID, user);

        assertEquals(2, responses.size());
        assertEquals(
                2,
                responses.stream()
                        .filter(response -> response.getMaturityModelId().equals(MODEL_ID))
                        .findFirst()
                        .orElseThrow()
                        .getMaturityModelVersion()
        );
        assertEquals(
                1,
                responses.stream()
                        .filter(response -> response.getMaturityModelId().equals(legacyModelId))
                        .findFirst()
                        .orElseThrow()
                        .getMaturityModelVersion()
        );
    }

    @Test
    void savingCurrentVersionDraftDoesNotReuseLegacyVersionDraft() {
        long legacyModelId = 10L;
        MaturityModel currentModel = model(true);

        when(maturityModelRepository.findById(MODEL_ID))
                .thenReturn(Optional.of(currentModel));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.empty());
        when(maturityModelRepository.findAssessmentMetadataByIdIn(any()))
                .thenReturn(List.<Object[]>of(new Object[] { MODEL_ID, "Governance", 2 }));

        AssessmentResponse response = assessmentService.saveDraft(request(Map.of()), user);

        assertEquals(MODEL_ID, response.getMaturityModelId());
        verify(assessmentRepository).findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        );
        verify(assessmentRepository, never()).findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                legacyModelId,
                AssessmentStatus.DRAFT
        );
    }

    @Test
    void ensuringDraftCreatesOneEmptyDraftForAnActiveModel() {
        MaturityModel activeModel = model(true);
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(activeModel));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.empty());

        AssessmentResponse response = assessmentService.ensureDraftForModel(MODEL_ID, user);

        assertEquals(ASSESSMENT_ID, response.getId());
        assertEquals(MODEL_ID, response.getMaturityModelId());
        assertEquals("DRAFT", response.getStatus());
        assertEquals(Map.of(), response.getQuestionEvaluations());
        verify(access).lockActor(user);
        verify(assessmentRepository).saveAndFlush(argThat(assessment ->
                assessment.getUser() == user
                        && assessment.getMaturityModelId().equals(MODEL_ID)
        ));
    }

    @Test
    void ensuringDraftReturnsExistingProgressWithoutClearingIt() {
        MaturityModel activeModel = model(true);
        Assessment existing = draftAssessment();
        QuestionEvaluation existingAnswer = questionRow(existing, "D1_M1_101_1001", 1, null);
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of(existingAnswer));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(activeModel));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID,
                MODEL_ID,
                AssessmentStatus.DRAFT
        )).thenReturn(Optional.of(existing));

        AssessmentResponse response = assessmentService.ensureDraftForModel(MODEL_ID, user);

        assertEquals(1, response.getQuestionEvaluations()
                .get("D1_M1_101_1001").getResponse());
        verify(assessmentRepository, never()).saveAndFlush(any(Assessment.class));
    }

    @Test
    void ensuringDraftRejectsInactiveModelBeforeLockingUser() {
        MaturityModel inactiveModel = model(true);
        inactiveModel.setIsActive(false);
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(inactiveModel));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.ensureDraftForModel(MODEL_ID, user)
        );

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(userRepository, never()).findByIdForUpdate(any());
    }

    @Test
    void exactDraftSaveRejectsSubmittedAssessment() {
        Assessment submitted = draftAssessment();
        submitted.setStatus(AssessmentStatus.COMPLETED);
        submitted.setIsCompleted(true);
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(submitted));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.saveDraft(ASSESSMENT_ID, request(Map.of()), user)
        );

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void exactDraftSaveUpdatesTheRequestedRow() {
        MaturityModel activeModel = manualModelWithEvidenceBooleanQuestion();
        activeModel.setAutoEvaluated(true);
        Assessment draft = draftAssessment();
        Map<String, Object> responses = Map.of("D1_M1_101_1001", 1);
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(activeModel));
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draft));

        AssessmentResponse response = assessmentService.saveDraft(
                ASSESSMENT_ID,
                request(responses),
                user
        );

        assertEquals(ASSESSMENT_ID, response.getId());
        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            QuestionEvaluation saved = items.iterator().next();
            return saved.getQuestionId().equals(1001L)
                    && saved.getResponse().asInt() == 1
                    && saved.getInitialScore() == null;
        }));
        verify(assessmentRepository).save(draft);
        verify(assessmentRepository, never())
                .findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(any(), any(), any());
    }

    @Test
    void submissionStoresInitialScoreForScoreableAnswer() {
        MaturityModel model = manualModelWithEvidenceBooleanQuestion();
        model.setAutoEvaluated(true);
        Assessment draft = draftAssessment();
        String responseKey = "D1_M1_101_1001";

        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        assessmentService.submitDraft(
                ASSESSMENT_ID,
                request(Map.of(responseKey, 1)),
                user
        );

        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            QuestionEvaluation saved = items.iterator().next();
            return saved.getQuestionId().equals(1001L)
                    && saved.getResponse().asInt() == 1
                    && saved.getInitialScore().equals(1.0);
        }));
    }

    @Test
    void submissionLeavesOpenAnswerInitialScoreEmpty() {
        MaturityModel model = manualModelWithOpenQuestion();
        Assessment draft = draftAssessment();
        String responseKey = "D1_M1_101_1001";

        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());

        assessmentService.submitDraft(
                ASSESSMENT_ID,
                request(Map.of(responseKey, "3")),
                user
        );

        verify(questionEvaluationRepository).saveAll(argThat(items -> {
            QuestionEvaluation saved = items.iterator().next();
            return "3".equals(saved.getResponse().asText())
                    && saved.getInitialScore() == null;
        }));
    }

    @Test
    void draftSnapshotDeletesOmittedQuestionRows() {
        MaturityModel model = manualModelWithEvidenceBooleanQuestion();
        Assessment draft = draftAssessment();
        QuestionEvaluation existing =
                questionRow(draft, "D1_M1_101_1001", 1, null);

        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of(existing));

        assessmentService.saveDraft(ASSESSMENT_ID, request(Map.of()), user);

        verify(questionEvaluationRepository).deleteAll(List.of(existing));
        verify(questionEvaluationRepository, never()).saveAll(any());
    }

    @Test
    void draftSaveRejectsQuestionIdThatDoesNotMatchResponseKey() {
        MaturityModel model = manualModelWithEvidenceBooleanQuestion();
        Assessment draft = draftAssessment();
        QuestionResponseRequest submitted = new QuestionResponseRequest();
        submitted.setQuestionId(9999L);
        submitted.setResponse(1);
        AssessmentRequest request = new AssessmentRequest(); request.setAcknowledgeMissingProfile(true);
        request.setMaturityModelId(MODEL_ID);
        request.setQuestionResponses(Map.of("D1_M1_101_1001", submitted));

        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.saveDraft(ASSESSMENT_ID, request, user)
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void exactDraftSaveRejectsMismatchedModel() {
        long otherModelId = 99L;
        AssessmentRequest mismatchedRequest = request(Map.of());
        mismatchedRequest.setMaturityModelId(otherModelId);
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draftAssessment()));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.saveDraft(ASSESSMENT_ID, mismatchedRequest, user)
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void exactDraftSaveRejectsAnotherOrganizationsDraft() {
        User otherOwner = new User();
        otherOwner.setId(88L);
        Assessment anotherUsersDraft = draftAssessment();
        anotherUsersDraft.setUser(otherOwner);
        var otherOrganization = new com.master_thesis.maturity_assessment.organizations.Organization(); otherOrganization.setId(99L);
        anotherUsersDraft.setAssessedOrganization(otherOrganization);
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(anotherUsersDraft));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> assessmentService.saveDraft(ASSESSMENT_ID, request(Map.of()), user)
        );

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verify(assessmentRepository, never()).save(any(Assessment.class));
    }

    @Test
    void resetClearsProgressAndKeepsTheDraftIdentity() {
        Assessment draft = draftAssessment();
        draft.setEvaluatorInsight("stale");
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID))
                .thenReturn(Optional.of(draft));

        AssessmentResponse response = assessmentService.resetDraft(ASSESSMENT_ID, user);

        assertEquals(ASSESSMENT_ID, response.getId());
        assertEquals(Map.of(), response.getQuestionEvaluations());
        assertEquals("DRAFT", response.getStatus());
        assertNull(response.getEvaluatorInsight());
        verify(dimensionResultRepository).deleteByAssessmentId(ASSESSMENT_ID);
        verify(questionEvaluationRepository).deleteByAssessmentId(ASSESSMENT_ID);
        verify(assessmentRepository).save(draft);
    }

    @Test
    void organizationAssessmentDeletionRemainsDisabled() {
        assertThrows(ResponseStatusException.class, () -> assessmentService.deleteAssessment(ASSESSMENT_ID, user));
        verify(assessmentRepository, never()).delete(any());
    }

    private com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration targetConfiguration() {
        try { return new ObjectMapper().treeToValue(new ObjectMapper().readTree(
                java.nio.file.Path.of("../tests/fixtures/target-profiles.json").toFile()).get("configuration"),
                com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.class); }
        catch (Exception error) { throw new AssertionError(error); }
    }

    @Test void profilingAutosavesPartialPathsResumesAndResets() {
        var draft = draftAssessment(); var model = model(true); model.setTargetProfiles(targetConfiguration());
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(draft));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var request = request(Map.of()); request.setProfilingAnswers(Map.of("context", "large"));
        var partial = assessmentService.saveDraft(ASSESSMENT_ID, request, user);
        assertFalse(partial.getProfiling().complete()); assertNull(partial.getTargetProfileComparison());
        request.setProfilingAnswers(Map.of("context", "large", "regulation", "yes"));
        var complete = assessmentService.saveDraft(ASSESSMENT_ID, request, user);
        assertEquals("regulated", complete.getProfiling().profileId());
        request.setProfilingAnswers(null);
        assertEquals("regulated", assessmentService.saveDraft(ASSESSMENT_ID, request, user).getProfiling().profileId());
        assertNull(assessmentService.resetDraft(ASSESSMENT_ID, user).getProfiling());
    }

    @Test void missingProfileRequiresConfirmationAndNoMatchCompletesWithoutEvaluation() {
        var model = model(true); model.setTargetProfiles(targetConfiguration()); var draft = draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        var incomplete = request(Map.of()); incomplete.setAcknowledgeMissingProfile(false);
        assertEquals("PROFILE_CONFIRMATION_REQUIRED", assertThrows(IllegalOperationException.class,
                () -> assessmentService.createAssessment(incomplete, user)).getErrorCode());
        assertEquals(AssessmentStatus.DRAFT, draft.getStatus());
        incomplete.setAcknowledgeMissingProfile(true);
        incomplete.setProfilingAnswers(Map.of("context", "other"));
        var result = assessmentService.createAssessment(incomplete, user);
        assertEquals("COMPLETED", result.getStatus());
        assertTrue(result.getProfiling().complete()); assertNull(result.getProfiling().profileId());
        assertNull(result.getTargetProfileComparison());
    }

    @Test void incompleteProfilingCanBeConfirmedAndStillProducesAMaturityLevel() {
        var model=booleanScoringModel();model.setTargetProfiles(targetConfiguration());var draft=draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(USER_ID,MODEL_ID,AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        var request=request(Map.of("D1_M1_101_1001",true));request.setAcknowledgeMissingProfile(true);
        var result=assessmentService.createAssessment(request,user);assertEquals("COMPLETED",result.getStatus());assertNotNull(result.getOverallMaturityLevel());assertNull(result.getTargetProfileComparison());assertFalse(result.getProfiling().complete());
    }

    @Test void automaticEvaluationSavesAuthoritativeTargetComparison() {
        var model = booleanScoringModel(); model.setTargetProfiles(targetConfiguration()); var draft = draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        var request = request(Map.of("D1_M1_101_1001", true));
        request.setProfilingAnswers(Map.of("context", "small"));
        var result = assessmentService.createAssessment(request, user);
        assertEquals("MET", result.getTargetProfileComparison().status());
        assertEquals(1.0, result.getTargetProfileComparison().requirements().getFirst().actual());
    }

    @Test void profilingIsLockedDuringRespondentCorrections() {
        var model = model(false); model.setTargetProfiles(targetConfiguration()); var draft = draftAssessment();
        draft.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        draft.setProfiling(com.master_thesis.maturity_assessment.maturity_models.services.TargetProfiles.resolve(
                model.getTargetProfiles(), Map.of("context", "small")));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByIdForUpdate(ASSESSMENT_ID)).thenReturn(Optional.of(draft));
        var changed = request(Map.of()); changed.setProfilingAnswers(Map.of("context", "other"));
        assertEquals("PROFILING_LOCKED", assertThrows(IllegalOperationException.class,
                () -> assessmentService.saveDraft(ASSESSMENT_ID, changed, user)).getErrorCode());
        assertEquals("small-org", draft.getProfiling().profileId());
        changed.setProfilingAnswers(null);
        assertEquals("small-org", assessmentService.saveDraft(ASSESSMENT_ID, changed, user).getProfiling().profileId());
    }

    @Test void legacyManualCompletionAlsoSnapshotsUnavailableProfileResults() {
        var model = model(false); model.setTargetProfiles(targetConfiguration()); var assessment = draftAssessment();
        assessment.setStatus(AssessmentStatus.PENDING_REVIEW); assessment.setOverallMaturityLevel(null);
        assessment.setScoreState("withheld");
        assessment.setProfiling(com.master_thesis.maturity_assessment.maturity_models.services.TargetProfiles.resolve(
                model.getTargetProfiles(), Map.of("context", "small")));
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var result = assessmentService.completeAssessment(ASSESSMENT_ID, null, user);
        assertEquals("COMPLETED", result.getStatus());
        assertEquals("NOT_EVALUATED", result.getTargetProfileComparison().status());
        assertEquals("SCORES_UNAVAILABLE", result.getTargetProfileComparison().reason());
    }

    @Test void manualSubmissionRetainsProfileWithoutProducingComparison() {
        var model = model(false); model.setTargetProfiles(targetConfiguration()); var draft = draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        var request = request(Map.of()); request.setProfilingAnswers(Map.of("context", "small"));
        var result = assessmentService.createAssessment(request, user);
        assertEquals("PENDING_REVIEW", result.getStatus()); assertNull(result.getTargetProfileComparison());
        assertEquals("small-org", result.getProfiling().profileId());
    }

    private AssessmentRequest request(Map<String, Object> responses) {
        AssessmentRequest request = new AssessmentRequest(); request.setAcknowledgeMissingProfile(true);
        request.setMaturityModelId(MODEL_ID);
        Map<String, QuestionResponseRequest> questionResponses =
                new java.util.LinkedHashMap<>();
        responses.forEach((key, value) -> {
            QuestionResponseRequest questionResponse = new QuestionResponseRequest();
            questionResponse.setQuestionId(Long.parseLong(key.substring(key.lastIndexOf('_') + 1)));
            questionResponse.setResponse(value);
            questionResponses.put(key, questionResponse);
        });
        request.setQuestionResponses(questionResponses);
        return request;
    }

    private Assessment draftAssessment() {
        Assessment assessment = new Assessment();
        assessment.setId(ASSESSMENT_ID);
        assessment.setUser(user);
        assessment.setAssessedOrganization(user.getOrganization());
        assessment.setMaturityModelId(MODEL_ID);
        assessment.setStatus(AssessmentStatus.DRAFT);
        assessment.setIsCompleted(false);
        assessment.setOverallAverage(0.0);
        assessment.setOverallPercentageScore(0.0);
        assessment.setOverallMaturityLevel("Draft");
        return assessment;
    }

    private Assessment pendingAssessment(String responses) {
        Assessment assessment = draftAssessment();
        assessment.setStatus(AssessmentStatus.PENDING_REVIEW);
        assessment.setOverallMaturityLevel("Initial");
        try {
            Map<String, Object> parsed = new ObjectMapper().readValue(responses, Map.class);
            List<QuestionEvaluation> rows = parsed.entrySet().stream()
                    .map(entry -> questionRow(
                            assessment,
                            entry.getKey(),
                            entry.getValue(),
                            entry.getValue() instanceof Number number
                                    ? number.intValue()
                                    : null
                    ))
                    .toList();
            lenient().when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                    .thenReturn(rows);
        } catch (Exception exception) {
            throw new IllegalArgumentException(exception);
        }
        return assessment;
    }

    private QuestionEvaluation questionRow(
            Assessment assessment,
            String responseKey,
            Object response,
            Integer initialScore
    ) {
        QuestionEvaluation row = new QuestionEvaluation();
        row.setAssessment(assessment);
        row.setResponseKey(responseKey);
        row.setQuestionId(Long.parseLong(responseKey.substring(responseKey.lastIndexOf('_') + 1)));
        row.setResponse(new ObjectMapper().valueToTree(response));
        row.setInitialScore(initialScore == null ? null : initialScore.doubleValue());
        return row;
    }

    private MaturityModel model(boolean autoEvaluated) {
        MaturityModel model = new MaturityModel();
        model.setId(MODEL_ID);
        model.setIsActive(true);
        model.setAutoEvaluated(autoEvaluated);
        model.setDimensions(List.of());
        model.setLevels(List.of());
        return model;
    }

    private MaturityModel manualModelWithOpenQuestion() {
        Question question = new Question();
        question.setId(1001L);
        question.setText("Describe the current process.");
        question.setType("open_answer");
        question.setWeight(1.0);

        Practice practice = new Practice();
        practice.setId(101L);
        practice.setName("Process management");
        practice.setWeight(1.0);
        practice.setQuestions(List.of(question));

        Module module = new Module();
        module.setCode("M1");
        module.setName("Management");
        module.setPractices(List.of(practice));

        Dimension dimension = new Dimension();
        dimension.setDimensionId("D1");
        dimension.setName("Governance");
        dimension.setDescription("Governance maturity");
        dimension.setModules(List.of(module));

        MaturityModel model = model(false);
        model.setDimensions(List.of(dimension));
        return model;
    }

    private MaturityModel hierarchicalAggregationModel() {
        Practice firstPractice = practice(101L, "P1", question(1001L), question(1002L));
        Practice secondPractice = practice(102L, "P2", question(1003L));
        Practice thirdPractice = practice(103L, "P3", question(1004L));
        Practice fourthPractice = practice(104L, "P4", question(1005L));

        Module firstModule = module("M1", firstPractice, secondPractice);
        Module secondModule = module("M2", thirdPractice);
        Module thirdModule = module("M3", fourthPractice);
        Dimension firstDimension = dimension("D1", firstModule, secondModule);
        Dimension secondDimension = dimension("D2", thirdModule);

        MaturityModel model = model(true);
        firstPractice.setAggregationRule(AggregationRule.MINIMUM);
        secondPractice.setAggregationRule(AggregationRule.MINIMUM);
        thirdPractice.setAggregationRule(AggregationRule.MINIMUM);
        fourthPractice.setAggregationRule(AggregationRule.MINIMUM);
        firstModule.setAggregationRule(AggregationRule.MAXIMUM);
        secondModule.setAggregationRule(AggregationRule.MAXIMUM);
        thirdModule.setAggregationRule(AggregationRule.MAXIMUM);
        firstDimension.setAggregationRule(AggregationRule.MINIMUM);
        secondDimension.setAggregationRule(AggregationRule.MINIMUM);
        model.setAggregationRule(AggregationRule.MAXIMUM);
        model.setDimensions(List.of(firstDimension, secondDimension));
        firstDimension.setMaturityModel(model);
        secondDimension.setMaturityModel(model);
        model.setLevels(List.of(
                level(model, 1),
                level(model, 2),
                level(model, 3),
                level(model, 4),
                level(model, 5)
        ));
        return model;
    }

    private MaturityModel booleanScoringModel() {
        Question yesIsCorrect = question(1001L);
        yesIsCorrect.setType("boolean");
        yesIsCorrect.setBooleanCorrectAnswer(true);
        Question noIsCorrect = question(1002L);
        noIsCorrect.setType("boolean");
        noIsCorrect.setBooleanCorrectAnswer(false);

        Practice practice = practice(101L, "P1", yesIsCorrect, noIsCorrect);
        Module module = module("M1", practice);
        Dimension dimension = dimension("D1", module);

        MaturityModel model = model(true);
        model.setDimensions(List.of(dimension));
        dimension.setMaturityModel(model);
        model.setLevels(List.of(
                level(model, 1),
                level(model, 2),
                level(model, 3),
                level(model, 4),
                level(model, 5)
        ));
        return model;
    }

    private AssessmentResponse submitForGating(MaturityModel model, Map<String, Object> answers) {
        Assessment draft = draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());
        AssessmentResponse response = assessmentService.createAssessment(request(answers), user);
        assertEquals(response.getElementResults(), draft.getElementResults());
        assertEquals(response.getCoverage(), draft.getCoverage());
        return response;
    }

    private com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult element(
            AssessmentResponse response, String type, String code) {
        return response.getElementResults().stream().filter(result -> type.equals(result.elementType())
                && (code == null || code.equals(switch (type) {
                    case "practice" -> result.practiceCode();
                    case "module" -> result.moduleCode();
                    case "dimension" -> result.dimensionId();
                    default -> result.questionCode();
                }))).findFirst().orElseThrow();
    }

    private Map<String, Object> partialHierarchyAnswers() {
        return Map.of("D1_M1_101_1001", 1, "D1_M1_102_1003", 5,
                "D1_M2_103_1004", 5, "D2_M3_104_1005", 5);
    }

    @Test
    void completionUsesDirectChildIncludedCountsAndWeightedCoverageRatherThanDescendantTotals() throws Exception {
        MaturityModel model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        var module = dimension.getModules().getFirst();
        var practice = module.getPractices().getFirst();
        practice.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        practice.setWeight(3.0);
        practice.getQuestions().getFirst().setWeight(9.0);
        practice.getQuestions().getFirst().setRequired(true);
        practice.setMinimumCoverage(90.0);
        practice.setMinimumIncludedCount(50.0);
        module.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        module.setMinimumCoverage(62.5);
        dimension.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        AssessmentResponse response = submitForGating(model, partialHierarchyAnswers());
        var p = element(response, "practice", "P1");
        assertEquals(50.0, p.includedCount());
        assertEquals(90.0, p.coverage());
        assertEquals("computed", p.state());
        var m = element(response, "module", "M1");
        assertEquals(75.0, m.includedCount());
        assertEquals(62.5, m.coverage());
        assertEquals("computed", m.state());
        assertEquals(87.5, element(response, "dimension", "D1").includedCount());
        assertEquals(87.5, element(response, "dimension", "D1").coverage());
        assertEquals(93.75, response.getIncludedCount());
        assertEquals(93.75, response.getCoverage());
        assertEquals(0.0, element(response, "question", "Q1002").includedCount());
        var stored = new ObjectMapper().readValue(new ObjectMapper().writeValueAsString(response.getElementResults()),
                new com.fasterxml.jackson.core.type.TypeReference<List<com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult>>() {});
        assertEquals(response.getElementResults(), stored);
    }

    @Test
    void withheldChildCountsAsZeroForCompletionAndDoesNotContributeItsScore() {
        MaturityModel model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        var module = dimension.getModules().getFirst();
        var practice = module.getPractices().getFirst();
        practice.setMinimumIncludedCount(51.0);
        practice.setWeight(3.0);
        module.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        module.setMinimumIncludedCount(50.0);
        module.setMinimumCoverage(25.0);
        dimension.setMinimumIncludedCount(75.0);
        AssessmentResponse response = submitForGating(model, partialHierarchyAnswers());
        var p = element(response, "practice", "P1");
        assertEquals("withheld", p.state());
        assertNull(p.normalizedScore());
        assertEquals(50.0, p.includedCount());
        var m = element(response, "module", "M1");
        assertEquals(50.0, m.includedCount());
        assertEquals(25.0, m.coverage());
        assertEquals(1.0, m.normalizedScore());
        assertEquals("computed", m.state());
        assertEquals(75.0, element(response, "dimension", "D1").includedCount());
        assertEquals(100.0, response.getDimensionResults().getFirst().getPercentageScore());
    }

    @Test
    void withholdingCanCascadeAndWithheldDimensionsAreExcludedFromTheOverallScore() {
        MaturityModel model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        var module = dimension.getModules().getFirst();
        module.getPractices().getFirst().setMinimumIncludedCount(51.0);
        module.setMinimumIncludedCount(51.0);
        dimension.setMinimumIncludedCount(60.0);
        dimension.setWeight(3.0);
        model.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        AssessmentResponse response = submitForGating(model, partialHierarchyAnswers());
        assertEquals("withheld", element(response, "module", "M1").state());
        var d = response.getDimensionResults().getFirst();
        assertEquals("withheld", d.getScoreState());
        assertEquals(50.0, d.getIncludedCount());
        assertNull(d.getAverageScore());
        assertNull(d.getPercentageScore());
        assertNull(d.getMaturityLevel());
        assertNull(d.getMaturityLevelNumber());
        assertEquals(5.0, response.getOverallAverage());
        assertEquals(50.0, response.getIncludedCount());
        assertEquals(25.0, response.getCoverage());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.EnumSource(AggregationRule.class)
    void countMinimumAppliesToEveryMethodButCoverageMinimumOnlyToWeightedMean(AggregationRule rule) {
        MaturityModel model = booleanScoringModel();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        practice.setAggregationRule(rule);
        practice.setMinimumCoverage(99.0);
        practice.setMinimumIncludedCount(50.0);
        AssessmentResponse response = submitForGating(model, Map.of("D1_M1_101_1001", true));
        var result = element(response, "practice", "P1");
        assertEquals(50.0, result.includedCount());
        assertEquals(50.0, result.coverage());
        assertEquals(rule == AggregationRule.WEIGHTED_AVERAGE ? "withheld" : "computed", result.state());
    }

    @Test
    void zeroWeightsFallBackToCountCoverageAndNoScoresWithholdsEvenWithDisabledMinima() {
        MaturityModel model = booleanScoringModel();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        practice.getQuestions().forEach(question -> question.setWeight(0.0));
        AssessmentResponse response = submitForGating(model, Map.of("D1_M1_101_1001", true));
        assertEquals(50.0, element(response, "practice", "P1").coverage());
        response = submitForGating(model, Map.of());
        assertEquals("withheld", response.getScoreState());
        assertNull(response.getOverallAverage());
        assertNull(response.getOverallMaturityLevel());
        assertNull(response.getOverallPercentageScore());
        assertEquals(0.0, response.getIncludedCount());
    }

    @Test
    void untriggeredQuestionsAreOmittedWhileVisibleNaAnswersCountAsAnswered() {
        MaturityModel model = booleanScoringModel();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        var parent = practice.getQuestions().getFirst();
        var child = practice.getQuestions().getLast();
        child.setDependsOnQuestion(parent);
        var condition = new com.master_thesis.maturity_assessment.maturity_models.dto.DependencyCondition();
        condition.setType("boolean"); condition.setAnswers(List.of(true)); child.setDependencyCondition(condition);
        practice.setMinimumIncludedCount(100.0);
        AssessmentResponse response = submitForGating(model, Map.of("D1_M1_101_1001", false));
        assertEquals(100.0, element(response, "practice", "P1").includedCount());
        assertFalse(response.getElementResults().stream().anyMatch(result -> "Q1002".equals(result.questionCode())));
        parent.setAllowNotApplicable(true); parent.setNotApplicableScore(0.0);
        response = submitForGating(model, Map.of("D1_M1_101_1001", Map.of("notApplicable", true)));
        assertEquals(100.0, element(response, "practice", "P1").includedCount());
        assertEquals(0.0, element(response, "practice", "P1").normalizedScore());
        assertEquals("computed", response.getScoreState());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"any,computed,true", "every,computed,false", "no,computed,false",
            "any,withheld,true", "every,withheld,false", "no,withheld,false"})
    void childStateQuantifiersEvaluateMixedVisibleChildren(String quantifier, String state, boolean matches) {
        MaturityModel model = hierarchicalAggregationModel();
        var target = model.getDimensions().getFirst().getModules().getFirst();
        target.getPractices().getFirst().setMinimumIncludedCount(51.0);
        target.setChildStateGatingRules(List.of(new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule(quantifier, state, "flagForReview")));
        AssessmentResponse response = submitForGating(model, partialHierarchyAnswers());
        var result = element(response, "module", "M1");
        assertEquals(matches ? "flagForReview" : "computed", result.state());
        assertEquals(1.0, result.normalizedScore());
        assertEquals(50.0, result.includedCount());
    }

    @Test
    void flaggedChildrenKeepTheirScoresAndMatchComputedRulesAtTheNextLevel() {
        MaturityModel model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        var target = dimension.getModules().getFirst();
        target.setChildStateGatingRules(List.of(new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("every", "computed", "flagForReview")));
        dimension.setChildStateGatingRules(List.of(new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("every", "computed", "flagForReview")));
        AssessmentResponse response = submitForGating(model, partialHierarchyAnswers());
        assertEquals("flagForReview", element(response, "module", "M1").state());
        assertEquals("flagForReview", element(response, "dimension", "D1").state());
        assertEquals(1.0, element(response, "dimension", "D1").normalizedScore());
        assertEquals(87.5, element(response, "dimension", "D1").includedCount());
        assertNotNull(response.getDimensionResults().getFirst().getMaturityLevel());
        assertEquals(5.0, response.getOverallAverage());
    }

    @Test
    void withholdingWinsOverFlagsRegardlessOfRuleOrderAndMinimumFailures() {
        MaturityModel model = hierarchicalAggregationModel();
        var target = model.getDimensions().getFirst().getModules().getFirst();
        var flag = new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("any", "computed", "flagForReview");
        var withhold = new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("no", "withheld", "withheld");
        for (var rules : List.of(List.of(flag, withhold), List.of(withhold, flag))) {
            target.setChildStateGatingRules(rules);
            var result = element(submitForGating(model, partialHierarchyAnswers()), "module", "M1");
            assertEquals("withheld", result.state()); assertNull(result.normalizedScore());
        }
        target.setChildStateGatingRules(List.of(flag));
        target.setMinimumIncludedCount(100.0);
        assertEquals("withheld", element(submitForGating(model, partialHierarchyAnswers()), "module", "M1").state());
    }

    @Test
    void stateRulesIgnoreHiddenChildrenAndUnansweredQuestionsDoNotMatchComputed() {
        MaturityModel model = booleanScoringModel();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        var rule = new com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule("every", "computed", "flagForReview");
        practice.setChildStateGatingRules(List.of(rule));
        assertEquals("computed", element(submitForGating(model, Map.of("D1_M1_101_1001", true)), "practice", "P1").state());
        model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        dimension.getModules().getLast().setVisible(false);
        dimension.setChildStateGatingRules(List.of(rule));
        var answers = new java.util.HashMap<String, Object>(partialHierarchyAnswers());
        answers.remove("D1_M2_103_1004");
        assertEquals("flagForReview", element(submitForGating(model, answers), "dimension", "D1").state());
    }

    private com.master_thesis.maturity_assessment.maturity_models.models.ConditionalGatingRule conditionalRule(String code, String field, String operator, String rightJson, String effect) throws Exception {
        return new ObjectMapper().readValue("""
                {"version":1,"effect":"%s","when":{"kind":"and","conditions":[
                  {"kind":"children","quantifier":"any","selection":{"codes":["%s"]},
                   "where":{"kind":"and","conditions":[{"kind":"comparison","field":"%s","operator":"%s","right":%s}]}}
                ]}}
                """.formatted(effect, code, field, operator, rightJson), com.master_thesis.maturity_assessment.maturity_models.models.ConditionalGatingRule.class);
    }

    @Test
    void conditionalGatingReadsFinalDirectChildScoresAndWithholdsBeforeParentAggregation() throws Exception {
        MaturityModel model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        var target = dimension.getModules().getFirst();
        target.setConditionalGatingRules(List.of(conditionalRule("D1.M1.P1", "score", "<",
                "{\"kind\":\"field\",\"code\":\"D1.M1.P2\",\"field\":\"score\"}", "withheld")));
        var response = submitForGating(model, partialHierarchyAnswers());
        assertEquals("withheld", element(response, "module", "M1").state());
        assertNull(element(response, "module", "M1").normalizedScore());
        assertEquals(50.0, element(response, "dimension", "D1").includedCount());
        assertEquals(1.0, element(response, "dimension", "D1").normalizedScore());
    }

    @Test
    void conditionalAnswerRulesUseTheRawAnswerRatherThanItsAssignedScore() throws Exception {
        MaturityModel model = booleanScoringModel();
        var p = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        // Q1002 is configured with false as its correct answer; its raw false answer scores 1.
        p.setConditionalGatingRules(List.of(conditionalRule("D1.M1.P1.Q1002", "answer", "==",
                "{\"kind\":\"literal\",\"value\":false}", "flagForReview")));
        var response = submitForGating(model, Map.of("D1_M1_101_1001", true, "D1_M1_101_1002", false));
        assertEquals("flagForReview", element(response, "practice", "P1").state());
        assertEquals(1.0, element(response, "practice", "P1").normalizedScore());
        assertEquals(100.0, response.getIncludedCount());
        p.setMinimumIncludedCount(100.0);
        response = submitForGating(model, Map.of("D1_M1_101_1002", false));
        assertEquals("withheld", element(response, "practice", "P1").state()); // minimum wins over flag
    }

    @Test
    void conditionalAnswerRulesDistinguishOptionsWithIdenticalScoresAndExcludeUnpresentedQuestions() throws Exception {
        MaturityModel model = booleanScoringModel();
        var p = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        var parent = p.getQuestions().getFirst(); parent.setType("multiple_choice");
        parent.setChoiceOptions("[{\"id\":\"a\",\"label\":\"First\",\"score\":0.5},{\"id\":\"b\",\"label\":\"Second\",\"score\":0.5}]");
        p.setConditionalGatingRules(List.of(conditionalRule("D1.M1.P1.Q1001", "answer", "==", "{\"kind\":\"literal\",\"value\":\"b\"}", "withheld")));
        var draft = draftAssessment();
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        when(assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(USER_ID, MODEL_ID, AssessmentStatus.DRAFT)).thenReturn(Optional.of(draft));
        when(dimensionResultRepository.findByAssessmentId(ASSESSMENT_ID)).thenReturn(List.of());
        var incoming = request(Map.of("D1_M1_101_1001", 0.5));
        incoming.getQuestionResponses().get("D1_M1_101_1001").setChoiceIndex(0);
        assertEquals("computed", element(assessmentService.createAssessment(incoming, user), "practice", "P1").state());
        incoming.getQuestionResponses().get("D1_M1_101_1001").setChoiceIndex(1);
        assertEquals("withheld", element(assessmentService.createAssessment(incoming, user), "practice", "P1").state());
    }

    @Test
    void scoreLimitsApplyAtEveryScopeAndParentConditionsReadLimitedScores() throws Exception {
        var model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        var module = dimension.getModules().getFirst();
        var practice = module.getPractices().getFirst();
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        practice.setChildStateGatingRules(List.of(flag));
        practice.setScoreLimits(List.of(new ScoreLimit("floor", 0.4, flag, null)));
        module.setChildStateGatingRules(List.of(flag));
        module.setScoreLimits(List.of(new ScoreLimit("ceiling", 0.555, flag, null)));
        var parentRule = conditionalRule("D1.M1", "score", "==", "{\"kind\":\"literal\",\"value\":0.555}", "flagForReview");
        dimension.setConditionalGatingRules(List.of(parentRule));
        dimension.setScoreLimits(List.of(new ScoreLimit("floor", 0.655, null, parentRule)));
        var response = submitForGating(model, partialHierarchyAnswers());
        assertEquals(0.4, element(response, "practice", "P1").normalizedScore());
        assertEquals(0.555, element(response, "module", "M1").normalizedScore());
        assertEquals(0.655, element(response, "dimension", "D1").normalizedScore());
        assertEquals("flagForReview", element(response, "dimension", "D1").state());
        assertEquals(87.5, element(response, "dimension", "D1").includedCount());
        assertEquals(65.5, response.getDimensionResults().getFirst().getPercentageScore());
    }

    @Test
    void combinedScoreLimitsApplyAtEveryScopeAndParentConditionsReadLimitedScores() throws Exception {
        var model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        var module = dimension.getModules().getFirst();
        var practice = module.getPractices().getFirst();
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        practice.setChildStateGatingRules(List.of(flag));
        practice.setScoreLimits(List.of(new ScoreLimit("both", 0.4, flag, null, 0.45)));
        module.setChildStateGatingRules(List.of(flag));
        module.setScoreLimits(List.of(new ScoreLimit("both", 0.1, flag, null, 0.555)));
        var parentRule = conditionalRule("D1.M1", "score", "==", "{\"kind\":\"literal\",\"value\":0.555}", "flagForReview");
        dimension.setConditionalGatingRules(List.of(parentRule));
        dimension.setScoreLimits(List.of(new ScoreLimit("both", 0.655, null, parentRule, 0.8)));
        var response = submitForGating(model, partialHierarchyAnswers());
        assertEquals(0.4, element(response, "practice", "P1").normalizedScore());
        assertEquals(0.555, element(response, "module", "M1").normalizedScore());
        assertEquals(0.655, element(response, "dimension", "D1").normalizedScore());
        assertEquals("flagForReview", element(response, "dimension", "D1").state());
        assertEquals(87.5, element(response, "dimension", "D1").includedCount());
        assertEquals(65.5, response.getDimensionResults().getFirst().getPercentageScore());
    }

    @Test
    void conflictingActiveLimitsWithholdAndAreExcludedFromParentsButEqualBoundsAreValid() {
        var model = hierarchicalAggregationModel();
        var target = model.getDimensions().getFirst().getModules().getFirst();
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        target.setChildStateGatingRules(List.of(flag));
        target.setScoreLimits(List.of(new ScoreLimit("floor", 0.8, flag, null), new ScoreLimit("ceiling", 0.2, flag, null)));
        var response = submitForGating(model, partialHierarchyAnswers());
        assertEquals("withheld", element(response, "module", "M1").state());
        assertNull(element(response, "module", "M1").normalizedScore());
        assertEquals(1.0, element(response, "dimension", "D1").normalizedScore());
        assertEquals(50.0, element(response, "dimension", "D1").includedCount());
        target.setScoreLimits(List.of(new ScoreLimit("floor", 0.555, flag, null), new ScoreLimit("ceiling", 0.555, flag, null)));
        response = submitForGating(model, partialHierarchyAnswers());
        assertEquals(0.555, element(response, "module", "M1").normalizedScore());
        assertEquals("flagForReview", element(response, "module", "M1").state());
    }

    @Test
    void unmatchedLimitRulesDoNotAffectScoresAndWithholdAlwaysWins() {
        var model = hierarchicalAggregationModel();
        var target = model.getDimensions().getFirst().getModules().getFirst();
        var unmatched = new ChildStateGatingRule("any", "withheld", "flagForReview");
        target.setChildStateGatingRules(List.of(unmatched));
        target.setScoreLimits(List.of(new ScoreLimit("floor", 0.9, unmatched, null), new ScoreLimit("ceiling", 0.1, unmatched, null)));
        var response = submitForGating(model, partialHierarchyAnswers());
        assertEquals(1.0, element(response, "module", "M1").normalizedScore());
        assertEquals("computed", element(response, "module", "M1").state());
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        var withhold = new ChildStateGatingRule("no", "withheld", "withheld");
        target.setScoreLimits(List.of(new ScoreLimit("floor", 1.0, flag, null)));
        for (var rules : List.of(List.of(flag, withhold), List.of(withhold, flag))) {
            target.setChildStateGatingRules(rules);
            var result = element(submitForGating(model, partialHierarchyAnswers()), "module", "M1");
            assertNull(result.normalizedScore()); assertEquals("withheld", result.state());
        }
        target.setChildStateGatingRules(List.of(flag)); target.setMinimumIncludedCount(100.0);
        assertNull(element(submitForGating(model, partialHierarchyAnswers()), "module", "M1").normalizedScore());
    }

    @Test
    void floorsCannotCreateMissingScoresAndStaleLinksCannotChangeScores() {
        var model = hierarchicalAggregationModel();
        var target = model.getDimensions().getFirst().getModules().getFirst();
        var flag = new ChildStateGatingRule("no", "computed", "flagForReview");
        target.setChildStateGatingRules(List.of(flag));
        target.setScoreLimits(List.of(new ScoreLimit("floor", 1.0, flag, null)));
        var result = element(submitForGating(model, Map.of()), "module", "M1");
        assertNull(result.normalizedScore()); assertEquals("withheld", result.state());
        target.setChildStateGatingRules(List.of(new ChildStateGatingRule("any", "computed", "flagForReview")));
        result = element(submitForGating(model, partialHierarchyAnswers()), "module", "M1");
        assertNull(result.normalizedScore()); assertEquals("withheld", result.state());
    }

    @Test
    void limitsFromStateAndConditionalFlagsCombineOnlyWhenTheirOwnRulesMatch() throws Exception {
        var model = hierarchicalAggregationModel();
        var target = model.getDimensions().getFirst().getModules().getFirst();
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        var lowChild = conditionalRule("D1.M1.P1", "score", "<", "{\"kind\":\"literal\",\"value\":0.5}", "flagForReview");
        var highChild = conditionalRule("D1.M1.P1", "score", ">", "{\"kind\":\"literal\",\"value\":0.5}", "flagForReview");
        target.setChildStateGatingRules(List.of(flag));
        target.setConditionalGatingRules(List.of(lowChild, highChild));
        target.setScoreLimits(List.of(new ScoreLimit("floor", 0.4, flag, null),
                new ScoreLimit("ceiling", 0.6, null, lowChild), new ScoreLimit("ceiling", 0.2, null, highChild)));
        var result = element(submitForGating(model, partialHierarchyAnswers()), "module", "M1");
        assertEquals("flagForReview", result.state()); assertEquals(0.6, result.normalizedScore());
        target.setScoreLimits(List.of(new ScoreLimit("floor", 0.8, flag, null), new ScoreLimit("ceiling", 0.6, null, lowChild)));
        result = element(submitForGating(model, partialHierarchyAnswers()), "module", "M1");
        assertEquals("withheld", result.state()); assertNull(result.normalizedScore());
    }

    @Test
    void conflictingDimensionLimitsRemoveMaturityLevelsAndWithholdTheOverallResult() {
        var model = hierarchicalAggregationModel();
        var dimension = model.getDimensions().getFirst();
        model.setDimensions(List.of(dimension));
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        dimension.setChildStateGatingRules(List.of(flag));
        dimension.setScoreLimits(List.of(new ScoreLimit("floor", 0.9, flag, null), new ScoreLimit("ceiling", 0.1, flag, null)));
        var answers = new java.util.HashMap<>(partialHierarchyAnswers()); answers.remove("D2_M3_104_1005");
        var response = submitForGating(model, answers);
        var result = response.getDimensionResults().getFirst();
        assertEquals("withheld", result.getScoreState());
        assertNull(result.getAverageScore()); assertNull(result.getPercentageScore());
        assertNull(result.getMaturityLevelNumber()); assertNull(result.getMaturityLevel());
        assertEquals(87.5, result.getIncludedCount());
        assertEquals("withheld", response.getScoreState());
        assertNull(element(response, "global", null).normalizedScore());
        assertNull(response.getOverallAverage()); assertNull(response.getOverallPercentageScore()); assertNull(response.getOverallMaturityLevel());
    }

    @Test
    void preciseLimitsApplyForEveryAggregationMethodAndZeroIsAUsableScore() {
        for (var aggregation : AggregationRule.values()) {
            var model = hierarchicalAggregationModel();
            var target = model.getDimensions().getFirst().getModules().getFirst();
            var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
            target.setAggregationRule(aggregation); target.setChildStateGatingRules(List.of(flag));
            target.setScoreLimits(List.of(new ScoreLimit("floor", 0.555, flag, null), new ScoreLimit("ceiling", 0.555, flag, null)));
            var result = element(submitForGating(model, partialHierarchyAnswers()), "module", "M1");
            assertEquals("flagForReview", result.state(), aggregation.name()); assertEquals(0.555, result.normalizedScore(), aggregation.name());
        }
        var model = hierarchicalAggregationModel();
        var target = model.getDimensions().getFirst().getModules().getFirst();
        var flag = new ChildStateGatingRule("any", "computed", "flagForReview");
        target.setChildStateGatingRules(List.of(flag)); target.setScoreLimits(List.of(new ScoreLimit("ceiling", 0.0, flag, null)));
        var response = submitForGating(model, partialHierarchyAnswers());
        assertEquals(0.0, element(response, "module", "M1").normalizedScore());
        assertEquals(0.0, element(response, "dimension", "D1").normalizedScore());
        assertEquals("computed", element(response, "dimension", "D1").state());
    }

    private void branchOnTopAnswer(Practice practice, Double hiddenScore) throws Exception {
        var child = practice.getQuestions().get(1);
        child.setBranchingRule(new com.master_thesis.maturity_assessment.maturity_models.models.BranchingRule(1,
                new ObjectMapper().readTree("{\"kind\":\"parent\",\"code\":\"" + practice.getQuestions().getFirst().getCode()
                        + "\",\"predicate\":{\"kind\":\"in\",\"values\":[5]}}")));
        child.setHiddenScore(hiddenScore);
    }

    @Test
    void hiddenDefaultsEnterCoverageScoreGatesAndLimitsWithoutBecomingAnswers() throws Exception {
        var model = hierarchicalAggregationModel();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        practice.setAggregationRule(AggregationRule.AVERAGE);
        branchOnTopAnswer(practice, 0.6);
        var flag = conditionalRule("D1.M1.P1.Q1002", "score", "<", "{\"kind\":\"literal\",\"value\":0.7}", "flagForReview");
        practice.setConditionalGatingRules(List.of(flag));
        practice.setScoreLimits(List.of(new com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit("floor", 0.4, null, flag)));
        var response = submitForGating(model, Map.of("D1_M1_101_1001", 1));
        var child = element(response, "question", "Q1002");
        assertEquals(0.6, child.normalizedScore()); assertEquals(false, child.visible()); assertEquals("default", child.scoreSource());
        assertEquals(100, child.coverage());
        var result = element(response, "practice", "P1");
        assertEquals(0.4, result.normalizedScore()); assertEquals(100, result.coverage());
        assertEquals("flagForReview", result.state());
    }

    @Test
    void visibleOptionalMissingStillReducesCoverageWhileHiddenUnscoredChildIsExcluded() throws Exception {
        var model = hierarchicalAggregationModel();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        practice.setAggregationRule(AggregationRule.WEIGHTED_AVERAGE);
        branchOnTopAnswer(practice, null);
        var response = submitForGating(model, Map.of("D1_M1_101_1001", 1));
        assertEquals(100, element(response, "practice", "P1").coverage());
        assertEquals(0, element(response, "practice", "P1").normalizedScore());
        response = submitForGating(model, Map.of("D1_M1_101_1001", 5));
        assertEquals(50, element(response, "practice", "P1").coverage());
        assertEquals(1, element(response, "practice", "P1").normalizedScore());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.EnumSource(AggregationRule.class)
    void zeroHiddenDefaultParticipatesForEveryAggregationMethod(AggregationRule method) throws Exception {
        var model = hierarchicalAggregationModel();
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        practice.setAggregationRule(method);
        branchOnTopAnswer(practice, 0.0);
        var response = submitForGating(model, Map.of("D1_M1_101_1001", 1));
        assertEquals(0, element(response, "practice", "P1").normalizedScore());
        assertEquals(100, element(response, "practice", "P1").coverage());
        assertEquals("computed", element(response, "question", "Q1002").state());
    }

    @Test
    void reviewedScoresDoNotChangeBranchingOrOverwriteHiddenDefaults() throws Exception {
        var model = booleanScoringModel(); model.setAutoEvaluated(false);
        var practice = model.getDimensions().getFirst().getModules().getFirst().getPractices().getFirst();
        practice.setAggregationRule(AggregationRule.AVERAGE);
        practice.getQuestions().get(1).setBranchingRule(new com.master_thesis.maturity_assessment.maturity_models.models.BranchingRule(1,
                new ObjectMapper().readTree("{\"kind\":\"parent\",\"code\":\"Q1001\",\"predicate\":{\"kind\":\"in\",\"values\":[true]}}")));
        practice.getQuestions().get(1).setHiddenScore(0.6);
        var assessment = pendingAssessment("{}");
        var row = questionRow(assessment, "D1_M1_101_1001", false, 0);
        when(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(row));
        when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        when(maturityModelRepository.findById(MODEL_ID)).thenReturn(Optional.of(model));
        var review = new QuestionEvaluationRequest(); review.setValidationStatus("ADJUSTED"); review.setManualScore(1.0); review.setReviewerNote("Reviewed evidence");
        var request = new ManualEvaluationRequest(); request.setQuestionEvaluations(Map.of("D1_M1_101_1001",review));
        var response = assessmentService.evaluateAssessment(ASSESSMENT_ID, request, user);
        assertEquals(0.8, element(response,"practice","P1").normalizedScore());
        assertEquals(false, element(response,"question","Q1002").visible());
        assertEquals(0.6, element(response,"question","Q1002").normalizedScore());
    }

    private Question question(Long id) {
        Question question = new Question();
        question.setId(id);
        question.setCode("Q" + id);
        question.setText("Question " + id);
        question.setType("likert");
        question.setWeight(1.0);
        question.setRequired(false);
        return question;
    }



    private Practice practice(Long id, String code, Question... questions) {
        Practice practice = new Practice();
        practice.setId(id);
        practice.setCode(code);
        practice.setName(code);
        practice.setWeight(1.0);
        practice.setQuestions(List.of(questions));
        for (Question question : questions) {
            question.setPractice(practice);
        }
        return practice;
    }

    private Module module(String code, Practice... practices) {
        Module module = new Module();
        module.setCode(code);
        module.setName(code);
        module.setWeight(1.0);
        module.setPractices(List.of(practices));
        for (Practice practice : practices) {
            practice.setModule(module);
        }
        return module;
    }

    private Dimension dimension(String code, Module... modules) {
        Dimension dimension = new Dimension();
        dimension.setDimensionId(code);
        dimension.setName(code);
        dimension.setDescription(code + " description");
        dimension.setWeight(1.0);
        dimension.setModules(List.of(modules));
        for (Module module : modules) {
            module.setDimension(dimension);
        }
        return dimension;
    }

    private MaturityModel autoModelWithRequiredBooleanDependency() {
        Question parent = new Question();
        parent.setId(1001L);
        parent.setCode("Q1");
        parent.setText("Is the process enabled?");
        parent.setType("boolean");
        parent.setWeight(1.0);
        parent.setRequired(true);

        Question child = new Question();
        child.setId(1002L);
        child.setCode("Q2");
        child.setText("Is the enabled process documented?");
        child.setType("boolean");
        child.setWeight(1.0);
        child.setRequired(true);
        child.setDependsOnQuestion(parent);

        Practice practice = new Practice();
        practice.setId(101L);
        practice.setName("Process management");
        practice.setWeight(1.0);
        practice.setQuestions(List.of(parent, child));
        parent.setPractice(practice);
        child.setPractice(practice);

        Module module = new Module();
        module.setCode("M1");
        module.setName("Management");
        module.setPractices(List.of(practice));
        practice.setModule(module);

        Dimension dimension = new Dimension();
        dimension.setDimensionId("D1");
        dimension.setName("Governance");
        dimension.setDescription("Governance maturity");
        dimension.setModules(List.of(module));
        module.setDimension(dimension);

        MaturityModel model = model(true);
        model.setDimensions(List.of(dimension));
        dimension.setMaturityModel(model);
        return model;
    }

    private MaturityModel autoModelWithNestedRequiredBooleanDependency() {
        MaturityModel model = autoModelWithRequiredBooleanDependency();
        Practice practice = model.getDimensions().getFirst()
                .getModules().getFirst()
                .getPractices().getFirst();
        Question intermediate = practice.getQuestions().get(1);

        Question nestedChild = new Question();
        nestedChild.setId(1003L);
        nestedChild.setCode("Q3");
        nestedChild.setText("Is the documented process reviewed?");
        nestedChild.setType("boolean");
        nestedChild.setWeight(1.0);
        nestedChild.setRequired(true);
        nestedChild.setDependsOnQuestion(intermediate);
        nestedChild.setPractice(practice);

        practice.setQuestions(List.of(
                practice.getQuestions().getFirst(),
                intermediate,
                nestedChild
        ));
        return model;
    }

    private MaturityModel manualModelWithEvidenceBooleanQuestion() {
        Question question = new Question();
        question.setId(1001L);
        question.setText("Is evidence retained?");
        question.setType("boolean");
        question.setWeight(1.0);

        Practice practice = new Practice();
        practice.setId(101L);
        practice.setName("Evidence management");
        practice.setWeight(1.0);
        practice.setQuestions(List.of(question));

        Module module = new Module();
        module.setCode("M1");
        module.setName("Management");
        module.setPractices(List.of(practice));

        Dimension dimension = new Dimension();
        dimension.setDimensionId("D1");
        dimension.setName("Governance");
        dimension.setDescription("Governance maturity");
        dimension.setModules(List.of(module));

        MaturityModel model = model(false);
        model.setDimensions(List.of(dimension));
        return model;
    }

    private MaturityModel autoModelWithNumericQuestion() throws Exception {
        Question question = new Question();
        question.setId(1001L);
        question.setText("How much?");
        question.setType("numeric");
        question.setWeight(1.0);
        question.setRangeMin(0);
        question.setRangeMax(100);
        question.setRangeHighValueIsMaximum(true);

        Practice practice = new Practice();
        practice.setId(101L);
        practice.setName("Measurement");
        practice.setWeight(1.0);
        practice.setQuestions(List.of(question));

        Module module = new Module();
        module.setCode("M1");
        module.setName("Management");
        module.setPractices(List.of(practice));

        Dimension dimension = new Dimension();
        dimension.setDimensionId("D1");
        dimension.setName("Governance");
        dimension.setDescription("Governance maturity");
        dimension.setModules(List.of(module));

        MaturityModel model = model(true);
        model.setDimensions(List.of(dimension));
        model.setLevels(List.of(level(model, 1), level(model, 2), level(model, 3)));
        return model;
    }

    private MaturityLevel level(MaturityModel model, int number) {
        MaturityLevel level = new MaturityLevel();
        level.setNumber(number);
        level.setLevelNumber(number);
        level.setName("Level " + number);
        level.setMaturityModel(model);
        return level;
    }
}
