package com.master_thesis.maturity_assessment.organizations;

public record OrganizationInvitationMail(String email, String organizationName, String url) {
    @Override public String toString() { return "OrganizationInvitationMail[delivery=<redacted>]"; }
}
