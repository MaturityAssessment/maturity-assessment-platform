package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.User;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Shared account and affiliation contract for assessment/campaign integrations. */
public final class OrganizationAuthorization {
    private OrganizationAuthorization() {}
    public static void requireDataAccess(User user) {
        if (user == null || !user.hasOrganizationDataAccess())
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Approved account and active organization access are required.");
    }
    public static boolean canReadOrganization(User reader, User owner) {
        return reader != null && reader.hasOrganizationDataAccess() && owner != null && owner.getOrganization() != null
            && owner.getOrganization().getId().equals(reader.getOrganization().getId());
    }
}
