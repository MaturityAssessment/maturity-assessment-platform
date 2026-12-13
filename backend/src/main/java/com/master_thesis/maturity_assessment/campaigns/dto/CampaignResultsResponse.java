package com.master_thesis.maturity_assessment.campaigns.dto;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
public class CampaignResultsResponse {
    private Long campaignId;
    private boolean frozenMetrics;
    private long historicalContributorCount;

    private long requestedAssignmentCount;
    private long participatingOrganizationCount;
    private long invitedPeopleCount;
    private long activeCollaboratorCount;
    private long submittedAssessmentCount;
    private long returnedAssessmentCount;
    private long completedAssessmentCount;
    private long includedResultCount;
    private long withheldResultCount;
    private long unavailableResultCount;
    private double completionRate;
    private long participantCount;
    private long submittedParticipantCount;
    private long evaluatedParticipantCount;
    private Double overallAverage;
    private Double overallNormalizedScore;
    private Integer scoreScaleMaximum;
    private List<MaturityLevelResult> maturityLevels;
    private List<DimensionResult> dimensions;
    private List<ParticipantResult> participants;

    @Data
    public static class MaturityLevelResult {
        private String maturityLevel;
        private long participantCount;
        private double percentage;
    }

    @Data
    public static class DimensionResult {
        private String dimensionId;
        private String dimensionName;
        private Double averageScore;
        private long responseCount;
        private long withheldResultCount;
        private long unavailableResultCount;
        private Double minScore;
        private Double maxScore;
        /** Normalized 0..1 values, comparable with target profile minimums. */
        private Double averageNormalizedScore;
        private Double minNormalizedScore;
        private Double maxNormalizedScore;
        private Double targetNormalizedScore;
    }

    @Data
    public static class ParticipantDimensionScore {
        private String dimensionId;
        private Double score;
        private Double normalizedScore;
        /** MET, NOT_MET or NOT_EVALUATED; null when the profile sets no target for this dimension. */
        private String targetStatus;
    }

    @Data
    public static class ParticipantResult {
        private Long participantId;
        private Long organizationId;
        private String organizationName;
        private boolean organizationClosed;
        private String scoreState;
        private String email;
        private String displayName;
        private Long assessmentId;
        private Double overallScore;
        private String overallMaturityLevel;
        private LocalDateTime evaluatedAt;
        /** MET, NOT_MET or NOT_EVALUATED; null without a target profile. */
        private String targetStatus;
        private List<ParticipantDimensionScore> dimensions;
    }
}
