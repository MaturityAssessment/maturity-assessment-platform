package com.master_thesis.maturity_assessment.campaigns.email;

import java.time.Instant;
import java.util.List;

public record CampaignInvitationsCreatedEvent(
        String campaignName,
        String maturityModelName,
        Integer maturityModelVersion,
        Instant endsAt,
        List<Invitation> invitations
) {

    public CampaignInvitationsCreatedEvent {
        invitations = List.copyOf(invitations);
    }

    public record Invitation(String email, Long campaignId, boolean pendingApproval, boolean awaitingCredentials, boolean registrationRequired, Long assignmentId, boolean organizationTarget, Long recipientUserId) {
        public Invitation(String email, Long campaignId, boolean pendingApproval, boolean awaitingCredentials, boolean registrationRequired, Long assignmentId, boolean organizationTarget) {
            this(email,campaignId,pendingApproval,awaitingCredentials,registrationRequired,assignmentId,organizationTarget,null);
        }
        public Invitation(String email, Long campaignId, boolean pendingApproval, boolean awaitingCredentials, boolean registrationRequired) {
            this(email, campaignId, pendingApproval, awaitingCredentials, registrationRequired, null, false);
        }
        public Invitation(String email, Long campaignId, boolean pendingApproval, boolean awaitingCredentials) {
            this(email, campaignId, pendingApproval, awaitingCredentials, false);
        }
    }
}
