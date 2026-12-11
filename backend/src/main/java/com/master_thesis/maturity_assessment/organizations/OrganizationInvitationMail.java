package com.master_thesis.maturity_assessment.organizations;

public record OrganizationInvitationMail(String email, String organizationName, String url, Long invitationId, Long recipientUserId) {
    @Override public String toString() { return "OrganizationInvitationMail[delivery=<redacted>]"; }
}
