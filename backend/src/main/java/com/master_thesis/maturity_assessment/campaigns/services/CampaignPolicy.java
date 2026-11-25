package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Deadline policy applies to operations on persisted lifecycle state, never reading. */
public final class CampaignPolicy {
    private CampaignPolicy() {}
    public static boolean expired(Campaign campaign) {
        return campaign != null && (campaign.getEndsAt() == null || !campaign.getEndsAt().isAfter(Instant.now()));
    }
    public static boolean editable(Assessment assessment) {
        return assessment.getStatus() == AssessmentStatus.CHANGES_REQUESTED
            || assessment.getStatus() == AssessmentStatus.DRAFT && !expired(assessment.getCampaign());
    }
    public static void requireStart(Campaign campaign) {
        if (expired(campaign)) throw new ResponseStatusException(HttpStatus.GONE, "This campaign has ended. Its creator must extend the deadline before new work can start.");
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
