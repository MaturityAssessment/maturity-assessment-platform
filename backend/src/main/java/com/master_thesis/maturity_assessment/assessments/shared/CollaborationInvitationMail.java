package com.master_thesis.maturity_assessment.assessments.shared;
public record CollaborationInvitationMail(String email, String assessmentName, String invitingOrganizationName, String url, Long invitationId, Long recipientUserId) {
    @Override public String toString() { return "CollaborationInvitationMail[delivery=<redacted>]"; }
}
