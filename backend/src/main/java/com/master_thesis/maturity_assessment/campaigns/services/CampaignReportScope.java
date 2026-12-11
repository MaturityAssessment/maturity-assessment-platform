package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import java.util.*;

/** The one live reporting cohort. Closed organizations keep their inclusion. */
public final class CampaignReportScope {
    private CampaignReportScope() {}
    public static boolean included(CampaignParticipant p) { return p.isIncluded(); }
    public static boolean accepted(CampaignParticipant p) {
        return included(p) && p.getInvitationStatus() == CampaignInvitationStatus.ACCEPTED
            && Objects.equals(p.getAcceptedRound(), p.getInvitationRound());
    }
    public static List<Assessment> assessments(Collection<CampaignParticipant> targets) {
        return targets.stream().filter(CampaignReportScope::accepted).map(CampaignParticipant::getAssessment)
            .filter(Objects::nonNull).toList();
    }
}
