package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import com.master_thesis.maturity_assessment.maturity_models.services.EvidenceApplicability;
import com.master_thesis.maturity_assessment.maturity_models.services.QuestionBranching;
import com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule;
import com.master_thesis.maturity_assessment.maturity_models.models.ConditionalGatingRule;
import com.master_thesis.maturity_assessment.maturity_models.services.ConditionalGating;
import com.master_thesis.maturity_assessment.maturity_models.services.ScoreLimits;
import com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit;
import com.master_thesis.maturity_assessment.assessments.dto.AssessmentRequest;
import com.master_thesis.maturity_assessment.assessments.dto.AssessmentResponse;
import com.master_thesis.maturity_assessment.assessments.dto.EvidenceDTO;
import com.master_thesis.maturity_assessment.assessments.dto.DimensionResultResponse;
import com.master_thesis.maturity_assessment.assessments.dto.ManualEvaluationRequest;
import com.master_thesis.maturity_assessment.assessments.dto.QuestionEvaluationRequest;
import com.master_thesis.maturity_assessment.assessments.dto.QuestionEvaluationResponse;
import com.master_thesis.maturity_assessment.assessments.dto.QuestionResponseRequest;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentProfiling;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.models.DimensionResult;
import com.master_thesis.maturity_assessment.assessments.models.Evidence;
import com.master_thesis.maturity_assessment.assessments.models.EvidenceType;
import com.fasterxml.jackson.databind.JsonNode;
import com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluation;
import com.master_thesis.maturity_assessment.assessments.models.QuestionEvaluationStatus;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.auth.models.UserRole;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.utils.RoleUtils;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.repository.DimensionResultRepository;
import com.master_thesis.maturity_assessment.assessments.repository.EvidenceRepository;
import com.master_thesis.maturity_assessment.assessments.repository.QuestionEvaluationRepository;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityLevel;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.Dimension;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult;
import com.master_thesis.maturity_assessment.maturity_models.services.MaturityScoringService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import com.master_thesis.maturity_assessment.config.TextLimits;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.maturity_models.dto.QuestionChoiceDTO;
import com.master_thesis.maturity_assessment.maturity_models.services.QuestionDependencies;
import com.master_thesis.maturity_assessment.maturity_models.services.NotApplicableAnswers;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AssessmentService {

    // Raw values remain available for scoring; option identity is retained for activation.
    private static class ResponseValues extends LinkedHashMap<String, Object> {
        private final Map<Long, QuestionDependencies.Answer> answers = new HashMap<>();
        private final Map<Long, Boolean> visibility = new HashMap<>();
    }

    private final AssessmentRepository assessmentRepository;
    private final DimensionResultRepository dimensionResultRepository;
    private final MaturityModelRepository maturityModelRepository;
    private final EvidenceRepository evidenceRepository;
    private final QuestionEvaluationRepository questionEvaluationRepository;
    private final UserRepository userRepository;
    private final MaturityScoringService maturityScoringService;
    private final ObjectMapper objectMapper;
    private final EvidenceLifecycleService evidenceLifecycleService;
    private final AssessmentAuditService auditService;
    private final com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess assessmentAccess;

    // Inner class to store question metadata
    private static class QuestionInfo {
        private boolean allowNotApplicable;
        private Double notApplicableScore;
        private List<QuestionChoiceDTO> selectionOptions;
        private List<QuestionChoiceDTO> choiceOptions;
        private final String type;
        private final Long questionId;
        private final String dimensionId;
        private final String moduleCode;
        private final String practiceId;
        private final Boolean booleanCorrectAnswer;
        /** Non-null for multiple_choice: valid normalized response scores. */
        private final Set<Double> multipleChoiceAllowedScores;
        private final int maxLevelNumber;
        private final int scalePointCount;
        private final boolean scaleHighPointIsMaximum;
        private final int rangeMin;
        private final int rangeMax;
        private final boolean rangeHighValueIsMaximum;

        public QuestionInfo(
                String type,
                Long questionId,
                String dimensionId,
                String moduleCode,
                String practiceId,
                Boolean booleanCorrectAnswer,
                Set<Double> multipleChoiceAllowedScores,
                int maxLevelNumber,
                int scalePointCount,
                boolean scaleHighPointIsMaximum,
                int rangeMin,
                int rangeMax,
                boolean rangeHighValueIsMaximum
        ) {
            this.type = type;
            this.questionId = questionId;
            this.dimensionId = dimensionId;
            this.moduleCode = moduleCode;
            this.practiceId = practiceId;
            this.booleanCorrectAnswer = booleanCorrectAnswer;
            this.multipleChoiceAllowedScores = multipleChoiceAllowedScores;
            this.maxLevelNumber = maxLevelNumber;
            this.scalePointCount = scalePointCount;
            this.scaleHighPointIsMaximum = scaleHighPointIsMaximum;
            this.rangeMin = rangeMin;
            this.rangeMax = rangeMax;
            this.rangeHighValueIsMaximum = rangeHighValueIsMaximum;
        }

        public String getType() {
            return type;
        }

        public Long getQuestionId() {
            return questionId;
        }

        public String getDimensionId() {
            return dimensionId;
        }

        public String getModuleCode() {
            return moduleCode;
        }

        public String getPracticeId() {
            return practiceId;
        }

        public boolean getBooleanCorrectAnswer() {
            return booleanCorrectAnswer == null || booleanCorrectAnswer;
        }

        public Set<Double> getMultipleChoiceAllowedScores() {
            return multipleChoiceAllowedScores;
        }

        public int getMaxLevelNumber() {
            return maxLevelNumber;
        }

        public int getScalePointCount() {
            return scalePointCount;
        }

        public boolean isScaleHighPointMaximum() {
            return scaleHighPointIsMaximum;
        }

        public int getRangeMin() {
            return rangeMin;
        }

        public int getRangeMax() {
            return rangeMax;
        }

        public boolean isRangeHighValueMaximum() {
            return rangeHighValueIsMaximum;
        }
    }

    /**
     * Loads question metadata from maturity model and creates a map of response keys to question info.
     * Response key format: dimensionId_moduleCode_practiceId_questionId
     */
    @Transactional(readOnly = true)
    private Map<String, QuestionInfo> loadQuestionMetadata(Long maturityModelId) {
        if (maturityModelId == null) {
            return new HashMap<>();
        }

        MaturityModel model = maturityModelRepository.findById(maturityModelId)
                .orElseThrow(() -> new RuntimeException("Maturity model not found with id: " + maturityModelId));

        int maxLevelNumber = maturityScoringService.resolveMaxLevelNumber(model.getLevels());

        Map<String, QuestionInfo> metadataMap = new HashMap<>();

        if (model.getDimensions() != null) {
            for (Dimension dimension : model.getDimensions()) {
                String dimensionId = dimension.getDimensionId();

                if (dimension.getModules() != null) {
                    for (Module module : dimension.getModules()) {
                        if (Boolean.FALSE.equals(module.getVisible())) continue;
                        String moduleCode = module.getCode();

                        if (module.getPractices() != null) {
                            for (Practice practice : module.getPractices()) {
                                // Handle practiceId: could be ID (number) or name (string)
                                // Frontend sends: practice.id || practice.name
                                String practiceId = practice.getId() != null
                                        ? String.valueOf(practice.getId())
                                        : (practice.getName() != null ? practice.getName() : "");

                                if (practice.getQuestions() != null) {
                                    for (Question question : practice.getQuestions()) {
                                        if (question.getId() == null) {
                                            continue; // Skip questions without ID
                                        }
                                        String questionId = String.valueOf(question.getId());
                                        String responseKey = dimensionId + "_" + moduleCode + "_" + practiceId + "_" + questionId;

                                        Set<Double> mcqScores = parseMultipleChoiceAllowedScores(question);
                                        int scalePointCount = resolveScalePointCount(question);
                                        QuestionInfo info = new QuestionInfo(
                                                question.getType(),
                                                question.getId(),
                                                dimensionId,
                                                moduleCode,
                                                practiceId,

                                                question.getBooleanCorrectAnswer(),
                                                mcqScores,
                                                maxLevelNumber,
                                                scalePointCount,
                                                question.getScaleHighPointIsMaximum() == null
                                                        || question.getScaleHighPointIsMaximum(),
                                                question.getRangeMin() == null ? 0 : question.getRangeMin(),
                                                question.getRangeMax() == null ? 100 : question.getRangeMax(),
                                                question.getRangeHighValueIsMaximum() == null
                                                        || question.getRangeHighValueIsMaximum()
                                        );
                                        info.allowNotApplicable = Boolean.TRUE.equals(question.getAllowNotApplicable());
                                        info.notApplicableScore = question.getNotApplicableScore();
                                        if ("multiple_selection".equals(question.getType())) {
                                            try {
                                                info.selectionOptions = objectMapper.readValue(question.getSelectionOptions(),
                                                        new TypeReference<List<QuestionChoiceDTO>>() {});
                                            } catch (Exception e) {
                                                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Invalid selection configuration.");
                                            }
                                        }
                                        if ("multiple_choice".equals(question.getType())) {
                                            try {
                                                info.choiceOptions = objectMapper.readValue(question.getChoiceOptions(),
                                                        new TypeReference<List<QuestionChoiceDTO>>() {});
                                            } catch (Exception e) {
                                                info.choiceOptions = Collections.emptyList();
                                            }
                                        }
                                        metadataMap.put(responseKey, info);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        return metadataMap;
    }

    private int resolveScalePointCount(Question question) {
        Integer pointCount = question.getScalePointCount();
        return pointCount == null ? 5 : Math.max(2, Math.min(100, pointCount));
    }

    private Set<Double> parseMultipleChoiceAllowedScores(Question question) {
        if (question.getType() == null || !"multiple_choice".equalsIgnoreCase(question.getType())) {
            return null;
        }
        String raw = question.getChoiceOptions();
        if (raw == null || raw.isBlank()) {
            return Collections.emptySet();
        }
        try {
            List<QuestionChoiceDTO> choices = objectMapper.readValue(
                    raw,
                    new TypeReference<List<QuestionChoiceDTO>>() {
                    });
            if (choices == null || choices.isEmpty()) {
                return Collections.emptySet();
            }
            Set<Double> scores = new HashSet<>();
            for (QuestionChoiceDTO c : choices) {
                if (c != null && c.getScore() != null) {
                    scores.add(c.getScore());
                }
            }
            return scores;
        } catch (Exception e) {
            return Collections.emptySet();
        }
    }

    /**
     * Converts response value to score based on question type.
     * Boolean: curator-selected correct answer → 1, other answer → 0
     * Scale: configured point normalized to 0..1; multiple choice: configured option score in 0..1
     * Numeric/Percentage: bounded integer normalized linearly to 0..1
     * Open answer: null (the evaluator supplies its maturity-scale score later)
     */
    private Double convertResponseToScore(Object responseValue, QuestionInfo questionInfo) {
        String questionType = questionInfo.getType();
        int scalePointCount = questionInfo.getScalePointCount();
        if (responseValue == null) {
            return null;
        }

        if (NotApplicableAnswers.isAnswer(responseValue)) {
            if (!questionInfo.allowNotApplicable || questionInfo.notApplicableScore == null) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "N/A is not allowed for this question.");
            }
            return questionInfo.notApplicableScore;
        }
        if ("multiple_selection".equals(questionType)) {
            return com.master_thesis.maturity_assessment.maturity_models.services.MultipleSelectionScoring.score(
                    responseValue, questionInfo.selectionOptions);
        }
        if ("open_answer".equals(questionType)) {
            // A numeric-looking free-text response is still respondent text, not a score.
            return null;
        }

        if ("boolean".equals(questionType)) {
            Boolean answer = parseBooleanAnswer(responseValue);
            return answer == null
                    ? null
                    : (answer == questionInfo.getBooleanCorrectAnswer() ? 1.0 : 0.0);
        }

        if ("likert".equals(questionType)) {
            Integer point = parseIntegerResponse(responseValue);
            if (point == null || point < 1 || point > scalePointCount) {
                return null;
            }
            double normalized = (point - 1.0) / (scalePointCount - 1.0);
            return questionInfo.isScaleHighPointMaximum() ? normalized : 1.0 - normalized;
        }

        if ("multiple_choice".equals(questionType)) {
            final double score;
            if (responseValue instanceof Number) {
                score = ((Number) responseValue).doubleValue();
            } else {
                try {
                    score = Double.parseDouble(responseValue.toString());
                } catch (NumberFormatException e) {
                    return null;
                }
            }
            if (!Double.isFinite(score) || score < 0.0 || score > 1.0) {
                return null;
            }
            Set<Double> allowed = questionInfo.getMultipleChoiceAllowedScores();
            if (allowed != null && !allowed.isEmpty()
                    && allowed.stream().noneMatch(configured -> Math.abs(configured - score) <= 1e-9)) {
                return null;
            }
            return score;
        }

        if ("numeric".equals(questionType) || "percentage".equals(questionType)) {
            final double numericValue;
            if (responseValue instanceof Number) {
                numericValue = ((Number) responseValue).doubleValue();
            } else {
                try {
                    numericValue = Double.parseDouble(responseValue.toString());
                } catch (NumberFormatException e) {
                    return null;
                }
            }
            int rangeMin = questionInfo.getRangeMin();
            int rangeMax = questionInfo.getRangeMax();
            if (!Double.isFinite(numericValue) || numericValue != Math.rint(numericValue)
                    || rangeMin >= rangeMax || numericValue < rangeMin || numericValue > rangeMax) {
                return null;
            }
            double normalized = (numericValue - rangeMin) / (rangeMax - rangeMin);
            return questionInfo.isRangeHighValueMaximum() ? normalized : 1.0 - normalized;
        }

        // For other types, try to convert to integer if possible
        try {
            if (responseValue instanceof Number) {
                return ((Number) responseValue).doubleValue();
            }
            return Double.parseDouble(responseValue.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private Integer parseIntegerResponse(Object responseValue) {
        if (responseValue instanceof Number number) {
            double value = number.doubleValue();
            return Double.isFinite(value) && value == Math.rint(value)
                    ? number.intValue() : null;
        }
        try {
            return Integer.parseInt(responseValue.toString());
        } catch (NumberFormatException exception) {
            return null;
        }
    }

    private Boolean parseBooleanAnswer(Object responseValue) {
        if (responseValue instanceof Boolean booleanValue) {
            return booleanValue;
        }
        if (responseValue instanceof Number numberValue) {
            double value = numberValue.doubleValue();
            if (Double.compare(value, 0.0) == 0) {
                return false;
            }
            if (Double.compare(value, 1.0) == 0) {
                return true;
            }
            return null;
        }
        String value = responseValue.toString().trim();
        if ("true".equalsIgnoreCase(value) || "1".equals(value)) {
            return true;
        }
        if ("false".equalsIgnoreCase(value) || "0".equals(value)) {
            return false;
        }
        return null;
    }

    @Transactional
    public AssessmentResponse createAssessment(AssessmentRequest request, User user) {
        return submitAssessment(request, user, null, null);
    }

    @Transactional
    public AssessmentResponse submitDraft(Long draftId, AssessmentRequest request, User user) {
        Assessment draft = requireOwnedRespondentAssessmentForUpdate(draftId, user);
        if (request == null || request.getMaturityModelId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Maturity model is required.");
        }
        if (!Objects.equals(draft.getMaturityModelId(), request.getMaturityModelId())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Draft does not belong to the requested maturity model."
            );
        }
        return submitAssessment(request, user, null, draft);
    }

    @Transactional
    public AssessmentResponse submitCampaignAssessment(
            AssessmentRequest request,
            CampaignParticipant participant
    ) {
        Assessment assessment = requireCampaignRespondentAssessmentForUpdate(participant);
        if (request == null || request.getMaturityModelId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Maturity model is required.");
        }
        if (!Objects.equals(assessment.getMaturityModelId(), request.getMaturityModelId())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Draft does not belong to the requested maturity model."
            );
        }
        return submitAssessment(request, null, participant, assessment);
    }

    private AssessmentResponse submitAssessment(
            AssessmentRequest request,
            User user,
            CampaignParticipant campaignParticipant,
            Assessment targetDraft
    ) {
        if (request == null || request.getMaturityModelId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Maturity model is required.");
        }
        validateQuestionResponses(request);
        validateNumericResponses(request);
        boolean resubmission = targetDraft != null
                && resolveAssessmentStatus(targetDraft) == AssessmentStatus.CHANGES_REQUESTED;
        if (resubmission) {
            validateAcceptedResponsesUnchanged(targetDraft, request);
            requireAllFlaggedResponsesUpdated(targetDraft, request);
        }
        MaturityModel submissionModel = maturityModelRepository.findById(request.getMaturityModelId())
                .orElseThrow(() -> new RuntimeException("Maturity model not found"));
        validateRequiredResponses(submissionModel, request);

        // Check if maturity model is auto-evaluated
        boolean isAutoEvaluated = checkIfMaturityModelIsAutoEvaluated(request.getMaturityModelId());

        // Calculate dimension results from the responses map
        EvaluationCalculation calculation = calculateScoring(
                responseValues(request),
                request.getMaturityModelId()
        );

        List<DimensionResult> dimensionResults = calculation.dimensions();

        // Load model for scoring
        MaturityModel model = request.getMaturityModelId() != null
                ? maturityModelRepository.findById(request.getMaturityModelId()).orElse(null)
                : null;

        int maxLevelNumber = model != null
                ? maturityScoringService.resolveMaxLevelNumber(model.getLevels())
                : maturityScoringService.getMaxLevelNumber();
        List<MaturityLevel> modelLevels = model != null ? model.getLevels() : null;

        double overallAverage = calculateOverallScore(dimensionResults, model);

        // Normalize to percentage and determine maturity level via mapping
        double overallPercentage = maturityScoringService.normalizeToPercentage(overallAverage, maxLevelNumber);
        int overallLevelNumber = maturityScoringService.mapScoreToLevel(overallPercentage, maxLevelNumber);
        String overallMaturityLevelName = maturityScoringService.getLevelName(overallLevelNumber, modelLevels);

        Assessment assessment = targetDraft != null
                ? targetDraft
                : getOrCreateDraftAssessment(user, request.getMaturityModelId());
        var auditBefore = auditService.state(assessment);
        applyProfiling(assessment, request, model, campaignParticipant != null, true);
        assessment.setOverallAverage(overallAverage);
        assessment.setOverallPercentageScore(overallPercentage);
        assessment.setOverallMaturityLevel(overallMaturityLevelName);
        applyScoringSnapshot(assessment, calculation);
        transitionTo(
                assessment,
                isAutoEvaluated ? AssessmentStatus.COMPLETED : AssessmentStatus.PENDING_REVIEW
        );
        populateAssessmentRequestFields(assessment, request, user, campaignParticipant);
        if (isAutoEvaluated) snapshotTargetComparison(assessment, model, overallLevelNumber);

        Assessment savedAssessment = assessmentRepository.save(assessment);
        User submittingActor = user == null ? savedAssessment.getUser() : user;
        auditService.assessmentDetailsChanged(savedAssessment, submittingActor, auditBefore);
        synchronizeQuestionResponses(
                savedAssessment,
                request,
                true,
                resubmission, null, submittingActor
        );
        if (resubmission) {
            applyRespondentUpdateMarkers(savedAssessment, request, true, submittingActor);
        }

        List<DimensionResult> existingResults = dimensionResultRepository.findByAssessmentId(savedAssessment.getId());
        if (!existingResults.isEmpty()) {
            dimensionResultRepository.deleteAll(existingResults);
        }

        // Set assessment reference and save dimension results
        dimensionResults.forEach(result -> result.setAssessment(savedAssessment));
        dimensionResultRepository.saveAll(dimensionResults);

        auditService.assessmentChanged(savedAssessment, submittingActor,
                new AssessmentAuditService.State(false, savedAssessment.getReferenceDate(), auditBefore.status()),
                resubmission ? "ASSESSMENT_RESUBMITTED" : "ASSESSMENT_SUBMITTED");
        AssessmentResponse created = convertToResponse(savedAssessment, dimensionResults);
        enrichModelMetadata(created);
        return created;
    }

    @Transactional
    public AssessmentResponse saveDraft(AssessmentRequest request, User user) {
        validateDraftRequest(request);

        Assessment assessment = getOrCreateDraftAssessment(user, request.getMaturityModelId());
        var auditBefore = auditService.state(assessment);
        applyProfiling(assessment, request, maturityModelRepository.findById(request.getMaturityModelId()).orElseThrow(), false, false);
        populateAssessmentRequestFields(assessment, request, user, null);
        initializeDraftState(assessment);

        Assessment savedAssessment = assessmentRepository.save(assessment);
        auditService.assessmentChanged(savedAssessment, savedAssessment.getUser(), auditBefore, null);
        synchronizeQuestionResponses(savedAssessment, request, false, false);
        AssessmentResponse response = convertToResponse(savedAssessment, List.of());
        enrichModelMetadata(response);
        return response;
    }

    @Transactional
    public AssessmentResponse ensureDraftForModel(Long maturityModelId, User user) {
        MaturityModel model = maturityModelRepository.findById(maturityModelId)
                .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        if (!Boolean.TRUE.equals(model.getIsActive())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A draft can only be started for an active maturity model."
            );
        }
        User lockedUser = lockUserForDraftCreation(user);
        Optional<Assessment> existing = assessmentRepository
                .findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                        lockedUser.getId(),
                        maturityModelId,
                        AssessmentStatus.DRAFT
                );
        Assessment assessment = existing.orElseGet(() -> {
            Assessment created = new Assessment();
            created.setUser(lockedUser);
            created.setMaturityModelId(maturityModelId);
            initializeDraftState(created);
            var auditBefore = auditService.state(created);
            Assessment saved = assessmentRepository.saveAndFlush(created);
            auditService.assessmentChanged(saved, lockedUser, auditBefore, null);
            return saved;
        });

        AssessmentResponse response = convertToResponse(assessment, List.of());
        enrichModelMetadata(response);
        return response;
    }

    @Transactional
    public AssessmentResponse ensureCampaignAssessment(CampaignParticipant participant) {
        if (participant == null || participant.getId() == null || participant.getUser() == null
                || participant.getCampaign() == null
                || participant.getCampaign().getMaturityModel() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Campaign invitation is invalid.");
        }

        Assessment assessment = participant.getAssessment();
        if (assessment == null) {
            assessmentAccess.lockActor(participant.getUser());
            com.master_thesis.maturity_assessment.campaigns.services.CampaignPolicy.requireStart(participant.getCampaign());
            assessment = new Assessment();
            assessment.setUser(participant.getUser());
            assessment.setCampaign(participant.getCampaign());
            assessment.setTargetProfile(participant.getCampaign().getTargetProfile());
            if (assessment.getTargetProfile() != null) assessment.setProfiling(new AssessmentProfiling(true, Map.of(), assessment.getTargetProfile().id(), assessment.getTargetProfile().name()));
            assessment.setCampaignParticipant(participant);
            assessment.setMaturityModelId(participant.getCampaign().getMaturityModel().getId());
            initializeDraftState(assessment);
            var auditBefore = auditService.state(assessment);
            assessment = assessmentRepository.saveAndFlush(assessment);
            auditService.assessmentChanged(assessment, participant.getUser(), auditBefore, null);
            participant.setAssessment(assessment);
        }

        AssessmentResponse response = convertToResponse(assessment);
        enrichModelMetadata(response);
        viewerPermissions(response, assessment, participant.getUser());
        return response;
    }

    @Transactional
    public AssessmentResponse saveDraft(Long draftId, AssessmentRequest request, User user) {
        Assessment assessment = requireOwnedRespondentAssessmentForUpdate(draftId, user);
        boolean changesRequested =
                resolveAssessmentStatus(assessment) == AssessmentStatus.CHANGES_REQUESTED;
        if (request == null || request.getMaturityModelId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Maturity model is required to save a draft.");
        }
        if (!Objects.equals(assessment.getMaturityModelId(), request.getMaturityModelId())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Draft does not belong to the requested maturity model."
            );
        }
        validateDraftRequest(request);
        if (changesRequested) {
            validateAcceptedResponsesUnchanged(assessment, request);
        }

        var auditBefore = auditService.state(assessment);
        applyProfiling(assessment, request, maturityModelRepository.findById(request.getMaturityModelId()).orElseThrow(), false, false);
        populateAssessmentRequestFields(assessment, request, assessment.getUser(), null);
        if (!changesRequested) {
            initializeDraftState(assessment);
        }
        Assessment savedAssessment = assessmentRepository.save(assessment);
        auditService.assessmentChanged(savedAssessment, savedAssessment.getUser(), auditBefore, null);
        synchronizeQuestionResponses(
                savedAssessment,
                request,
                false,
                changesRequested
        );
        if (changesRequested) {
            applyRespondentUpdateMarkers(savedAssessment, request, false);
        }
        AssessmentResponse response = convertToResponse(savedAssessment, List.of());
        enrichModelMetadata(response);
        return response;
    }

    @Transactional
    public AssessmentResponse saveCampaignDraft(
            AssessmentRequest request,
            CampaignParticipant participant
    ) {
        Assessment assessment = requireCampaignRespondentAssessmentForUpdate(participant);
        boolean changesRequested =
                resolveAssessmentStatus(assessment) == AssessmentStatus.CHANGES_REQUESTED;
        if (request == null || request.getMaturityModelId() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Maturity model is required to save a draft."
            );
        }
        if (!Objects.equals(assessment.getMaturityModelId(), request.getMaturityModelId())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Draft does not belong to the requested maturity model."
            );
        }
        validateDraftRequest(request);
        if (changesRequested) {
            validateAcceptedResponsesUnchanged(assessment, request);
        }

        var auditBefore = auditService.state(assessment);
        populateAssessmentRequestFields(assessment, request, null, participant);
        if (!changesRequested) {
            initializeDraftState(assessment);
        }
        Assessment savedAssessment = assessmentRepository.save(assessment);
        auditService.assessmentChanged(savedAssessment, savedAssessment.getUser(), auditBefore, null);
        synchronizeQuestionResponses(savedAssessment, request, false, changesRequested);
        if (changesRequested) {
            applyRespondentUpdateMarkers(savedAssessment, request, false);
        }
        AssessmentResponse response = convertToResponse(savedAssessment, List.of());
        enrichModelMetadata(response);
        return response;
    }

    @Transactional
    public AssessmentResponse resetDraft(Long draftId, User user) {
        Assessment assessment = requireOwnedDraftForUpdate(draftId, user);
        var auditBefore = auditService.state(assessment);
        var previousResponses = auditService.responses(questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(draftId));
        dimensionResultRepository.deleteByAssessmentId(draftId);
        questionEvaluationRepository.deleteByAssessmentId(draftId);

        assessment.setEvaluatorInsight(null);
        assessment.setProfiling(null);
        initializeDraftState(assessment);

        Assessment savedAssessment = assessmentRepository.save(assessment);
        auditService.responsesChanged(savedAssessment, previousResponses, List.of());
        auditService.assessmentChanged(savedAssessment, user, auditBefore, "ASSESSMENT_RESET");
        AssessmentResponse response = convertToResponse(savedAssessment, List.of());
        enrichModelMetadata(response);
        return response;
    }

    private void validateDraftRequest(AssessmentRequest request) {
        if (request == null || request.getMaturityModelId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Maturity model is required to save a draft.");
        }
        maturityModelRepository.findById(request.getMaturityModelId())
                .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        validateQuestionResponses(request);
        validateNumericResponses(request);
    }

    private void validateQuestionResponses(AssessmentRequest request) {
        if (request.getQuestionResponses() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "questionResponses is required; the legacy responses payload is no longer supported."
            );
        }

        Map<String, QuestionInfo> metadata = loadQuestionMetadata(request.getMaturityModelId());
        Set<Long> seenQuestionIds = new HashSet<>();
        for (Map.Entry<String, QuestionResponseRequest> entry : request.getQuestionResponses().entrySet()) {
            String responseKey = entry.getKey();
            QuestionResponseRequest submitted = entry.getValue();
            if (responseKey == null || responseKey.isBlank() || submitted == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Question response entries cannot be empty.");
            }

            QuestionInfo question = metadata.get(responseKey);
            if (question == null || question.getQuestionId() == null) {
                throw new CodedResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "ASSESSMENT_RESPONSE_INVALID", "Invalid question response key for this maturity model: " + responseKey
                );
            }
            if (!Objects.equals(question.getQuestionId(), submitted.getQuestionId())) {
                throw new CodedResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "ASSESSMENT_RESPONSE_INVALID", "questionId does not match response key: " + responseKey
                );
            }
            if (!seenQuestionIds.add(submitted.getQuestionId())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Each question may only appear once in questionResponses."
                );
            }
            if (!isAnswered(submitted.getResponse())) {
                throw new CodedResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "ASSESSMENT_RESPONSE_INVALID", "Question response must contain an answer: " + responseKey
                );
            }
            if (submitted.getResponse() instanceof Map<?, ?>) {
                if (!NotApplicableAnswers.isAnswer(submitted.getResponse()) || submitted.getChoiceIndex() != null) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Invalid N/A answer: " + responseKey);
                }
                convertResponseToScore(submitted.getResponse(), question);
            }
            if (submitted.getChoiceIndex() != null) {
                int index = submitted.getChoiceIndex();
                Double score = convertResponseToScore(submitted.getResponse(), question);
                if (!"multiple_choice".equals(question.getType()) || question.choiceOptions == null
                        || index < 0 || index >= question.choiceOptions.size()
                        || score == null || question.choiceOptions.get(index).getScore() == null
                        || Math.abs(score - question.choiceOptions.get(index).getScore()) > 1e-9) {
                    throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_RESPONSE_INVALID", "Invalid selected choice: " + responseKey);
                }
            }
            if ("multiple_selection".equals(question.getType())) {
                convertResponseToScore(submitted.getResponse(), question);
            }
            if (submitted.getResponse() instanceof String text && text.length() > TextLimits.OPEN_ANSWER) {
                throw new CodedResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "ASSESSMENT_ANSWER_LENGTH", "Open answer must be " + TextLimits.OPEN_ANSWER + " characters or fewer."
                );
            }
            TextLimits.requireAtMost(
                    submitted.getRespondentJustification(),
                    TextLimits.OPEN_ANSWER,
                    "Respondent justification for " + responseKey
            );
        }
    }

    Map<String, Object> responseValues(AssessmentRequest request) {
        if (request == null || request.getQuestionResponses() == null) {
            return Map.of();
        }
        ResponseValues responses = new ResponseValues();
        request.getQuestionResponses().forEach((key, value) -> {
            if (value != null) {
                responses.put(key, value.getResponse());
                responses.answers.put(value.getQuestionId(), new QuestionDependencies.Answer(value.getResponse(), value.getChoiceIndex()));
            }
        });
        return activeResponseValues(responses, request.getMaturityModelId());
    }

    Map<String, Object> responseValues(List<QuestionEvaluation> rows, Long modelId) {
        ResponseValues responses = new ResponseValues();
        if (rows == null) {
            return responses;
        }
        for (QuestionEvaluation row : rows) {
            if (row.getResponseKey() != null && row.getResponse() != null) {
                responses.answers.put(row.getQuestionId(), new QuestionDependencies.Answer(
                        objectMapper.convertValue(row.getResponse(), Object.class), row.getChoiceIndex()));
                responses.put(
                        row.getResponseKey(),
                        objectMapper.convertValue(row.getResponse(), Object.class)
                );
            }
        }
        return activeResponseValues(responses, modelId);
    }

    private Map<String, Object> activeResponseValues(ResponseValues responses, Long modelId) {
        if (modelId == null || responses.isEmpty()) return responses;
        MaturityModel model = maturityModelRepository.findById(modelId).orElse(null);
        if (model == null || model.getDimensions() == null) return responses;
        for (Dimension dimension : model.getDimensions()) {
            if (dimension.getModules() == null) continue;
            for (Module module : dimension.getModules()) {
                if (module.getPractices() == null) continue;
                for (Practice practice : module.getPractices()) {
                    if (practice.getQuestions() == null) continue;
                    QuestionBranching.resolve(practice.getQuestions(), responses.answers::get, objectMapper)
                            .forEach((question, visible) -> responses.visibility.put(question.getId(), visible));
                    for (Question question : practice.getQuestions()) {
                        if (Boolean.FALSE.equals(module.getVisible()) || !isQuestionVisible(question, responses)) {
                            String key = findQuestionKey(question.getId(), responses);
                            if (key != null) responses.remove(key);
                        }
                    }
                }
            }
        }
        return responses;
    }

    private void synchronizeQuestionResponses(
            Assessment assessment,
            AssessmentRequest request,
            boolean calculateInitialScores,
            boolean preserveReviewedRows
    ) {
        synchronizeQuestionResponses(assessment, request, calculateInitialScores, preserveReviewedRows, null, assessment.getUser());
    }

    private void synchronizeQuestionResponses(Assessment assessment, AssessmentRequest request,
            boolean calculateInitialScores, boolean preserveReviewedRows, Set<Long> scope, User actor) {
        Map<String, Object> active = responseValues(request);
        Map<String, QuestionResponseRequest> submitted = new LinkedHashMap<>(request.getQuestionResponses());
        submitted.keySet().retainAll(active.keySet());
        Map<String, QuestionInfo> metadata = loadQuestionMetadata(request.getMaturityModelId());
        List<QuestionEvaluation> existingRows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        var previousResponses = auditService.responses(existingRows);
        Map<String, QuestionEvaluation> existingByKey = existingRows.stream()
                .collect(Collectors.toMap(
                        QuestionEvaluation::getResponseKey,
                        row -> row,
                        (left, right) -> right
                ));
        Map<Long, QuestionEvaluation> existingByQuestionId = existingRows.stream()
                .filter(row -> row.getQuestionId() != null)
                .collect(Collectors.toMap(
                        QuestionEvaluation::getQuestionId,
                        row -> row,
                        (left, right) -> right
                ));

        List<QuestionEvaluation> synchronizedRows = new ArrayList<>();
        Set<QuestionEvaluation> retainedRows =
                Collections.newSetFromMap(new IdentityHashMap<>());
        for (Map.Entry<String, QuestionResponseRequest> entry : submitted.entrySet()) {
            if (scope != null && !scope.contains(entry.getValue().getQuestionId())) continue;
            String responseKey = entry.getKey();
            QuestionResponseRequest submittedResponse = entry.getValue();
            QuestionInfo question = metadata.get(responseKey);
            QuestionEvaluation row = existingByKey.get(responseKey);
            if (row == null) {
                row = existingByQuestionId.getOrDefault(
                        submittedResponse.getQuestionId(),
                        new QuestionEvaluation()
                );
            }
            row.setAssessment(assessment);
            row.setResponseKey(responseKey);
            row.setQuestionId(question.getQuestionId());
            row.setResponse(objectMapper.valueToTree(submittedResponse.getResponse()));
            row.setChoiceIndex(submittedResponse.getChoiceIndex());
            row.setRespondentJustification(normalizeRespondentJustification(
                    submittedResponse.getRespondentJustification()
            ));
            if (calculateInitialScores) {
                row.setInitialScore(
                        convertResponseToScore(submittedResponse.getResponse(), question)
                );
            } else if (row.getId() == null) {
                row.setInitialScore(null);
            }
            synchronizedRows.add(row);
            retainedRows.add(row);
        }

        if (preserveReviewedRows) {
            Set<String> respondentUpdatedKeys =
                    normalizedRespondentUpdatedKeys(request);
            existingRows.stream()
                    .filter(row -> !retainedRows.contains(row))
                    .filter(row -> row.getValidationStatus() != null)
                    .forEach(row -> {
                        if (respondentUpdatedKeys.contains(row.getResponseKey())
                                && row.getValidationStatus()
                                != QuestionEvaluationStatus.ACCEPTED) {
                            row.setResponse(null);
                            row.setChoiceIndex(null);
                            row.setRespondentJustification(null);
                            synchronizedRows.add(row);
                        }
                        retainedRows.add(row);
                    });
        }

        List<QuestionEvaluation> removedRows = existingRows.stream()
                .filter(row -> scope == null || scope.contains(row.getQuestionId()))
                .filter(row -> !retainedRows.contains(row))
                .filter(row -> !preserveReviewedRows
                        || row.getValidationStatus() == null)
                .toList();
        if (!removedRows.isEmpty()) {
            questionEvaluationRepository.deleteAll(removedRows);
        }
        if (!synchronizedRows.isEmpty()) {
            questionEvaluationRepository.saveAll(synchronizedRows);
        }
        List<QuestionEvaluation> remaining = new ArrayList<>(existingRows);
        remaining.removeAll(removedRows);
        for (QuestionEvaluation row : synchronizedRows) {
            if (!remaining.contains(row)) remaining.add(row);
        }
        auditService.responsesChanged(assessment, actor, previousResponses, remaining);
    }

    private String normalizeRespondentJustification(String justification) {
        if (justification == null) {
            return null;
        }
        String trimmed = justification.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private Assessment requireOwnedRespondentAssessmentForUpdate(Long draftId, User user) {
        Assessment assessment = assessmentRepository.findByIdForUpdate(draftId)
                .orElseThrow(() -> new ResourceNotFoundException("Draft assessment not found"));
        if (assessment.isShared() || assessment.getCampaign() != null || assessment.getUser() == null
                || user == null
                || user.getId() == null
                || !assessment.getUser().getId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to modify this draft.");
        }
        AssessmentStatus status = resolveAssessmentStatus(assessment);
        if (status != AssessmentStatus.DRAFT
                && status != AssessmentStatus.CHANGES_REQUESTED) {
            throw new CodedResponseStatusException(
                    HttpStatus.CONFLICT,
                    "ASSESSMENT_NOT_EDITABLE", "Only a draft or returned assessment can be modified."
            );
        }
        return assessment;
    }

    private Assessment requireCampaignRespondentAssessmentForUpdate(
            CampaignParticipant participant
    ) {
        if (participant == null || participant.getId() == null
                || participant.getAssessment() == null
                || participant.getAssessment().getId() == null) {
            throw new ResourceNotFoundException("Campaign assessment not found");
        }
        Assessment assessment = assessmentRepository
                .findCampaignAssessmentByIdForUpdate(
                        participant.getAssessment().getId(),
                        participant.getId()
                )
                .orElseThrow(() -> new ResourceNotFoundException("Campaign assessment not found"));
        if (assessment.isShared()) throw new CodedResponseStatusException(HttpStatus.FORBIDDEN, "SHARED_WORKFLOW_REQUIRED", "Shared work requires practice-scoped saves and administrator submission.");
        AssessmentStatus status = resolveAssessmentStatus(assessment);
        if (status != AssessmentStatus.DRAFT
                && status != AssessmentStatus.CHANGES_REQUESTED) {
            throw new CodedResponseStatusException(
                    HttpStatus.CONFLICT,
                    "ASSESSMENT_NOT_EDITABLE", "Only a draft or returned assessment can be modified."
            );
        }
        assessmentAccess.lockActor(participant.getUser());
        com.master_thesis.maturity_assessment.campaigns.services.CampaignPolicy.requireEditable(assessment);
        return assessment;
    }

    private Assessment requireOwnedDraftForUpdate(Long draftId, User user) {
        Assessment assessment =
                requireOwnedRespondentAssessmentForUpdate(draftId, user);
        if (resolveAssessmentStatus(assessment) != AssessmentStatus.DRAFT) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only a draft assessment can be reset."
            );
        }
        return assessment;
    }

    private void validateAcceptedResponsesUnchanged(
            Assessment assessment,
            AssessmentRequest request
    ) {
        Map<String, QuestionResponseRequest> submitted =
                request.getQuestionResponses() != null
                        ? request.getQuestionResponses()
                        : Map.of();
        Map<String, Object> active = responseValues(request);
        for (QuestionEvaluation row :
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId())) {
            if (row.getValidationStatus() != QuestionEvaluationStatus.ACCEPTED) {
                continue;
            }
            QuestionResponseRequest candidate = submitted.get(row.getResponseKey());
            boolean sameResponse = row.getResponse() == null
                    ? candidate == null
                    : candidate != null
                    && Objects.equals(
                            row.getResponse(),
                            objectMapper.valueToTree(candidate.getResponse())
                    );
            boolean sameJustification = candidate == null
                    ? row.getRespondentJustification() == null
                    : Objects.equals(
                            normalizeRespondentJustification(row.getRespondentJustification()),
                            normalizeRespondentJustification(candidate.getRespondentJustification())
                    );
            boolean sameChoice = candidate == null ? row.getChoiceIndex() == null
                    : Objects.equals(row.getChoiceIndex(), candidate.getChoiceIndex());
            if (!sameResponse || !sameJustification || !sameChoice || !active.containsKey(row.getResponseKey())) {
                throw new CodedResponseStatusException(
                        HttpStatus.CONFLICT,
                        "ACCEPTED_RESPONSES_LOCKED", "Accepted responses cannot be changed: " + row.getResponseKey()
                );
            }
        }
    }

    private void requireAllFlaggedResponsesUpdated(
            Assessment assessment,
            AssessmentRequest request
    ) {
        Set<String> updatedKeys = normalizedRespondentUpdatedKeys(request);
        List<String> unresolved = questionEvaluationRepository
                .findByAssessmentIdOrderByIdAsc(assessment.getId())
                .stream()
                .filter(row -> row.getValidationStatus() == QuestionEvaluationStatus.FLAGGED)
                .filter(row -> !Boolean.TRUE.equals(row.getRespondentUpdated())
                        && !updatedKeys.contains(row.getResponseKey()))
                .map(QuestionEvaluation::getResponseKey)
                .toList();
        if (!unresolved.isEmpty()) {
            throw new CodedResponseStatusException(
                    HttpStatus.CONFLICT,
                    "FLAGGED_UPDATES_REQUIRED", "Every flagged item must be updated before resubmission: "
                            + String.join(", ", unresolved)
            );
        }
    }

    private void applyRespondentUpdateMarkers(
            Assessment assessment,
            AssessmentRequest request,
            boolean finalizeResubmission
    ) {
        applyRespondentUpdateMarkers(assessment, request, finalizeResubmission, assessment.getUser());
    }

    private void applyRespondentUpdateMarkers(Assessment assessment, AssessmentRequest request,
            boolean finalizeResubmission, User actor) {
        Set<String> updatedKeys = normalizedRespondentUpdatedKeys(request);
        List<QuestionEvaluation> rows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        for (QuestionEvaluation row : rows) {
            if (updatedKeys.contains(row.getResponseKey())
                    && row.getValidationStatus() != QuestionEvaluationStatus.ACCEPTED) {
                auditService.respondentUpdateMarked(assessment, actor, row);
                row.setRespondentUpdated(true);
            }
            if (finalizeResubmission
                    && Boolean.TRUE.equals(row.getRespondentUpdated())
                    && row.getValidationStatus() != QuestionEvaluationStatus.ACCEPTED) {
                row.setValidationStatus(null);
            }
        }
        if (!rows.isEmpty()) {
            questionEvaluationRepository.saveAll(rows);
        }
    }

    private Set<String> normalizedRespondentUpdatedKeys(AssessmentRequest request) {
        if (request == null || request.getRespondentUpdatedResponseKeys() == null) {
            return Set.of();
        }
        return request.getRespondentUpdatedResponseKeys().stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(key -> !key.isEmpty())
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private void initializeDraftState(Assessment assessment) {
        assessment.setTargetProfileComparison(null);
        transitionTo(assessment, AssessmentStatus.DRAFT);
        assessment.setOverallAverage(0.0);
        assessment.setOverallPercentageScore(0.0);
        assessment.setOverallMaturityLevel("Draft");
    }

    private void validateNumericResponses(AssessmentRequest request) {
        Map<String, Object> responses = responseValues(request);
        Map<String, QuestionInfo> metadata = loadQuestionMetadata(request.getMaturityModelId());

        for (Map.Entry<String, Object> entry : responses.entrySet()) {
            QuestionInfo question = metadata.get(entry.getKey());
            if (entry.getValue() instanceof String text && text.length() > TextLimits.OPEN_ANSWER) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST,
                        "ASSESSMENT_ANSWER_LENGTH", "Open answer must be " + TextLimits.OPEN_ANSWER + " characters or fewer.");
            }
            if (NotApplicableAnswers.isAnswer(entry.getValue())) continue;
            if (question == null
                    || (!"numeric".equalsIgnoreCase(question.getType())
                    && !"percentage".equalsIgnoreCase(question.getType()))) {
                continue;
            }

            double value;
            try {
                value = entry.getValue() instanceof Number
                        ? ((Number) entry.getValue()).doubleValue()
                        : Double.parseDouble(String.valueOf(entry.getValue()));
            } catch (NumberFormatException exception) {
                throw invalidNumericResponse(entry.getKey(), "must be a number.");
            }

            if (!Double.isFinite(value) || question.getRangeMin() >= question.getRangeMax()) {
                throw invalidNumericResponse(entry.getKey(), "does not have a valid configured range.");
            }
            if (value != Math.rint(value)) {
                throw invalidNumericResponse(entry.getKey(), "must be an integer.");
            }

            int min = question.getRangeMin();
            int max = question.getRangeMax();
            if (value < min || value > max) {
                throw invalidNumericResponse(
                        entry.getKey(),
                        "must be between " + min + " and " + max + ".");
            }
        }
    }

    private IllegalOperationException invalidNumericResponse(String responseKey, String detail) {
        return new IllegalOperationException(
                "INVALID_NUMERIC_RESPONSE",
                "Response for question '" + responseKey + "' " + detail);
    }

    private Assessment getOrCreateDraftAssessment(User user, Long maturityModelId) {
        User lockedUser = lockUserForDraftCreation(user);
        return assessmentRepository
                .findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                        lockedUser.getId(),
                        maturityModelId,
                        AssessmentStatus.DRAFT
                )
                .orElseGet(Assessment::new);
    }

    private User lockUserForDraftCreation(User user) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not authenticated.");
        }
        return userRepository.findByIdForUpdate(user.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not authenticated."));
    }

    private void applyProfiling(Assessment assessment, AssessmentRequest request, MaturityModel model,
                                boolean campaign, boolean submitting) {
        if (assessment.getCampaign() != null) {
            var selected = assessment.getTargetProfile();
            assessment.setProfiling(selected == null ? null : new AssessmentProfiling(true, Map.of(), selected.id(), selected.name()));
            if (submitting) requireProfileConfirmation(assessment, request);
            return;
        }
        var config = model.getTargetProfiles();
        if (config == null) {
            if (submitting) requireProfileConfirmation(assessment, request);
            if (request.getProfilingAnswers() != null && !request.getProfilingAnswers().isEmpty()) {
                throw new IllegalOperationException("INVALID_TARGET_PROFILES", "This model version has no profiling questions.");
            }
            return;
        }
        var previous = assessment.getProfiling();
        Map<String, String> answers = request.getProfilingAnswers() != null ? request.getProfilingAnswers()
                : previous == null ? Map.of() : previous.answers();
        if (resolveAssessmentStatus(assessment) == AssessmentStatus.CHANGES_REQUESTED) {
            Map<String, String> locked = previous == null ? Map.of() : previous.answers();
            if (!locked.equals(answers)) throw new IllegalOperationException("PROFILING_LOCKED", "Profiling answers are locked after first submission.");
            if (submitting) requireProfileConfirmation(assessment, request);
            return;
        }
        var resolved = com.master_thesis.maturity_assessment.maturity_models.services.TargetProfiles.resolve(config, answers);

        assessment.setProfiling(resolved);
        if (submitting) requireProfileConfirmation(assessment, request);
    }

    private void requireProfileConfirmation(Assessment assessment, AssessmentRequest request) {
        if ((assessment.getProfiling() == null || !assessment.getProfiling().complete() || assessment.getProfiling().profileId() == null)
                && !request.isAcknowledgeMissingProfile())
            throw new IllegalOperationException("PROFILE_CONFIRMATION_REQUIRED", "No target profile is selected. Confirm submission with a maturity result and no profile evaluation.");
    }

    private void snapshotTargetComparison(Assessment assessment, MaturityModel model, int level) {
        if (model == null) return;
        if (assessment.getProfiling() == null || !assessment.getProfiling().complete() || assessment.getProfiling().profileId() == null) {
            assessment.setTargetProfileComparison(null); return;
        }
        var config = assessment.getCampaign() != null ? com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.configuration(assessment.getTargetProfile()) : model.getTargetProfiles();
        assessment.setTargetProfileComparison(
                com.master_thesis.maturity_assessment.maturity_models.services.TargetProfiles.compare(
                        config, assessment.getProfiling(), assessment.getElementResults(),
                        assessment.getOverallMaturityLevel() == null || assessment.getOverallPercentageScore() == null
                                || !"computed".equals(assessment.getScoreState()) ? null : level));
    }

    private void populateAssessmentRequestFields(
            Assessment assessment,
            AssessmentRequest request,
            User user,
            CampaignParticipant campaignParticipant
    ) {
        if (!assessment.isShared()) assessment.setUser(campaignParticipant == null ? user : campaignParticipant.getUser());
        assessment.setMaturityModelId(request.getMaturityModelId());
        if (request.getReferenceDate() != null) {
            if (request.getReferenceDate().isAfter(java.time.LocalDate.now(java.time.ZoneOffset.UTC))) {
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ASSESSMENT_REFERENCE_DATE_INVALID", "Assessment reference date cannot be in the future.");
            }
            boolean changed = !Objects.equals(assessment.getReferenceDate(), request.getReferenceDate());
            assessment.setReferenceDate(request.getReferenceDate());
            if (changed) assessment.setReferenceDateInferred(false);
        } else if (assessment.getReferenceDate() == null) {
            assessment.setReferenceDate(java.time.LocalDate.now(java.time.ZoneOffset.UTC));
        }
        if (campaignParticipant != null) {
            assessment.setCampaign(campaignParticipant.getCampaign());
            assessment.setCampaignParticipant(campaignParticipant);
        }
    }

    public List<AssessmentResponse> getDraftsByUser(User user) {
        List<Assessment> assessments = assessmentRepository
                .findByCampaignIsNullAndSharedFalseAndUserIdAndStatusOrderByUpdatedAtDescIdDesc(user.getId(), AssessmentStatus.DRAFT);
        List<AssessmentResponse> responses = assessments.stream()
                .map(assessment -> convertToResponse(assessment, List.of()))
                .collect(Collectors.toList());
        applyModelMetadata(responses);
        return responses;
    }

    public AssessmentResponse getDraftByMaturityModel(Long maturityModelId, User user) {
        Assessment assessment = assessmentRepository
                .findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(user.getId(), maturityModelId, AssessmentStatus.DRAFT)
                .orElseThrow(() -> new ResourceNotFoundException("Draft assessment not found"));
        AssessmentResponse response = convertToResponse(assessment, List.of());
        enrichModelMetadata(response);
        return response;
    }

    public List<AssessmentResponse> getDraftsByMaturityModelLineage(Long maturityModelId, User user) {
        MaturityModel selectedModel = maturityModelRepository.findById(maturityModelId)
                .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        Long lineageRootId = selectedModel.getBaseModelId() != null
                ? selectedModel.getBaseModelId()
                : selectedModel.getId();

        Set<Long> lineageModelIds = maturityModelRepository
                .findByBaseModelIdOrderByVersionAsc(lineageRootId)
                .stream()
                .map(MaturityModel::getId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        lineageModelIds.add(selectedModel.getId());

        List<AssessmentResponse> responses = assessmentRepository
                .findByCampaignIsNullAndSharedFalseAndUserIdAndStatusAndMaturityModelIdInOrderByUpdatedAtDescIdDesc(
                        user.getId(),
                        AssessmentStatus.DRAFT,
                        lineageModelIds
                )
                .stream()
                .map(assessment -> convertToResponse(assessment, List.of()))
                .collect(Collectors.toList());
        applyModelMetadata(responses);
        return responses;
    }

    public List<AssessmentResponse> getAssessmentsByUser(User user) {
        List<Assessment> assessments = assessmentRepository.findByCampaignIsNullAndUserIdOrderByCreatedAtDescIdDesc(user.getId());
        List<AssessmentResponse> list = assessments.stream()
                .map(this::convertToResponse)
                .collect(Collectors.toList());
        applyModelMetadata(list);
        return list;
    }

    @Transactional(readOnly = true)
    public List<AssessmentResponse> getOrganizationAssessments(User user) {
        com.master_thesis.maturity_assessment.organizations.OrganizationAuthorization.requireDataAccess(user);
        List<AssessmentResponse> responses = assessmentRepository.findByAssessedOrganization(user.getOrganization().getId())
            .stream().map(this::convertToResponseWithUserInfo).collect(Collectors.toList());
        applyModelMetadata(responses); return responses;
    }

    public List<AssessmentResponse> getAllAssessments() {
        List<Assessment> assessments = assessmentRepository.findAllWithUser();
        List<AssessmentResponse> list = assessments.stream()
                .map(this::convertToResponseWithUserInfo)
                .collect(Collectors.toList());
        applyModelMetadata(list);
        return list;
    }

    @Transactional(readOnly = true)
    public AssessmentResponse getAssessmentById(Long id, User user) {
        // Allow CURATOR and ADMIN to access any assessment, regular users can only access their own
        boolean isCuratorOrAdmin = RoleUtils.hasRequiredRole(user.getRole(), UserRole.CURATOR);

        Assessment assessment = requireReadableAssessment(id, user);

        // Include user info if accessed by CURATOR/ADMIN
        if (isCuratorOrAdmin) {
            AssessmentResponse response = convertToResponseWithUserInfo(assessment);
            enrichModelMetadata(response);
            viewerPermissions(response, assessment, user);
            return response;
        }

        AssessmentResponse response = convertToResponse(assessment);
        enrichModelMetadata(response);
        viewerPermissions(response, assessment, user);
        return response;
    }

    private Assessment requireReadableAssessment(Long id, User user) {
        com.master_thesis.maturity_assessment.organizations.OrganizationAuthorization.requireDataAccess(user);
        boolean isCuratorOrAdmin = RoleUtils.hasRequiredRole(user.getRole(), UserRole.CURATOR);
        Assessment assessment;
        if (isCuratorOrAdmin) {
            // Load with user info for CURATOR/ADMIN
            assessment = assessmentRepository.findByIdWithUser(id)
                    .orElseThrow(() -> new RuntimeException("Assessment not found"));
        } else {
            // Regular users - check ownership
            assessment = assessmentRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Assessment not found"));

            boolean organizationReader = assessmentAccess.canRead(assessment, user);
            if (!organizationReader && (assessment.getCampaign() != null || assessment.getUser() == null
                    || !assessment.getUser().getId().equals(user.getId()))) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
            }
        }

        return assessment;
    }

    private void viewerPermissions(AssessmentResponse response, Assessment assessment, User user) {
        response.setPermissions(assessmentAccess.permissions(assessment, user));
    }

    boolean hasRespondentReadAccess(Assessment assessment, User user) {
        return assessmentAccess.canRead(assessment, user);
    }

    AssessmentRequest persistedSharedRequest(Assessment assessment) {
        AssessmentRequest request = new AssessmentRequest();
        request.setMaturityModelId(assessment.getMaturityModelId());
        request.setReferenceDate(assessment.getReferenceDate());
        if (assessment.getProfiling() != null) request.setProfilingAnswers(assessment.getProfiling().answers());
        Map<String, QuestionResponseRequest> responses = new LinkedHashMap<>();
        Set<String> updated = new HashSet<>();
        for (QuestionEvaluation row : questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId())) {
            if (Boolean.TRUE.equals(row.getRespondentUpdated())) updated.add(row.getResponseKey());
            if (row.getResponse() == null || row.getResponse().isNull()) continue;
            QuestionResponseRequest value = new QuestionResponseRequest();
            value.setQuestionId(row.getQuestionId()); value.setResponse(objectMapper.convertValue(row.getResponse(), Object.class));
            value.setChoiceIndex(row.getChoiceIndex()); value.setRespondentJustification(row.getRespondentJustification());
            responses.put(row.getResponseKey(), value);
        }
        request.setQuestionResponses(responses); request.setRespondentUpdatedResponseKeys(updated);
        return request;
    }

    void saveSharedPractice(Assessment assessment, Practice practice, AssessmentRequest request, User actor) {
        requireModuleUnlockedForEvidence(assessment, practice);
        validateDraftRequest(request);
        boolean returned = assessment.getStatus() == AssessmentStatus.CHANGES_REQUESTED;
        if (returned) validateAcceptedResponsesUnchanged(assessment, request);
        Set<Long> scope = practice.getQuestions().stream().map(Question::getId).collect(Collectors.toSet());
        synchronizeQuestionResponses(assessment, request, false, returned, scope, actor);
        if (returned) applyRespondentUpdateMarkers(assessment, request, false, actor);
        assessment.setUpdatedAt(java.time.LocalDateTime.now());
    }

    AssessmentResponse submitShared(Assessment assessment, User actor, boolean acknowledgeMissingProfile) {
        AssessmentRequest request = persistedSharedRequest(assessment); request.setAcknowledgeMissingProfile(acknowledgeMissingProfile);
        return submitAssessment(request, actor, null, assessment);
    }

    void updateSharedMetadata(Assessment assessment, com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Metadata metadata, User actor) {
        TextLimits.requireAtMost(metadata.name(), 255, "Assessment name");
        TextLimits.requireAtMost(metadata.context(), TextLimits.OPEN_ANSWER, "Assessment context");
        var before = auditService.state(assessment);
        AssessmentRequest request = persistedSharedRequest(assessment);
        request.setReferenceDate(metadata.referenceDate()); request.setProfilingAnswers(metadata.profilingAnswers());
        applyProfiling(assessment, request, maturityModelRepository.findById(assessment.getMaturityModelId()).orElseThrow(), false, false);
        populateAssessmentRequestFields(assessment, request, actor, null);
        assessment.setName(metadata.name()); assessment.setContext(metadata.context());
        assessment.setMetadataRevision(assessment.getMetadataRevision() + 1);
        auditService.assessmentDetailsChanged(assessment, actor, before);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getLogs(Long id, User user, int page) {
        return getLogs(id, user, page, null);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getLogs(Long id, User user, int page, Long questionId) {
        return filteredLogs(requireReadableAssessment(id, user), page, null, null, null, questionId);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getCampaignLogs(CampaignParticipant participant, int page) {
        return getCampaignLogs(participant, page, null);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getCampaignLogs(CampaignParticipant participant, int page, Long questionId) {
        if (participant.getAssessment() == null) return new AssessmentAuditService.LogPage(List.of(), false);
        return filteredLogs(participant.getAssessment(), page, null, null, null, questionId);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getLogs(Long id, User user, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId) {
        return filteredLogs(requireReadableAssessment(id, user), page, dimensionId, moduleCode, practiceId, questionId);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getCampaignLogs(CampaignParticipant participant, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId) {
        if (participant.getAssessment() == null) return new AssessmentAuditService.LogPage(List.of(), false);
        return filteredLogs(participant.getAssessment(), page, dimensionId, moduleCode, practiceId, questionId);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getLogs(Long id, User user, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId, AssessmentAuditService.Category category) {
        return filteredLogs(requireReadableAssessment(id, user), page, dimensionId, moduleCode, practiceId, questionId, category);
    }

    @Transactional(readOnly = true)
    public AssessmentAuditService.LogPage getCampaignLogs(CampaignParticipant participant, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId, AssessmentAuditService.Category category) {
        if (participant.getAssessment() == null) return new AssessmentAuditService.LogPage(List.of(), false);
        return filteredLogs(participant.getAssessment(), page, dimensionId, moduleCode, practiceId, questionId, category);
    }

    private AssessmentAuditService.LogPage filteredLogs(Assessment assessment, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId) {
        return filteredLogs(assessment, page, dimensionId, moduleCode, practiceId, questionId, AssessmentAuditService.Category.ALL);
    }

    private AssessmentAuditService.LogPage filteredLogs(Assessment assessment, int page,
            String dimensionId, String moduleCode, Long practiceId, Long questionId, AssessmentAuditService.Category category) {
        if (category == AssessmentAuditService.Category.LIFECYCLE) return auditService.logs(assessment.getId(), page, category);
        if (dimensionId == null && moduleCode == null && practiceId == null && questionId == null)
            return auditService.logs(assessment.getId(), page, category);
        if ((moduleCode != null && dimensionId == null) || (practiceId != null && moduleCode == null))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select the parent dimension and module first.");
        MaturityModel model = maturityModelRepository.findById(assessment.getMaturityModelId())
                .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        List<Long> questions = new ArrayList<>();
        List<Long> practices = new ArrayList<>();
        for (Dimension dimension : Optional.ofNullable(model.getDimensions()).orElse(List.of())) {
            if (dimensionId != null && !dimensionId.equals(dimension.getDimensionId())) continue;
            for (Module module : Optional.ofNullable(dimension.getModules()).orElse(List.of())) {
                if (moduleCode != null && !moduleCode.equals(module.getCode())) continue;
                for (Practice practice : Optional.ofNullable(module.getPractices()).orElse(List.of())) {
                    if (practiceId != null && !practiceId.equals(practice.getId())) continue;
                    var matching = Optional.ofNullable(practice.getQuestions()).orElse(List.of()).stream()
                            .filter(q -> questionId == null || questionId.equals(q.getId())).toList();
                    if (questionId != null && matching.isEmpty()) continue;
                    practices.add(practice.getId());
                    matching.forEach(q -> questions.add(q.getId()));
                }
            }
        }
        return auditService.scopedLogs(assessment.getId(), page, questions, practices, questionId, category);
    }

    public List<AssessmentResponse> getPendingReviewAssessments() {
        List<Assessment> assessments = assessmentRepository.findByStatusOrderByUpdatedAtDescIdDesc(AssessmentStatus.PENDING_REVIEW);
        List<AssessmentResponse> list = assessments.stream()
                .map(this::convertToResponseWithUserInfo)
                .collect(Collectors.toList());
        applyModelMetadata(list);
        return list;
    }

    @Transactional
    public AssessmentResponse completeAssessment(Long id, ManualEvaluationRequest request, User user) {
        Assessment assessment = assessmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Assessment not found"));

        requirePendingReview(assessment);
        List<QuestionEvaluation> persistedRows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        var auditBefore = auditService.evaluationState(assessment, persistedRows);
        List<Evidence> persistedEvidence =
                evidenceRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        Map<String, Object> persistedResponses = responseValues(persistedRows, assessment.getMaturityModelId());
        boolean hasReviewableContent = persistedResponses.values().stream()
                .anyMatch(this::isAnswered)
                || !persistedEvidence.isEmpty();
        if (hasReviewableContent) {
            Map<String, QuestionInfo> questionMetadata =
                    loadQuestionMetadata(assessment.getMaturityModelId());
            Set<String> requiredReviewKeys = determineRequiredReviewKeys(
                    assessment.getId(),
                    questionMetadata,
                    persistedResponses
            );
            if (!requiredReviewKeys.isEmpty()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "All answered questions must be classified before finishing the assessment."
                );
            }
        }

        TextLimits.requireAtMost(request != null ? request.getEvaluatorInsight() : null,
                TextLimits.DESCRIPTION, "Evaluator insight");
        assessment.setEvaluatorInsight(normalizeEvaluatorInsight(
                request != null ? request.getEvaluatorInsight() : null
        ));
        transitionTo(assessment, AssessmentStatus.COMPLETED);
        MaturityModel completionModel = maturityModelRepository.findById(assessment.getMaturityModelId()).orElse(null);
        snapshotTargetComparison(assessment, completionModel, maturityScoringService.mapScoreToLevel(
                assessment.getOverallPercentageScore() == null ? 0 : assessment.getOverallPercentageScore(),
                completionModel == null ? 5 : maturityScoringService.resolveMaxLevelNumber(completionModel.getLevels())));
        Assessment savedAssessment = assessmentRepository.save(assessment);

        auditService.evaluationChanged(savedAssessment, user, auditBefore,
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(savedAssessment.getId()), "EVALUATION_COMPLETED");
        AssessmentResponse response = convertToResponse(savedAssessment);
        enrichModelMetadata(response);
        return response;
    }

    @Transactional
    public AssessmentResponse evaluateAssessment(Long id, ManualEvaluationRequest request, User user) {
        Assessment assessment = assessmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Assessment not found"));

        requirePendingReview(assessment);

        Map<String, Double> manualScores = request != null && request.getManualScores() != null
                ? request.getManualScores()
                : Collections.emptyMap();
        Map<String, QuestionEvaluationRequest> questionEvaluationRequests =
                request != null && request.getQuestionEvaluations() != null
                        ? request.getQuestionEvaluations()
                        : Collections.emptyMap();

        if (manualScores.isEmpty() && questionEvaluationRequests.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one question evaluation is required.");
        }

        Long maturityModelId = assessment.getMaturityModelId();
        if (maturityModelId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Assessment is missing maturity model reference.");
        }
        if (checkIfMaturityModelIsAutoEvaluated(maturityModelId)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Evaluator insights and manual evaluation are only available for non-auto-evaluated maturity models."
            );
        }

        TextLimits.requireAtMost(request != null ? request.getEvaluatorInsight() : null,
                TextLimits.DESCRIPTION, "Evaluator insight");
        String evaluatorInsight = normalizeEvaluatorInsight(
                request != null ? request.getEvaluatorInsight() : null
        );

        List<QuestionEvaluation> persistedQuestionRows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        var auditBefore = auditService.evaluationState(assessment, persistedQuestionRows);
        Map<String, Object> responses = responseValues(persistedQuestionRows, assessment.getMaturityModelId());

        Map<String, QuestionInfo> questionMetadata = loadQuestionMetadata(maturityModelId);
        int manualMaxLevel = questionMetadata.values().stream()
                .mapToInt(QuestionInfo::getMaxLevelNumber)
                .max()
                .orElse(maturityScoringService.getMaxLevelNumber());

        EvaluationSubmission evaluationSubmission = questionEvaluationRequests.isEmpty()
                ? buildLegacyEvaluationSubmission(assessment, manualScores, questionMetadata, responses, manualMaxLevel)
                : buildStrictEvaluationSubmission(
                        assessment,
                        questionEvaluationRequests,
                        questionMetadata,
                        responses,
                        manualMaxLevel
                );

        Map<String, Double> effectiveScores = persistedQuestionRows.stream()
                .filter(row -> row.getInitialScore() != null)
                .collect(Collectors.toMap(
                        QuestionEvaluation::getResponseKey,
                        QuestionEvaluation::getInitialScore,
                        (left, right) -> right,
                        LinkedHashMap::new
                ));
        effectiveScores.putAll(evaluationSubmission.scoreOverrides);

        EvaluationCalculation calculation = calculateScoringFromScores(effectiveScores, maturityModelId, responses);
        List<DimensionResult> recalculatedDimensionResults = calculation.dimensions();

        MaturityModel evalModel = maturityModelRepository.findById(maturityModelId).orElse(null);
        int maxLevelNumber = evalModel != null
                ? maturityScoringService.resolveMaxLevelNumber(evalModel.getLevels())
                : maturityScoringService.getMaxLevelNumber();
        List<MaturityLevel> evalModelLevels = evalModel != null ? evalModel.getLevels() : null;

        double overallAverage = calculateOverallScore(recalculatedDimensionResults, evalModel);

        double overallPercentage = maturityScoringService.normalizeToPercentage(overallAverage, maxLevelNumber);
        int overallLevelNumber = maturityScoringService.mapScoreToLevel(overallPercentage, maxLevelNumber);
        String overallMaturityLevelName = maturityScoringService.getLevelName(overallLevelNumber, evalModelLevels);

        assessment.setOverallAverage(overallAverage);
        assessment.setOverallPercentageScore(overallPercentage);
        assessment.setOverallMaturityLevel(overallMaturityLevelName);
        applyScoringSnapshot(assessment, calculation);
        transitionTo(assessment, AssessmentStatus.COMPLETED);
        assessment.setEvaluatorInsight(evaluatorInsight);
        snapshotTargetComparison(assessment, evalModel, overallLevelNumber);

        Assessment savedAssessment = assessmentRepository.save(assessment);

        mergeReviewerEvaluations(savedAssessment, evaluationSubmission.evaluations);

        dimensionResultRepository.deleteByAssessmentId(savedAssessment.getId());
        recalculatedDimensionResults.forEach(result -> result.setAssessment(savedAssessment));
        dimensionResultRepository.saveAll(recalculatedDimensionResults);

        auditService.evaluationChanged(savedAssessment, user, auditBefore,
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(savedAssessment.getId()), "EVALUATION_COMPLETED");
        AssessmentResponse response = convertToResponse(savedAssessment, recalculatedDimensionResults);
        enrichModelMetadata(response);
        return response;
    }

    @Transactional
    public AssessmentResponse saveEvaluationProgress(Long id, ManualEvaluationRequest request, User user) {
        Assessment assessment = assessmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Assessment not found"));

        requirePendingReview(assessment);
        requireManualEvaluationModel(assessment);

        Map<String, QuestionEvaluationRequest> requestedEvaluations =
                request != null && request.getQuestionEvaluations() != null
                        ? request.getQuestionEvaluations()
                        : Collections.emptyMap();
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Evaluation progress is required.");
        }

        TextLimits.requireAtMost(request.getEvaluatorInsight(),
                TextLimits.DESCRIPTION, "Evaluator insight");

        List<QuestionEvaluation> persistedRows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        var auditBefore = auditService.evaluationState(assessment, persistedRows);
        Map<String, Object> responses = responseValues(persistedRows, assessment.getMaturityModelId());
        Map<String, QuestionInfo> questionMetadata = loadQuestionMetadata(assessment.getMaturityModelId());
        int manualMaxLevel = questionMetadata.values().stream()
                .mapToInt(QuestionInfo::getMaxLevelNumber)
                .max()
                .orElse(maturityScoringService.getMaxLevelNumber());

        EvaluationSubmission progress = buildEvaluationSubmission(
                assessment,
                requestedEvaluations,
                questionMetadata,
                responses,
                manualMaxLevel,
                false
        );
        mergeReviewerEvaluations(assessment, progress.evaluations);
        assessment.setEvaluatorInsight(normalizeEvaluatorInsight(request.getEvaluatorInsight()));
        Assessment savedAssessment = assessmentRepository.save(assessment);

        auditService.evaluationChanged(savedAssessment, user, auditBefore,
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(savedAssessment.getId()), null);
        AssessmentResponse response = convertToResponse(savedAssessment);
        enrichModelMetadata(response);
        return response;
    }

    @Transactional
    public AssessmentResponse finishEvaluation(Long id, ManualEvaluationRequest request, User user) {
        Assessment assessment = assessmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Assessment not found"));

        requirePendingReview(assessment);
        requireManualEvaluationModel(assessment);

        List<QuestionEvaluation> persistedRows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        Map<String, Object> responses = responseValues(persistedRows, assessment.getMaturityModelId());
        Map<String, QuestionInfo> questionMetadata = loadQuestionMetadata(assessment.getMaturityModelId());
        Set<String> requiredReviewKeys = determineRequiredReviewKeys(
                assessment.getId(),
                questionMetadata,
                responses
        );

        String evaluatorInsight = request != null ? request.getEvaluatorInsight() : null;
        if (requiredReviewKeys.isEmpty()) {
            ManualEvaluationRequest completionRequest = new ManualEvaluationRequest();
            completionRequest.setEvaluatorInsight(evaluatorInsight);
            return completeAssessment(id, completionRequest, user);
        }

        Map<String, QuestionEvaluationRequest> persistedReviews = new LinkedHashMap<>();
        for (QuestionEvaluation row : persistedRows) {
            if (!requiredReviewKeys.contains(row.getResponseKey())) {
                continue;
            }
            QuestionEvaluationRequest persistedReview = new QuestionEvaluationRequest();
            persistedReview.setQuestionId(row.getQuestionId());
            persistedReview.setValidationStatus(
                    row.getValidationStatus() != null ? row.getValidationStatus().name() : null
            );
            persistedReview.setManualScore(row.getManualScore());
            persistedReview.setReviewerNote(row.getReviewerNote());
            persistedReviews.put(row.getResponseKey(), persistedReview);
        }

        ManualEvaluationRequest finishRequest = new ManualEvaluationRequest();
        finishRequest.setQuestionEvaluations(persistedReviews);
        finishRequest.setEvaluatorInsight(evaluatorInsight);
        return evaluateAssessment(id, finishRequest, user);
    }

    @Transactional
    public AssessmentResponse sendEvaluationBack(Long id, ManualEvaluationRequest request, User user) {
        Assessment assessment = assessmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Assessment not found"));

        requirePendingReview(assessment);
        requireManualEvaluationModel(assessment);

        List<QuestionEvaluation> persistedRows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        var auditBefore = auditService.evaluationState(assessment, persistedRows);
        List<QuestionEvaluation> flaggedRows = persistedRows.stream()
                .filter(row -> row.getValidationStatus() == QuestionEvaluationStatus.FLAGGED)
                .toList();
        if (flaggedRows.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "At least one flagged question with a reviewer note is required."
            );
        }
        if (flaggedRows.stream().anyMatch(row -> row.getReviewerNote() == null
                || row.getReviewerNote().isBlank())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Every flagged question requires a reviewer note before sending it back."
            );
        }
        flaggedRows.forEach(row -> row.setRespondentUpdated(false));
        questionEvaluationRepository.saveAll(flaggedRows);

        String evaluatorInsight = request != null ? request.getEvaluatorInsight() : null;
        TextLimits.requireAtMost(evaluatorInsight, TextLimits.DESCRIPTION, "Evaluator insight");
        assessment.setEvaluatorInsight(normalizeEvaluatorInsight(evaluatorInsight));
        transitionTo(assessment, AssessmentStatus.CHANGES_REQUESTED);
        Assessment savedAssessment = assessmentRepository.save(assessment);

        auditService.evaluationChanged(savedAssessment, user, auditBefore,
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(savedAssessment.getId()), "CHANGES_REQUESTED");
        AssessmentResponse response = convertToResponse(savedAssessment);
        enrichModelMetadata(response);
        return response;
    }

    private void requireManualEvaluationModel(Assessment assessment) {
        Long maturityModelId = assessment.getMaturityModelId();
        if (maturityModelId == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Assessment is missing maturity model reference."
            );
        }
        if (checkIfMaturityModelIsAutoEvaluated(maturityModelId)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Evaluator insights and manual evaluation are only available for non-auto-evaluated maturity models."
            );
        }
    }

    private static class EvaluationSubmission {
        private final List<QuestionEvaluation> evaluations;
        private final Map<String, Double> scoreOverrides;

        private EvaluationSubmission(
                List<QuestionEvaluation> evaluations,
                Map<String, Double> scoreOverrides
        ) {
            this.evaluations = evaluations;
            this.scoreOverrides = scoreOverrides;
        }
    }

    private void mergeReviewerEvaluations(
            Assessment assessment,
            List<QuestionEvaluation> submittedEvaluations
    ) {
        List<QuestionEvaluation> existingRows =
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        Map<String, QuestionEvaluation> existingByKey = existingRows.stream()
                .collect(Collectors.toMap(
                        QuestionEvaluation::getResponseKey,
                        row -> row,
                        (left, right) -> right
                ));
        Map<Long, QuestionEvaluation> existingByQuestionId = existingRows.stream()
                .filter(row -> row.getQuestionId() != null)
                .collect(Collectors.toMap(
                        QuestionEvaluation::getQuestionId,
                        row -> row,
                        (left, right) -> right
                ));
        List<QuestionEvaluation> rowsToSave = new ArrayList<>();
        for (QuestionEvaluation submitted : submittedEvaluations) {
            QuestionEvaluation persisted = existingByKey.get(submitted.getResponseKey());
            if (persisted == null) {
                persisted = existingByQuestionId.getOrDefault(
                        submitted.getQuestionId(),
                        new QuestionEvaluation()
                );
            }
            persisted.setAssessment(assessment);
            persisted.setResponseKey(submitted.getResponseKey());
            persisted.setQuestionId(submitted.getQuestionId());
            persisted.setValidationStatus(submitted.getValidationStatus());
            persisted.setManualScore(submitted.getManualScore());
            persisted.setReviewerNote(submitted.getReviewerNote());
            rowsToSave.add(persisted);
        }
        if (!rowsToSave.isEmpty()) {
            questionEvaluationRepository.saveAll(rowsToSave);
        }
    }

    private EvaluationSubmission buildLegacyEvaluationSubmission(
            Assessment assessment,
            Map<String, Double> manualScores,
            Map<String, QuestionInfo> questionMetadata,
            Map<String, Object> responses,
            int manualMaxLevel
    ) {
        List<QuestionEvaluation> evaluations = new ArrayList<>();
        Map<String, Double> scoreOverrides = new HashMap<>();

        for (Map.Entry<String, Double> entry : manualScores.entrySet()) {
            String responseKey = entry.getKey();
            Double score = entry.getValue();

            QuestionInfo questionInfo = requireQuestionInfo(questionMetadata, responseKey);
            validateManualScoreKeyAndRange(responseKey, score, manualMaxLevel, questionInfo, responses.get(responseKey));
            if (!isEligibleForManualEvaluation(questionInfo, responses.get(responseKey))) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Question is not eligible for manual evaluation: " + responseKey
                );
            }

            QuestionEvaluation evaluation = new QuestionEvaluation();
            evaluation.setAssessment(assessment);
            evaluation.setResponseKey(responseKey);
            evaluation.setQuestionId(questionInfo.getQuestionId());
            evaluation.setValidationStatus(QuestionEvaluationStatus.ACCEPTED);
            evaluation.setManualScore(score);
            evaluations.add(evaluation);
            scoreOverrides.put(responseKey, score);
        }

        return new EvaluationSubmission(evaluations, scoreOverrides);
    }

    private EvaluationSubmission buildStrictEvaluationSubmission(
            Assessment assessment,
            Map<String, QuestionEvaluationRequest> requestedEvaluations,
            Map<String, QuestionInfo> questionMetadata,
            Map<String, Object> responses,
            int manualMaxLevel
    ) {
        return buildEvaluationSubmission(
                assessment,
                requestedEvaluations,
                questionMetadata,
                responses,
                manualMaxLevel,
                true
        );
    }

    private EvaluationSubmission buildEvaluationSubmission(
            Assessment assessment,
            Map<String, QuestionEvaluationRequest> requestedEvaluations,
            Map<String, QuestionInfo> questionMetadata,
            Map<String, Object> responses,
            int manualMaxLevel,
            boolean requireComplete
    ) {
        Set<String> requiredReviewKeys = determineRequiredReviewKeys(
                assessment.getId(),
                questionMetadata,
                responses
        );
        List<QuestionEvaluation> evaluations = new ArrayList<>();
        Map<String, Double> scoreOverrides = new HashMap<>();

        if (requireComplete) {
            for (String requiredKey : requiredReviewKeys) {
                if (!requestedEvaluations.containsKey(requiredKey)) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Question must be reviewed before submission: " + requiredKey
                    );
                }
            }
        }

        for (Map.Entry<String, QuestionEvaluationRequest> entry : requestedEvaluations.entrySet()) {
            String responseKey = entry.getKey();
            if (responseKey == null || responseKey.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Question evaluation key cannot be empty.");
            }
            if (!requiredReviewKeys.contains(responseKey)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Question is not part of the review scope: " + responseKey
                );
            }

            QuestionInfo questionInfo = requireQuestionInfo(questionMetadata, responseKey);
            QuestionEvaluationRequest requested = entry.getValue();
            if (requested == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Question evaluation payload cannot be empty: " + responseKey
                );
            }

            QuestionEvaluationStatus status = requireComplete
                    ? parseEvaluationStatus(requested.getValidationStatus(), responseKey)
                    : parseOptionalEvaluationStatus(requested.getValidationStatus(), responseKey);
            if (requireComplete && status == QuestionEvaluationStatus.FLAGGED) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Flagged questions must be resolved or sent back before finishing: "
                                + responseKey
                );
            }
            if (requested.getQuestionId() != null
                    && !Objects.equals(requested.getQuestionId(), questionInfo.getQuestionId())) {
                throw new CodedResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "ASSESSMENT_RESPONSE_INVALID", "questionId does not match evaluation key: " + responseKey
                );
            }
            Double manualScore = requested.getManualScore();
            String reviewerNote = normalizeReviewerNote(requested.getReviewerNote(), responseKey);
            boolean manualScoreRequired = status == QuestionEvaluationStatus.ADJUSTED
                    || ("open_answer".equals(questionInfo.getType()) && isAnswered(responses.get(responseKey))
                        && !NotApplicableAnswers.isAnswer(responses.get(responseKey)));

            if (requireComplete && manualScoreRequired) {
                validateManualScoreKeyAndRange(responseKey, manualScore, manualMaxLevel, questionInfo, responses.get(responseKey));
            } else if (manualScore != null) {
                validateManualScoreKeyAndRange(responseKey, manualScore, manualMaxLevel, questionInfo, responses.get(responseKey));
            }

            if (requireComplete
                    && status == QuestionEvaluationStatus.ADJUSTED
                    && reviewerNote == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Adjusted questions require a reviewer note: " + responseKey
                );
            }
            if (requireComplete
                    && status == QuestionEvaluationStatus.FLAGGED
                    && reviewerNote == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Flagged questions require a reviewer note: " + responseKey
                );
            }

            QuestionEvaluation evaluation = new QuestionEvaluation();
            evaluation.setAssessment(assessment);
            evaluation.setResponseKey(responseKey);
            evaluation.setQuestionId(questionInfo.getQuestionId());
            evaluation.setValidationStatus(status);
            evaluation.setManualScore(manualScore);
            evaluation.setReviewerNote(reviewerNote);
            evaluations.add(evaluation);

            if (manualScore != null) {
                scoreOverrides.put(responseKey, manualScore);
            }
        }

        return new EvaluationSubmission(evaluations, scoreOverrides);
    }

    private Set<String> determineRequiredReviewKeys(
            Long assessmentId,
            Map<String, QuestionInfo> questionMetadata,
            Map<String, Object> responses
    ) {
        Set<String> requiredKeys = new LinkedHashSet<>();

        responses.forEach((responseKey, value) -> {
            if (questionMetadata.containsKey(responseKey) && isAnswered(value)) {
                requiredKeys.add(responseKey);
            }
        });

        // Historical response keys may differ; the persisted question ID is canonical.
        Map<Long, String> canonicalKeys = new HashMap<>();
        questionMetadata.forEach((key, info) -> canonicalKeys.put(info.getQuestionId(), key));
        for (QuestionEvaluation row : questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessmentId)) {
            String key = canonicalKeys.get(row.getQuestionId());
            if (key != null && row.getResponse() != null
                    && isAnswered(objectMapper.convertValue(row.getResponse(), Object.class))) {
                requiredKeys.add(key);
            }
        }
        return requiredKeys;
    }

    private void validateManualScoreKeyAndRange(
            String responseKey,
            Double score,
            int manualMaxLevel,
            QuestionInfo questionInfo,
            Object responseValue
    ) {
        if (responseKey == null || responseKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Manual score key cannot be empty.");
        }
        if (NotApplicableAnswers.isAnswer(responseValue)) {
            if (score == null || !Double.isFinite(score) || score < 0 || score > 1) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "N/A scores must be between 0 and 1.");
            }
            return;
        }
        if (questionInfo != null && "boolean".equalsIgnoreCase(questionInfo.getType())) {
            if (score == null || (Double.compare(score, 0.0) != 0 && Double.compare(score, 1.0) != 0)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Manual results for Boolean questions must be 0 or 1."
                );
            }
            return;
        }
        if (questionInfo != null && "multiple_choice".equalsIgnoreCase(questionInfo.getType())) {
            Set<Double> allowed = questionInfo.getMultipleChoiceAllowedScores();
            boolean configuredScore = score != null && Double.isFinite(score)
                    && score >= 0.0 && score <= 1.0
                    && (allowed == null || allowed.isEmpty()
                    || allowed.stream().anyMatch(configured -> Math.abs(configured - score) <= 1e-9));
            if (!configuredScore) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Manual results for Multiple-choice questions must match a configured option score."
                );
            }
            return;
        }
        if (questionInfo != null && ("multiple_selection".equalsIgnoreCase(questionInfo.getType())
                || "likert".equalsIgnoreCase(questionInfo.getType())
                || "numeric".equalsIgnoreCase(questionInfo.getType())
                || "percentage".equalsIgnoreCase(questionInfo.getType()))) {
            if (score == null || !Double.isFinite(score) || score < 0.0 || score > 1.0) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Manual results for Scale, Numeric, and Percentage questions must be normalized between 0 and 1."
                );
            }
            return;
        }
        if (questionInfo != null && "open_answer".equalsIgnoreCase(questionInfo.getType())) {
            if (score == null || !Double.isFinite(score) || score != Math.rint(score)
                    || score < 1 || score > manualMaxLevel) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Open Answer scores must select an integer maturity level between 1 and "
                                + manualMaxLevel + "."
                );
            }
            return;
        }
        if (score == null || !Double.isFinite(score) || score != Math.rint(score)
                || score < 1 || score > manualMaxLevel) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Manual scores must be between 1 and " + manualMaxLevel + " for this maturity model."
            );
        }
    }

    private QuestionInfo requireQuestionInfo(Map<String, QuestionInfo> questionMetadata, String responseKey) {
        QuestionInfo questionInfo = questionMetadata.get(responseKey);
        if (questionInfo == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid question key for manual evaluation: " + responseKey
            );
        }
        return questionInfo;
    }

    private QuestionEvaluationStatus parseEvaluationStatus(String rawStatus, String responseKey) {
        if (rawStatus == null || rawStatus.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Question evaluation status is required: " + responseKey
            );
        }
        try {
            return QuestionEvaluationStatus.valueOf(rawStatus.trim().toUpperCase());
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Question evaluation status must be ACCEPTED, ADJUSTED, or FLAGGED: " + responseKey
            );
        }
    }

    private QuestionEvaluationStatus parseOptionalEvaluationStatus(String rawStatus, String responseKey) {
        if (rawStatus == null || rawStatus.isBlank()) {
            return null;
        }
        return parseEvaluationStatus(rawStatus, responseKey);
    }

    private String normalizeReviewerNote(String reviewerNote, String responseKey) {
        TextLimits.requireAtMost(reviewerNote, TextLimits.DESCRIPTION, "Reviewer note for " + responseKey);
        if (reviewerNote == null) {
            return null;
        }
        String trimmed = reviewerNote.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public Map<String, Object> getOpenAnswerQuestions(Long assessmentId, User user) {
        Assessment assessment = assessmentRepository.findById(assessmentId)
                .orElseThrow(() -> new RuntimeException("Assessment not found"));
        getAssessmentById(assessmentId, user);
        return responseValues(
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessmentId), assessment.getMaturityModelId()
        );
    }

    public void deleteAssessment(Long id, User user) {
        Assessment assessment = assessmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Assessment not found"));
        if (assessment.isShared()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Shared assessments cannot be deleted through the individual workflow.");

        boolean isCuratorOrAdmin = RoleUtils.hasRequiredRole(user.getRole(), UserRole.CURATOR);
        boolean isOwner = assessment.getCampaign() == null && assessment.getUser() != null
                && assessment.getUser().getId().equals(user.getId());

        if (!isCuratorOrAdmin && !isOwner) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }

        // Delete assessment (cascade will automatically delete related DimensionResults)
        assessmentRepository.delete(assessment);
    }

    @Transactional(readOnly = true)
    private EvaluationCalculation calculateScoring(Map<String, Object> responses, Long maturityModelId) {
        Map<String, QuestionInfo> questionMetadata = loadQuestionMetadata(maturityModelId);
        Map<String, Double> scoredResponses = new HashMap<>();

        for (Map.Entry<String, Object> entry : Optional.ofNullable(responses).orElse(Map.of()).entrySet()) {
            String responseKey = entry.getKey();
            QuestionInfo questionInfo = questionMetadata.get(responseKey);
            if (questionInfo == null) {
                continue;
            }
            Double score = convertResponseToScore(entry.getValue(), questionInfo);
            if (score != null) {
                scoredResponses.put(responseKey, score);
            }
        }
        return aggregateEvaluation(scoredResponses, questionMetadata, maturityModelId, responses);
    }

    @Transactional(readOnly = true)
    private EvaluationCalculation calculateScoringFromScores(
            Map<String, Double> scores,
            Long maturityModelId,
            Map<String, Object> responses
    ) {
        Map<String, QuestionInfo> questionMetadata = loadQuestionMetadata(maturityModelId);
        Map<String, Double> validScores = new LinkedHashMap<>();
        Optional.ofNullable(scores).orElse(Map.of()).forEach((responseKey, score) -> {
            QuestionInfo questionInfo = questionMetadata.get(responseKey);
            if (questionInfo != null && score != null) {
                validScores.put(responseKey, score);
            }
        });
        return aggregateEvaluation(validScores, questionMetadata, maturityModelId, responses);
    }

    private record EvaluationCalculation(List<DimensionResult> dimensions, List<AssessmentElementResult> elements) {}

    private EvaluationCalculation aggregateEvaluation(
            Map<String, Double> scoredResponses,
            Map<String, QuestionInfo> metadata,
            Long maturityModelId,
            Map<String, Object> responses) {
        MaturityModel model = maturityModelId == null ? null : maturityModelRepository.findById(maturityModelId).orElse(null);
        if (model == null || model.getDimensions() == null) return new EvaluationCalculation(List.of(), List.of());
        Map<String, Object> answers = responses == null ? Map.of() : responses;
        int maxLevel = maturityScoringService.resolveMaxLevelNumber(model.getLevels());
        List<AssessmentElementResult> elements = new ArrayList<>();
        List<DimensionResult> dimensions = new ArrayList<>();
        List<ScoreNode> dimensionNodes = new ArrayList<>();
        Map<ScoreNode, ConditionalGating.Child> gatingChildren = new IdentityHashMap<>();
        for (Dimension dimension : model.getDimensions()) {
            List<ScoreNode> modules = new ArrayList<>();
            for (Module module : Optional.ofNullable(dimension.getModules()).orElse(List.of())) {
                if (Boolean.FALSE.equals(module.getVisible())) continue;
                List<ScoreNode> practices = new ArrayList<>();
                for (Practice practice : Optional.ofNullable(module.getPractices()).orElse(List.of())) {
                    List<ScoreNode> questions = new ArrayList<>();
                    for (Question question : Optional.ofNullable(practice.getQuestions()).orElse(List.of())) {
                        boolean visible = isQuestionVisible(question, answers);
                        boolean defaulted = !visible && question.getHiddenScore() != null;
                        if (!visible && !defaulted) continue;
                        String practiceId = practice.getId() == null ? practice.getName() : String.valueOf(practice.getId());
                        String key = dimension.getDimensionId() + "_" + module.getCode() + "_" + practiceId + "_" + question.getId();
                        boolean answered = visible && isAnswered(answers.get(key));
                        Double score = defaulted ? question.getHiddenScore() : answered ? scoredResponses.get(key) : null;
                        QuestionInfo info = metadata.get(key);
                        if (score != null && Double.isFinite(score) && info != null) {
                            boolean normalized = defaulted || NotApplicableAnswers.isAnswer(answers.get(key)) || !"open_answer".equalsIgnoreCase(info.getType());
                            score = maturityScoringService.roundAndClampNormalized(normalized ? score : maturityScaleScoreToNormalized(score, maxLevel));
                        } else score = null;
                        ScoreNode node = new ScoreNode(score, childWeight(question.getWeight()), 1,
                                score == null ? 0 : score * childWeight(question.getWeight()) * childWeight(practice.getWeight()),
                                answered || defaulted ? 100 : 0, answered || defaulted ? 100 : 0,
                                !answered && !defaulted ? "unanswered" : score == null ? "unscored" : "computed");
                        Integer choiceIndex = answers instanceof ResponseValues values && values.answers.get(question.getId()) != null
                                ? values.answers.get(question.getId()).choiceIndex() : null;
                        List<QuestionChoiceDTO> choices = "multiple_choice".equals(question.getType()) ? info == null ? null : info.choiceOptions
                                : "multiple_selection".equals(question.getType()) ? info == null ? null : info.selectionOptions : null;
                        JsonNode answer = answered ? ConditionalGating.answerValue(question.getType(), answers.get(key), choiceIndex, choices, objectMapper) : null;
                        gatingChildren.put(node, new ConditionalGating.Child(dimension.getDimensionId() + "." + module.getCode() + "." + practice.getCode() + "." + question.getCode(),
                                node.score(), node.state(), null, null, answered, answer));
                        questions.add(node);
                        elements.add(elementResult("question", dimension.getDimensionId(), module.getCode(), practice.getCode(),
                                question.getCode(), key, question.getText(), node, visible, defaulted ? "default" : answered ? "respondent" : null));
                    }
                    ScoreNode node = aggregateNodes(questions, practice.getAggregationRule(), practice.getWeight(),
                            practice.getMinimumCoverage(), practice.getMinimumIncludedCount(), practice.getChildStateGatingRules(), practice.getConditionalGatingRules(), practice.getScoreLimits(), questions.stream().map(gatingChildren::get).toList());
                    gatingChildren.put(node, new ConditionalGating.Child(dimension.getDimensionId() + "." + module.getCode() + "." + practice.getCode(), node.score(), node.state(), node.coverage(), node.includedCount(), false, null));
                    practices.add(node);
                    elements.add(elementResult("practice", dimension.getDimensionId(), module.getCode(), practice.getCode(),
                            null, null, practice.getName(), node));
                }
                ScoreNode node = aggregateNodes(practices, module.getAggregationRule(), module.getWeight(),
                        module.getMinimumCoverage(), module.getMinimumIncludedCount(), module.getChildStateGatingRules(), module.getConditionalGatingRules(), module.getScoreLimits(), practices.stream().map(gatingChildren::get).toList());
                gatingChildren.put(node, new ConditionalGating.Child(dimension.getDimensionId() + "." + module.getCode(), node.score(), node.state(), node.coverage(), node.includedCount(), false, null));
                modules.add(node);
                elements.add(elementResult("module", dimension.getDimensionId(), module.getCode(), null,
                        null, null, module.getName(), node));
            }
            // A dimension consisting entirely of explicitly hidden modules was not presented.
            if (modules.isEmpty()) continue;
            ScoreNode node = aggregateNodes(modules, dimension.getAggregationRule(), dimension.getWeight(),
                    dimension.getMinimumCoverage(), dimension.getMinimumIncludedCount(), dimension.getChildStateGatingRules(), dimension.getConditionalGatingRules(), dimension.getScoreLimits(), modules.stream().map(gatingChildren::get).toList());
            dimensionNodes.add(node);
            elements.add(elementResult("dimension", dimension.getDimensionId(), null, null, null, null, dimension.getName(), node));
            dimensions.add(toDimensionResult(dimension, node, maxLevel, model.getLevels()));
        }
        ScoreNode global = aggregateNodes(dimensionNodes, model.getAggregationRule(), 1.0, 0.0, 0.0);
        // The existing global mapping aggregates awarded dimension levels rather than normalized child scores.
        Double globalScore = "withheld".equals(global.state()) ? null
                : maturityScaleScoreToNormalized(calculateOverallScore(dimensions, model), maxLevel);
        elements.add(elementResult("global", null, null, null, null, null, model.getName(),
                new ScoreNode(globalScore, 1, global.totalQuestions(), global.totalScore(), global.includedCount(), global.coverage(), global.state())));
        return new EvaluationCalculation(dimensions, elements);
    }

    private ScoreNode aggregateNodes(List<ScoreNode> children, AggregationRule rule, Double weight,
                                     Double minimumCoverage, Double minimumIncludedCount) {
        return aggregateNodes(children, rule, weight, minimumCoverage, minimumIncludedCount, List.of(), List.of(), List.of(), List.of());
    }

    private ScoreNode aggregateNodes(List<ScoreNode> children, AggregationRule rule, Double weight,
                                     Double minimumCoverage, Double minimumIncludedCount,
                                     List<ChildStateGatingRule> stateRules, List<ConditionalGatingRule> conditionalRules, List<ScoreLimit> scoreLimits,
                                     List<ConditionalGating.Child> gatingChildren) {
        List<ScoreNode> included = children.stream().filter(child -> child.score() != null && ("computed".equals(child.state()) || "flagForReview".equals(child.state()))).toList();
        double includedCount = children.stream().mapToDouble(child -> "withheld".equals(child.state()) ? 0 : child.includedCount()).average().orElse(0);
        boolean weightedMean = rule == null || rule == AggregationRule.WEIGHTED_AVERAGE;
        double totalWeight = children.stream().mapToDouble(ScoreNode::weight).sum();
        double coverage = weightedMean && totalWeight > 0
                ? children.stream().mapToDouble(child -> child.weight() * ("withheld".equals(child.state()) ? 0 : child.includedCount())).sum() / totalWeight
                : includedCount;
        boolean withheld = included.isEmpty()
                || includedCount + 1e-7 < threshold(minimumIncludedCount)
                || (weightedMean && coverage + 1e-7 < threshold(minimumCoverage));
        boolean flagged = false;
        Set<ChildStateGatingRule> matchingStateRules = new HashSet<>();
        for (var stateRule : stateRules == null ? List.<ChildStateGatingRule>of() : stateRules) {
            java.util.function.Predicate<ScoreNode> matches = child -> "computed".equals(stateRule.state())
                    ? "computed".equals(child.state()) || "flagForReview".equals(child.state())
                    : "withheld".equals(child.state());
            boolean matched = switch (stateRule.quantifier()) {
                case "any" -> children.stream().anyMatch(matches);
                case "every" -> children.stream().allMatch(matches);
                case "no" -> children.stream().noneMatch(matches);
                default -> false;
            };
            if (matched) {
                matchingStateRules.add(stateRule);
                withheld |= "withheld".equals(stateRule.effect());
                flagged |= "flagForReview".equals(stateRule.effect());
            }
        }
        var conditionalEffects = ConditionalGating.evaluate(conditionalRules, gatingChildren);
        withheld |= conditionalEffects.withheld();
        flagged |= conditionalEffects.flagged();
        var bounds = withheld ? new ScoreLimits.Bounds(0, 1, false)
                : ScoreLimits.evaluate(scoreLimits, stateRules, conditionalRules, matchingStateRules::contains,
                    condition -> ConditionalGating.evaluate(List.of(condition), gatingChildren).flagged());
        withheld |= bounds.invalid();
        Double score = withheld ? null : maturityScoringService.aggregate(
                included.stream().map(ScoreNode::score).toList(), included.stream().map(ScoreNode::weight).toList(), rule);
        // Apply bounds last so normal score rounding cannot cross a precise floor or ceiling.
        score = bounds.apply(score == null ? null : maturityScoringService.roundAndClampNormalized(score));
        return new ScoreNode(score, childWeight(weight),
                children.stream().mapToInt(ScoreNode::totalQuestions).sum(),
                children.stream().mapToDouble(ScoreNode::totalScore).sum(),
                includedCount, coverage, withheld ? "withheld" : flagged ? "flagForReview" : "computed");
    }

    private double threshold(Double percentage) {
        return percentage == null ? 0 : percentage;
    }

    private double childWeight(Double weight) {
        return weight != null && Double.isFinite(weight) && weight >= 0 ? weight : 1;
    }

    private AssessmentElementResult elementResult(String type, String dimensionId, String moduleCode,
            String practiceCode, String questionCode, String responseKey, String name, ScoreNode node) {
        return new AssessmentElementResult(type, dimensionId, moduleCode, practiceCode, questionCode, responseKey,
                name, node.state(), node.score(), node.includedCount(), node.coverage());
    }

    private AssessmentElementResult elementResult(String type, String dimensionId, String moduleCode, String practiceCode,
            String questionCode, String responseKey, String name, ScoreNode node, boolean visible, String source) {
        return new AssessmentElementResult(type, dimensionId, moduleCode, practiceCode, questionCode, responseKey,
                name, node.state(), node.score(), node.includedCount(), node.coverage(), visible, source);
    }

    private DimensionResult toDimensionResult(Dimension dimension, ScoreNode node, int maxLevel, List<MaturityLevel> levels) {
        DimensionResult result = new DimensionResult();
        result.setDimensionId(dimension.getDimensionId());
        result.setDimensionName(dimension.getName());
        result.setDimensionDescription(dimension.getDescription() == null ? "" : dimension.getDescription());
        result.setIncludedCount(node.includedCount());
        result.setCoverage(node.coverage());
        result.setScoreState(node.state());
        if (node.score() != null) {
            result.setAverageScore(projectNormalizedScoreToMaturityScale(node.score(), maxLevel));
            result.setPercentageScore(normalizedScoreToPercentage(node.score()));
            int level = maturityScoringService.mapNormalizedScoreToLevel(node.score(), dimension.getMappingRules(), maxLevel);
            result.setMaturityLevelNumber(level);
            result.setMaturityLevel(maturityScoringService.getLevelName(level, levels));
        }
        result.setTotalQuestions(node.totalQuestions());
        result.setTotalScore(node.totalScore());
        return result;
    }

    private void applyScoringSnapshot(Assessment assessment, EvaluationCalculation calculation) {
        assessment.setElementResults(calculation.elements());
        AssessmentElementResult global = calculation.elements().stream().filter(element -> "global".equals(element.elementType())).findFirst().orElse(null);
        assessment.setCoverage(global == null ? 0 : global.coverage());
        assessment.setIncludedCount(global == null ? 0 : global.includedCount());
        assessment.setScoreState(global == null ? "withheld" : global.state());
        if (global == null || "withheld".equals(global.state())) {
            assessment.setOverallAverage(null);
            assessment.setOverallPercentageScore(null);
            assessment.setOverallMaturityLevel(null);
        }
    }

    private double calculateOverallScore(List<DimensionResult> dimensionResults, MaturityModel model) {
        if (dimensionResults == null || dimensionResults.isEmpty()) {
            return 0.0;
        }
        dimensionResults = dimensionResults.stream()
                .filter(result -> !"withheld".equals(result.getScoreState()) && result.getAverageScore() != null).toList();
        Map<String, Double> weightsByDimension = model == null || model.getDimensions() == null
                ? Map.of()
                : model.getDimensions().stream().collect(Collectors.toMap(
                        Dimension::getDimensionId,
                        dimension -> positiveWeight(dimension.getWeight()),
                        (left, right) -> right
                ));
        double overallScore = maturityScoringService.aggregate(
                dimensionResults.stream()
                        .map(result -> result.getMaturityLevelNumber() != null
                                ? result.getMaturityLevelNumber().doubleValue()
                                : result.getAverageScore())
                        .toList(),
                dimensionResults.stream()
                        .map(result -> weightsByDimension.getOrDefault(result.getDimensionId(), 1.0))
                        .toList(),
                model != null ? model.getAggregationRule() : null
        );
        return roundScore(overallScore);
    }

    private double maturityScaleScoreToNormalized(double score, int maxLevelNumber) {
        if (maxLevelNumber <= 1) {
            return 0.0;
        }
        return clampNormalized((score - 1.0) / (maxLevelNumber - 1.0));
    }

    private double projectNormalizedScoreToMaturityScale(double score, int maxLevelNumber) {
        if (maxLevelNumber <= 1) {
            return 1.0;
        }
        return roundScore(1.0 + clampNormalized(score) * (maxLevelNumber - 1.0));
    }

    private double normalizedScoreToPercentage(double score) {
        return Math.round(clampNormalized(score) * 1000.0) / 10.0;
    }

    private double clampNormalized(double score) {
        return Math.max(0.0, Math.min(1.0, score));
    }

    private double positiveWeight(Double weight) {
        return weight != null && Double.isFinite(weight) && weight > 0.0 ? weight : 1.0;
    }

    private double roundScore(double score) {
        return Math.round(score * 10.0) / 10.0;
    }

    private record ScoreNode(Double score, double weight, int totalQuestions, double totalScore,
                             double includedCount, double coverage, String state) {}


    private boolean isEligibleForManualEvaluation(QuestionInfo questionInfo, Object responseValue) {
        if (questionInfo == null) {
            return false;
        }
        if (!isAnswered(responseValue)) {
            return false;
        }
        return "open_answer".equals(questionInfo.getType()) && !NotApplicableAnswers.isAnswer(responseValue);
    }

    private boolean isAnswered(Object value) {
        if (value == null) {
            return false;
        }
        if (value instanceof String) {
            return !((String) value).trim().isEmpty();
        }
        return true;
    }

    private String normalizeEvaluatorInsight(String evaluatorInsight) {
        if (evaluatorInsight == null) {
            return null;
        }
        String trimmed = evaluatorInsight.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private void applyModelMetadata(List<AssessmentResponse> responses) {
        if (responses == null || responses.isEmpty()) {
            return;
        }
        Set<Long> ids = responses.stream()
                .map(AssessmentResponse::getMaturityModelId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return;
        }

        refreshEvidenceLifecycle(responses);

        Map<Long, Object[]> metadataByModelId = maturityModelRepository
                .findAssessmentMetadataByIdIn(ids)
                .stream()
                .collect(Collectors.toMap(row -> (Long) row[0], row -> row));

        for (AssessmentResponse r : responses) {
            Object[] metadata = metadataByModelId.get(r.getMaturityModelId());
            if (metadata != null) {
                r.setDomainName(metadata.length > 1 ? (String) metadata[1] : null);
                r.setMaturityModelVersion(metadata.length > 2 ? (Integer) metadata[2] : null);
            }
        }
    }

    private void refreshEvidenceLifecycle(List<AssessmentResponse> responses) {
        Map<AssessmentResponse, Map<String, Object>> values = new IdentityHashMap<>();
        for (var response : responses) {
            ResponseValues answers = new ResponseValues();
            if (response.getQuestionEvaluations() != null) response.getQuestionEvaluations().forEach((key, item) -> {
                answers.put(key, item.getResponse());
                answers.answers.put(item.getQuestionId(), new QuestionDependencies.Answer(item.getResponse(), item.getChoiceIndex()));
            });
            values.put(response, answers);
        }
        evidenceLifecycleService.enrich(responses, (question, response) -> isQuestionVisible(question, values.get(response)));
    }

    /** Reevaluate historical validity after an evidence/reference-date edit. Numeric
     * scores are controlled by answer scoring and the evaluator, never evidence age. */
    public void refreshEvidenceValidity(AssessmentResponse response) {
        refreshEvidenceLifecycle(List.of(response));
    }

    private void enrichModelMetadata(AssessmentResponse response) {
        if (response == null) {
            return;
        }
        applyModelMetadata(Collections.singletonList(response));
    }

    private AssessmentResponse convertToResponse(Assessment assessment) {
        List<DimensionResult> dimensionResults = dimensionResultRepository.findByAssessmentId(assessment.getId());
        return convertToResponse(assessment, dimensionResults);
    }

    private AssessmentResponse convertToResponse(Assessment assessment, List<DimensionResult> dimensionResults) {
        AssessmentResponse response = new AssessmentResponse();
        AssessmentStatus status = resolveAssessmentStatus(assessment);
        response.setId(assessment.getId());
        response.setTargetProfile(assessment.getTargetProfile());
        response.setShared(assessment.isShared());
        response.setAssessedOrganizationId(assessment.getAssessedOrganization() == null ? null : assessment.getAssessedOrganization().getId());
        response.setAssessedOrganizationName(assessment.getAssessedOrganization() == null ? null : assessment.getAssessedOrganization().getName());
        response.setMetadataRevision(assessment.getMetadataRevision());
        response.setName(assessment.getName());
        response.setContext(assessment.getContext());
        if (assessment.getUser() != null) { response.setUserId(assessment.getUser().getId()); response.setUserEmail(assessment.getUser().getEmail()); }
        if (assessment.getCampaign() != null) { response.setCampaignId(assessment.getCampaign().getId()); response.setCampaignEndsAt(assessment.getCampaign().getEndsAt()); response.setCampaignName(assessment.getCampaign().getName()); }
        if (assessment.getCampaignParticipant() != null) response.setCampaignParticipantId(assessment.getCampaignParticipant().getId());
        response.setProfiling(assessment.getProfiling());
        response.setTargetProfileComparison(assessment.getProfiling() != null && assessment.getProfiling().complete() && assessment.getProfiling().profileId() != null ? assessment.getTargetProfileComparison() : null);
        response.setOverallAverage(assessment.getOverallAverage());
        response.setCoverage(assessment.getCoverage());
        response.setIncludedCount(assessment.getIncludedCount());
        response.setScoreState(assessment.getScoreState());
        response.setElementResults(assessment.getElementResults());
        response.setOverallPercentageScore(assessment.getOverallPercentageScore());
        response.setOverallMaturityLevel(assessment.getOverallMaturityLevel());
        response.setStatus(status.name());
        response.setIsCompleted(status == AssessmentStatus.COMPLETED);
        response.setMaturityModelId(assessment.getMaturityModelId());
        response.setReferenceDate(assessment.getReferenceDate());
        response.setReferenceDateInferred(assessment.isReferenceDateInferred());
        response.setEvaluatorInsight(assessment.getEvaluatorInsight());

        response.setQuestionEvaluations(readQuestionEvaluations(assessment.getId()));

        response.setCreatedAt(assessment.getCreatedAt());
        response.setUpdatedAt(assessment.getUpdatedAt());

        List<DimensionResultResponse> dimensionResponses = dimensionResults.stream()
                .map(this::convertToDimensionResponse)
                .collect(Collectors.toList());
        response.setDimensionResults(dimensionResponses);

        return response;
    }

    private AssessmentResponse convertToResponseWithUserInfo(Assessment assessment) {
        List<DimensionResult> dimensionResults = dimensionResultRepository.findByAssessmentId(assessment.getId());
        AssessmentResponse response = convertToResponse(assessment, dimensionResults);

        // Include user information
        if (assessment.getUser() != null) {
            response.setUserId(assessment.getUser().getId());
            response.setUserEmail(assessment.getUser().getEmail());
        } else if (assessment.getCampaignParticipant() != null) {
            response.setUserEmail(assessment.getCampaignParticipant().getEmail());
        }

        if (assessment.getCampaign() != null) {
            response.setCampaignId(assessment.getCampaign().getId()); response.setCampaignEndsAt(assessment.getCampaign().getEndsAt());
            response.setCampaignName(assessment.getCampaign().getName());
        }
        if (assessment.getCampaignParticipant() != null) {
            response.setCampaignParticipantId(assessment.getCampaignParticipant().getId());
        }

        return response;
    }

    private Map<String, QuestionEvaluationResponse> readQuestionEvaluations(Long assessmentId) {
        if (assessmentId == null) {
            return Map.of();
        }

        return questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessmentId)
                .stream()
                .collect(Collectors.toMap(
                        QuestionEvaluation::getResponseKey,
                        this::convertToQuestionEvaluationResponse,
                        (left, right) -> right,
                        LinkedHashMap::new
                ));
    }

    private QuestionEvaluationResponse convertToQuestionEvaluationResponse(QuestionEvaluation evaluation) {
        QuestionEvaluationResponse response = new QuestionEvaluationResponse();
        response.setId(evaluation.getId());
        response.setResponseKey(evaluation.getResponseKey());
        response.setQuestionId(evaluation.getQuestionId());
        response.setResponse(
                evaluation.getResponse() != null
                        ? objectMapper.convertValue(evaluation.getResponse(), Object.class)
                        : null
        );
        response.setChoiceIndex(evaluation.getChoiceIndex());
        response.setInitialScore(evaluation.getInitialScore());
        response.setRespondentJustification(evaluation.getRespondentJustification());
        response.setValidationStatus(
                evaluation.getValidationStatus() != null
                        ? evaluation.getValidationStatus().name()
                        : null
        );
        response.setManualScore(evaluation.getManualScore());
        response.setReviewerNote(evaluation.getReviewerNote());
        response.setRespondentUpdated(
                Boolean.TRUE.equals(evaluation.getRespondentUpdated())
        );
        response.setCreatedAt(evaluation.getCreatedAt());
        response.setUpdatedAt(evaluation.getUpdatedAt());
        return response;
    }

    private DimensionResultResponse convertToDimensionResponse(DimensionResult result) {
        DimensionResultResponse response = new DimensionResultResponse();
        response.setDimensionId(result.getDimensionId());
        response.setDimensionName(result.getDimensionName());
        response.setDimensionDescription(result.getDimensionDescription());
        response.setAverageScore(result.getAverageScore());
        response.setCoverage(result.getCoverage());
        response.setIncludedCount(result.getIncludedCount());
        response.setScoreState(result.getScoreState());
        response.setPercentageScore(result.getPercentageScore());
        response.setMaturityLevel(result.getMaturityLevel());
        response.setMaturityLevelNumber(result.getMaturityLevelNumber());
        response.setTotalQuestions(result.getTotalQuestions());
        response.setTotalScore(result.getTotalScore());
        return response;
    }

    private boolean checkIfMaturityModelIsAutoEvaluated(Long maturityModelId) {
        if (maturityModelId == null) {
            return true; // Default to auto-evaluated if no model specified
        }

        return maturityModelRepository.findById(maturityModelId)
                .map(maturityModel -> maturityModel.getAutoEvaluated() != null ? maturityModel.getAutoEvaluated() : true)
                .orElse(true); // Default to auto-evaluated if model not found
    }

    record PrerequisiteResponse(Long questionId, JsonNode response,
                                Integer choiceIndex, String justification) {}
    record PrerequisiteEvidence(Long practiceId, EvidenceType type, String description, String url,
                                String filePath, Set<Long> questionIds, String requirementCode, java.time.LocalDate collectedAt) {}
    record PrerequisiteSnapshot(Map<String, PrerequisiteResponse> responses,
                                Map<Long, PrerequisiteEvidence> evidence) {}

    /** Capture content before any writes so relocking never erases existing downstream work. */
    PrerequisiteSnapshot capturePrerequisiteSnapshot(AssessmentRequest request, Long draftId,
                                                   User user, CampaignParticipant participant) {
        if (request == null || request.getMaturityModelId() == null) return null;
        MaturityModel model = maturityModelRepository.findById(request.getMaturityModelId()).orElse(null);
        if (model == null || !hasModulePrerequisites(model)) return null;
        Assessment assessment;
        if (participant != null) assessment = requireCampaignRespondentAssessmentForUpdate(participant);
        else if (draftId != null) assessment = requireOwnedRespondentAssessmentForUpdate(draftId, user);
        else {
            User lockedUser = lockUserForDraftCreation(user);
            assessment = assessmentRepository.findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(
                    lockedUser.getId(), request.getMaturityModelId(), AssessmentStatus.DRAFT).orElse(null);
        }
        Map<String, PrerequisiteResponse> responses = new HashMap<>();
        Map<Long, PrerequisiteEvidence> evidence = new HashMap<>();
        if (assessment != null && assessment.getId() != null) {
            for (QuestionEvaluation row : questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId())) {
                responses.put(row.getResponseKey(), new PrerequisiteResponse(row.getQuestionId(), row.getResponse(),
                        row.getChoiceIndex(), normalizeRespondentJustification(row.getRespondentJustification())));
            }
            for (Evidence item : evidenceRepository.findByAssessmentIdOrderByIdAsc(assessment.getId())) {
                evidence.put(item.getId(), prerequisiteEvidence(item));
            }
        }
        return new PrerequisiteSnapshot(responses, evidence);
    }

    void requireModuleUnlockedForEvidence(Assessment assessment, Practice practice) {
        Module module = practice == null ? null : practice.getModule();
        if (module == null || module.getPrerequisiteModuleCodes() == null || module.getPrerequisiteModuleCodes().isEmpty()) return;
        MaturityModel model = maturityModelRepository.findById(assessment.getMaturityModelId())
                .orElseThrow(() -> new ResourceNotFoundException("Maturity model not found"));
        Map<String, Object> responses = responseValues(
                questionEvaluationRepository.findByAssessmentIdOrderByIdAsc(assessment.getId()), model.getId());
        var practiceEvidence = evidenceRepository.findByAssessmentIdOrderByIdAsc(assessment.getId());
        Map<Module, ModulePrerequisites.State> states = ModulePrerequisites.states(model,
                question -> isQuestionVisible(question, responses),
                question -> { String key = findQuestionKey(question.getId(), responses);
                    return key != null && isAnswered(responses.get(key)); }, candidatePractice -> hasRequiredPracticeEvidence(candidatePractice, question -> isQuestionVisible(question, responses),
                        code -> practiceEvidence.stream().anyMatch(item -> candidatePractice.getId().equals(item.getPractice().getId())
                                && (code == null || code.equals(item.getRequirementCode())))));
        ModulePrerequisites.State state = states.get(module);
        if (state == null && module.getId() != null) state = states.entrySet().stream()
                .filter(entry -> module.getId().equals(entry.getKey().getId())).map(Map.Entry::getValue).findFirst().orElse(null);
        if (state == null || state.locked()) throw new IllegalOperationException("MODULE_PREREQUISITES_INCOMPLETE",
                "Module '" + module.getName() + "' is locked until its prerequisites are complete. Existing evidence is retained.");
    }

    private boolean hasRequiredPracticeEvidence(Practice practice, java.util.function.Predicate<Question> visible,
                                               java.util.function.Predicate<String> supplied) {
        var requirements = practice.getEvidenceRequirements();
        if (requirements == null || requirements.isEmpty()) return !Boolean.TRUE.equals(practice.getRequiresEvidence()) || supplied.test(null);
        return requirements.stream().filter(item -> Boolean.TRUE.equals(item.getRequired()))
                .filter(item -> EvidenceApplicability.active(item, practice, visible))
                .allMatch(item -> supplied.test(item.getCode()));
    }

    private boolean hasModulePrerequisites(MaturityModel model) {
        return Optional.ofNullable(model.getDimensions()).orElse(List.of()).stream()
                .flatMap(dimension -> Optional.ofNullable(dimension.getModules()).orElse(List.of()).stream())
                .anyMatch(module -> module.getPrerequisiteModuleCodes() != null && !module.getPrerequisiteModuleCodes().isEmpty());
    }

    private PrerequisiteEvidence prerequisiteEvidence(Evidence item) {
        return new PrerequisiteEvidence(item.getPractice() == null ? null : item.getPractice().getId(),
                item.getEvidenceType(), item.getDescription(), item.getExternalUrl(), item.getFilePath(),
                Optional.ofNullable(item.getReferencedQuestions()).orElse(Set.of()).stream()
                        .map(Question::getId).collect(Collectors.toSet()), item.getRequirementCode(), item.getCollectedAt());
    }

    private boolean samePrerequisiteResponse(PrerequisiteResponse previous, PrerequisiteResponse next, Question question) {
        if (previous == null || next == null) return previous == next;
        if (!Objects.equals(previous.questionId(), next.questionId())
                || !Objects.equals(previous.choiceIndex(), next.choiceIndex())
                || !Objects.equals(previous.justification(), next.justification())) return false;
        JsonNode before = previous.response();
        JsonNode after = next.response();
        if (before == null || after == null) return before == after;
        if (NotApplicableAnswers.isAnswer(before) || NotApplicableAnswers.isAnswer(after)) return before.equals(after);
        if ("boolean".equals(question.getType())) {
            Boolean answer = parseBooleanAnswer(objectMapper.convertValue(before, Object.class));
            return answer != null && answer.equals(parseBooleanAnswer(objectMapper.convertValue(after, Object.class)));
        }
        if (!"open_answer".equals(question.getType()) && before.isValueNode() && after.isValueNode()) {
            try { return new BigDecimal(before.asText()).compareTo(new BigDecimal(after.asText())) == 0; }
            catch (NumberFormatException ignored) { return before.equals(after); }
        }
        return before.equals((left, right) -> left.isNumber() && right.isNumber()
                ? left.decimalValue().compareTo(right.decimalValue()) : left.equals(right) ? 0 : 1, after);
    }

    /** Runs after evidence synchronization, in the same transaction as the complete save. */
    void validateModulePrerequisiteAccess(AssessmentRequest request, AssessmentResponse response,
                                         PrerequisiteSnapshot snapshot, boolean submitting) {
        if (request == null || request.getMaturityModelId() == null) return;
        MaturityModel model = maturityModelRepository.findById(request.getMaturityModelId()).orElse(null);
        if (model == null || !hasModulePrerequisites(model)) return;
        Map<String, Object> responses = responseValues(request);
        var practiceEvidence = Optional.ofNullable(response.getEvidence()).orElse(List.of());
        Map<Module, ModulePrerequisites.State> states = ModulePrerequisites.states(model,
                question -> isQuestionVisible(question, responses),
                question -> { String key = findQuestionKey(question.getId(), responses);
                    return key != null && isAnswered(responses.get(key)); }, practice -> hasRequiredPracticeEvidence(practice, question -> isQuestionVisible(question, responses),
                        code -> practiceEvidence.stream().anyMatch(item -> practice.getId().equals(item.getPracticeId())
                                && (code == null || code.equals(item.getRequirementCode())))));
        Map<Long, PrerequisiteEvidence> currentEvidence = new HashMap<>();
        if (response.getId() != null) {
            for (Evidence item : evidenceRepository.findByAssessmentIdOrderByIdAsc(response.getId()))
                currentEvidence.put(item.getId(), prerequisiteEvidence(item));
        }
        PrerequisiteSnapshot previous = snapshot == null ? new PrerequisiteSnapshot(Map.of(), Map.of()) : snapshot;
        for (Dimension dimension : Optional.ofNullable(model.getDimensions()).orElse(List.of())) {
            for (Module module : Optional.ofNullable(dimension.getModules()).orElse(List.of())) {
                ModulePrerequisites.State state = states.get(module);
                if (Boolean.FALSE.equals(module.getVisible()) || state == null || !state.locked()) continue;
                String message = "Module '" + module.getName() + "' is locked. Complete prerequisites: "
                        + String.join(", ", state.missing()) + ". Existing answers are retained.";
                if (submitting) throw new IllegalOperationException("MODULE_PREREQUISITES_INCOMPLETE", message);
                Set<Long> practiceIds = new HashSet<>();
                for (Practice practice : Optional.ofNullable(module.getPractices()).orElse(List.of())) {
                    practiceIds.add(practice.getId());
                    String practiceId = practice.getId() == null ? practice.getName() : practice.getId().toString();
                    for (Question question : Optional.ofNullable(practice.getQuestions()).orElse(List.of())) {
                        String key = dimension.getDimensionId() + "_" + module.getCode() + "_" + practiceId + "_" + question.getId();
                        QuestionResponseRequest submitted = request.getQuestionResponses() == null ? null : request.getQuestionResponses().get(key);
                        PrerequisiteResponse next = submitted == null ? null : new PrerequisiteResponse(submitted.getQuestionId(),
                                objectMapper.valueToTree(submitted.getResponse()), submitted.getChoiceIndex(),
                                normalizeRespondentJustification(submitted.getRespondentJustification()));
                        if (!samePrerequisiteResponse(previous.responses().get(key), next, question))
                            throw new IllegalOperationException("MODULE_PREREQUISITES_INCOMPLETE", message);
                    }
                }
                Map<Long, PrerequisiteEvidence> before = previous.evidence().entrySet().stream()
                        .filter(entry -> practiceIds.contains(entry.getValue().practiceId()))
                        .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
                Map<Long, PrerequisiteEvidence> after = currentEvidence.entrySet().stream()
                        .filter(entry -> practiceIds.contains(entry.getValue().practiceId()))
                        .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
                if (!before.equals(after)) throw new IllegalOperationException("MODULE_PREREQUISITES_INCOMPLETE", message);
            }
        }
    }

    private void validateRequiredResponses(MaturityModel model, AssessmentRequest request) {
        Map<String, Object> responses = responseValues(request);
        int unansweredRequired = 0;

        for (Dimension dimension : Optional.ofNullable(model.getDimensions()).orElse(List.of())) {
            for (Module module : Optional.ofNullable(dimension.getModules()).orElse(List.of())) {
                if (Boolean.FALSE.equals(module.getVisible())) continue;
                for (Practice practice : Optional.ofNullable(module.getPractices()).orElse(List.of())) {
                    for (Question question : Optional.ofNullable(practice.getQuestions()).orElse(List.of())) {
                        if (question.getId() == null
                                || !Boolean.TRUE.equals(question.getRequired())
                                || !isQuestionVisible(question, responses)) {
                            continue;
                        }
                        String key = findQuestionKey(question.getId(), responses);
                        if (key == null || !isAnswered(responses.get(key))) {
                            unansweredRequired++;
                        }
                    }
                }
            }
        }

        if (unansweredRequired > 0) {
            throw new IllegalOperationException(
                    "REQUIRED_QUESTIONS_UNANSWERED",
                    unansweredRequired + " required question(s) still need an answer.");
        }
    }

    boolean isQuestionVisible(Question question, Map<String, Object> responses) {
        if (question.getPractice() != null && question.getPractice().getModule() != null
                && Boolean.FALSE.equals(question.getPractice().getModule().getVisible())) return false;
        if (responses instanceof ResponseValues values && values.visibility.containsKey(question.getId()))
            return Boolean.TRUE.equals(values.visibility.get(question.getId()));
        return QuestionDependencies.active(question, id -> {
            if (responses instanceof ResponseValues values) return values.answers.get(id);
            String key = findQuestionKey(id, responses);
            return key == null ? null : new QuestionDependencies.Answer(responses.get(key), null);
        }, objectMapper);
    }

    private String findQuestionKey(Long questionId, Map<String, Object> responses) {
        String suffix = "_" + questionId;
        return responses.keySet().stream()
                .filter(key -> key != null && !key.endsWith("_justification") && key.endsWith(suffix))
                .findFirst().orElse(null);
    }

    private AssessmentStatus resolveAssessmentStatus(Assessment assessment) {
        if (assessment.getStatus() != null) {
            return assessment.getStatus();
        }
        return Boolean.TRUE.equals(assessment.getIsCompleted())
                ? AssessmentStatus.COMPLETED
                : AssessmentStatus.PENDING_REVIEW;
    }

    private void transitionTo(Assessment assessment, AssessmentStatus status) {
        assessment.setStatus(status);
        assessment.setIsCompleted(status == AssessmentStatus.COMPLETED);
    }

    private void requirePendingReview(Assessment assessment) {
        AssessmentStatus status = resolveAssessmentStatus(assessment);
        if (status != AssessmentStatus.PENDING_REVIEW) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only assessments pending review can be evaluated. Current status: " + status + "."
            );
        }
    }
}
