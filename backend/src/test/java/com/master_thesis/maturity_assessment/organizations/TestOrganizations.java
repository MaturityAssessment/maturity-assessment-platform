package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.User;
import java.util.UUID;

/** Persistent affiliation for existing assessment/security regression fixtures. */
public final class TestOrganizations {
    private TestOrganizations() {}
    public static User member(User user, OrganizationRepository organizations) {
        if (user.getOrganization() == null) {
            Organization organization = new Organization(); organization.setName("Fixture " + UUID.randomUUID());
            user.setOrganization(organizations.saveAndFlush(organization));
            user.setOrganizationAccess(OrganizationAccess.ACTIVE);
        }
        return user;
    }
}
