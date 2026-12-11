package com.master_thesis.maturity_assessment.campaigns.dto;

import lombok.Data;

import java.time.Instant;

@Data
public class CampaignSummaryResponse {
    private Long id;
    private com.master_thesis.maturity_assessment.campaigns.models.CampaignKind kind;
    private long managementRevision;
    private Instant finalizedAt;
    private boolean frozenMetrics;

    private com.master_thesis.maturity_assessment.campaigns.models.CampaignMode mode;
    private String name;
    private Instant endsAt;
    private Long maturityModelId;
    private String maturityModelName;
    private Integer maturityModelVersion;
    private long participantCount;
    private long completedParticipantCount;
    private Instant createdAt;
    /** Requested assessments per stage: completed, review, returned, answering, waiting, closed. */
    private java.util.Map<String, Long> stageCounts;
}
