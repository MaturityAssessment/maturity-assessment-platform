package com.master_thesis.maturity_assessment.campaigns.dto;

import com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile;
import java.time.Instant;

/** Participation context for one organization; no roster or other organizations' results. */
public record OrganizationCampaignResponse(
    Long id, Long assignmentId, String name, String description, String kind, String status,
    Long maturityModelId, String maturityModelName, Integer maturityModelVersion,
    String organizerName, String organizerOrganizationName, Instant createdAt, Instant endsAt,
    Instant finalizedAt, TargetProfile targetProfile, boolean included, String invitationStatus,
    int invitationRound, boolean retainedWork, boolean canDecide,
    Long assessmentId, String assessmentStatus, boolean canOpenAssessment, boolean canEditAssessment,
    Instant reportPublishedAt, Long answeredQuestionCount, Integer totalQuestionCount
) {}
