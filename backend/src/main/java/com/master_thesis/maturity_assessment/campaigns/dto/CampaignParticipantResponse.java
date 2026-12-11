package com.master_thesis.maturity_assessment.campaigns.dto;

import lombok.Data;

import java.time.Instant;

@Data
public class CampaignParticipantResponse {
    private Long id;
    private boolean included;
    private int invitationRound;
    private Integer acceptedRound;
    private boolean retainedWork;
    private boolean organizationClosed;
    private boolean historicalTargetUnresolved;
    private Instant removedAt;
    private Instant cleanedAt;

    private Long campaignId;
    private String campaignName;
    private com.master_thesis.maturity_assessment.campaigns.models.CampaignMode mode;
    private Instant endsAt;
    private Long organizationId;
    private String organizationName;
    private String invitationStatus;
    private Instant resolvedAt;
    private String email;
    private String displayName;
    private boolean recipientRejected;
    private boolean completed;
    private Long assessmentId;
    private String assessmentStatus;
    private Instant revokedAt;
    private Instant createdAt;
    /** Creator progress view only; answers themselves are never included. */
    private Long answeredQuestionCount;
    private Integer totalQuestionCount;
    private Instant submittedAt;
    private Instant lastActivityAt;
}
