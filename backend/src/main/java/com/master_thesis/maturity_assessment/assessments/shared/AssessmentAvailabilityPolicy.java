package com.master_thesis.maturity_assessment.assessments.shared;

import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** One content boundary, evaluated before respondent or reviewer authority.
 * Plan 05 extends campaign facts here when removal rounds/finalization/archive storage exists.
 */
@Component
public class AssessmentAvailabilityPolicy {
    public enum Availability {
        AVAILABLE, CAMPAIGN_REMOVED, CAMPAIGN_REACCEPTANCE_REQUIRED,
        CAMPAIGN_FINALIZED, LEGACY_ARCHIVE, ORGANIZATION_CLOSED
    }

    public Availability availability(Assessment assessment) {
        if (assessment.getAssessedOrganization() != null && assessment.getAssessedOrganization().isClosed())
            return Availability.ORGANIZATION_CLOSED;
        var participant = assessment.getCampaignParticipant();
        if (participant != null && (participant.getRevokedAt() != null
                || participant.getInvitationStatus() == CampaignInvitationStatus.REVOKED))
            return Availability.CAMPAIGN_REMOVED;
        if (assessment.getCampaign() != null && assessment.getCampaign().getMode() == com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.INDIVIDUAL)
            return Availability.LEGACY_ARCHIVE;
        return Availability.AVAILABLE;
    }

    public boolean contentAvailable(Assessment assessment) {
        var state = availability(assessment);
        return state != Availability.ORGANIZATION_CLOSED && state != Availability.CAMPAIGN_REMOVED
            && state != Availability.CAMPAIGN_REACCEPTANCE_REQUIRED;
    }

    public boolean writable(Assessment assessment) { return availability(assessment) == Availability.AVAILABLE; }
    public void requireWritable(Assessment assessment) {
        requireContent(assessment);
        if (!writable(assessment)) throw new CodedResponseStatusException(HttpStatus.CONFLICT,
            availability(assessment) == Availability.LEGACY_ARCHIVE ? "LEGACY_CAMPAIGN_READ_ONLY" : "CAMPAIGN_FINALIZED",
            "This assessment is read-only.");
    }

    public void requireContent(Assessment assessment) {
        if (!contentAvailable(assessment)) {
            boolean closed = availability(assessment) == Availability.ORGANIZATION_CLOSED;
            throw new CodedResponseStatusException(HttpStatus.FORBIDDEN,
                closed ? "ORGANIZATION_ACCESS_REQUIRED" : "CAMPAIGN_PARTICIPATION_INACTIVE",
                "Assessment content is unavailable.");
        }
    }
}
