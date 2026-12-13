package com.master_thesis.maturity_assessment.assessments.dto;

import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Data
public class AssessmentResponse {
    private com.master_thesis.maturity_assessment.assessments.models.ScoringCalculationIdentity scoringCalculationIdentity;
    private Double overallNormalizedScore;
    private Integer overallMaturityLevelNumber;
    private com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile targetProfile;
    private boolean moduleAssignmentsEnabled;
    private long collaborationRevision;
    private com.master_thesis.maturity_assessment.assessments.shared.AssessmentAvailabilityPolicy.Availability availability;
    private Creator creator;
    public record Creator(Long userId, String name, boolean accountDeleted) {}
    private boolean shared;
    private Long assessedOrganizationId;
    private String assessedOrganizationName;
    private String name;
    private String context;
    private long metadataRevision;
    private com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Permissions permissions;
    private Double includedCount;
    private Double coverage;
    private String scoreState;
    private List<com.master_thesis.maturity_assessment.assessments.models.AssessmentElementResult> elementResults;
    private Long id;
    private com.master_thesis.maturity_assessment.assessments.models.AssessmentProfiling profiling;
    private com.master_thesis.maturity_assessment.assessments.models.TargetProfileComparison targetProfileComparison;
    private Double overallAverage;
    private Double overallPercentageScore;
    private String overallMaturityLevel;
    private Boolean isCompleted;
    private String status; // New field
    private Long maturityModelId;
    private java.time.LocalDate referenceDate;
    private boolean referenceDateInferred;
    private EvidenceFreshnessSummary historicalEvidenceValidity;
    private EvidenceFreshnessSummary currentEvidenceFreshness;
    /** Version of the maturity model used for this assessment. */
    private Integer maturityModelVersion;
    /** Domain name of the maturity model used for this assessment (batch-populated on list/detail). */
    private String domainName;
    private String evaluatorInsight;
    private Map<String, QuestionEvaluationResponse> questionEvaluations;
    /** Latest saved respondent edit per question ID, including cleared answers. */
    private Map<Long, QuestionLastEditor> questionLastEditors;
    private List<EvidenceDTO> evidence;
    private List<DimensionResultResponse> dimensionResults;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String userEmail; // User email (populated when fetching all assessments)
    private Long userId; // User ID (populated when fetching all assessments)
    private Long campaignId;
    private java.time.Instant campaignEndsAt;
    private String campaignName;
    private Long campaignParticipantId;
}
