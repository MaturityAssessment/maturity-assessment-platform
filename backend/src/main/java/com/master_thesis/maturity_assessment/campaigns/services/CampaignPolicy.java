package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Deadline policy applies to operations on persisted lifecycle state, never reading. */
public final class CampaignPolicy {
    private CampaignPolicy() {}
    public static void requireCurator(com.master_thesis.maturity_assessment.auth.models.User actor) {
        com.master_thesis.maturity_assessment.organizations.OrganizationAuthorization.requireDataAccess(actor);
        if (!com.master_thesis.maturity_assessment.auth.utils.RoleUtils.hasRequiredRole(actor.getRole(),
                com.master_thesis.maturity_assessment.auth.models.UserRole.CURATOR))
            throw new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(HttpStatus.FORBIDDEN,
                "INSUFFICIENT_PERMISSIONS", "Campaign management requires a curator.");
    }
    public static boolean expired(Campaign campaign) {
        return campaign != null && (campaign.getEndsAt() == null || !campaign.getEndsAt().isAfter(Instant.now()));
    }
    public static void requireMutable(Campaign campaign) {
        if (campaign.getKind() == com.master_thesis.maturity_assessment.campaigns.models.CampaignKind.LEGACY_ARCHIVE
                || campaign.getMode() == com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.INDIVIDUAL)
            throw new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(HttpStatus.CONFLICT, "LEGACY_CAMPAIGN_READ_ONLY", "This campaign is an archive.");
        if (campaign.getFinalizedAt() != null)
            throw new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(HttpStatus.CONFLICT, "CAMPAIGN_FINALIZED", "This campaign is finalized.");
    }
    public static boolean editable(Assessment assessment) {
        if (assessment.getCampaign() != null && (assessment.getCampaign().getFinalizedAt() != null
                || assessment.getCampaign().getKind() == com.master_thesis.maturity_assessment.campaigns.models.CampaignKind.LEGACY_ARCHIVE)) return false;
        return assessment.getStatus() == AssessmentStatus.CHANGES_REQUESTED
            || assessment.getStatus() == AssessmentStatus.DRAFT && !expired(assessment.getCampaign());
    }
    public static void requireStart(Campaign campaign) {
        requireMutable(campaign);
        if (expired(campaign)) throw new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(HttpStatus.GONE, "CAMPAIGN_ENDED", "This campaign has ended. Its creator must extend the deadline before new work can start.");
    }
    public static void requireEditable(Assessment assessment) {
        if (!editable(assessment)) throw new ResponseStatusException(HttpStatus.CONFLICT,
            assessment.getStatus() == AssessmentStatus.DRAFT ? "The campaign deadline has passed. This draft is read-only until its creator extends the deadline."
                : "This assessment is submitted. Unsaved work was not included; editing is closed.");
    }
    public static Instant leaseExpiry(Assessment assessment, long seconds) {
        Instant expiry = Instant.now().plusSeconds(seconds);
        if (assessment.getStatus() == AssessmentStatus.DRAFT && assessment.getCampaign() != null
                && assessment.getCampaign().getEndsAt().isBefore(expiry)) return assessment.getCampaign().getEndsAt();
        return expiry;
    }
}
