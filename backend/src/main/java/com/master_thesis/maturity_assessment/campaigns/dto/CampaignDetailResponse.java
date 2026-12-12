package com.master_thesis.maturity_assessment.campaigns.dto;

import lombok.Data;

import java.time.Instant;
import java.util.List;

@Data
public class CampaignDetailResponse {
    private Long id;
    private com.master_thesis.maturity_assessment.campaigns.models.CampaignKind kind;
    private long managementRevision;
    private Instant finalizedAt;
    private boolean frozenMetrics;

    private com.master_thesis.maturity_assessment.campaigns.models.CampaignMode mode;
    private String name;
    private String description;
    private Instant endsAt;
    private Long maturityModelId;
    private String maturityModelName;
    private Integer maturityModelVersion;
    private Instant createdAt;
    private Instant updatedAt;
    private List<CampaignParticipantResponse> participants;
    private com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile targetProfile;
    private long profileRevision;
    private boolean profileLocked;

}
