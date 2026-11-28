package com.master_thesis.maturity_assessment.campaigns.dto;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
public class CampaignResultsResponse {
    private Long campaignId;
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
    }

    @Data
    public static class ParticipantResult {
        private Long participantId;
        private Long organizationId;
        private String organizationName;
        private String scoreState;
        private String email;
        private String displayName;
        private Long assessmentId;
        private Double overallScore;
        private String overallMaturityLevel;
        private LocalDateTime evaluatedAt;
    }
}
