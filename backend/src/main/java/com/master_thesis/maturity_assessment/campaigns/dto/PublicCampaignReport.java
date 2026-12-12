package com.master_thesis.maturity_assessment.campaigns.dto;

import java.time.Instant;
import java.util.List;

/** Explicit allowlist for publication. Never add participant identities or assessment IDs here. */
public record PublicCampaignReport(
    int schemaVersion, Long campaignId, String name, String description,
    String maturityModelName, Integer maturityModelVersion, Instant endsAt, Instant finalizedAt,
    Instant publishedAt, long requestedAssignmentCount, long completedAssessmentCount,
    long includedResultCount, long withheldResultCount, long unavailableResultCount, Double overallAverage,
    List<CampaignResultsResponse.MaturityLevelResult> maturityLevels,
    List<CampaignResultsResponse.DimensionResult> dimensions
) {}
