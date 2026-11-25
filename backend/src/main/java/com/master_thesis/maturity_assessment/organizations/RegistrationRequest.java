package com.master_thesis.maturity_assessment.organizations;

import jakarta.validation.constraints.*;

public record RegistrationRequest(
    @NotBlank @Email @Size(max = 255) String email,
    @NotBlank @Size(min = 12, max = 72) String password,
    @NotBlank @Size(max = 255) String name,
    @Size(max = 255) String organizationName,
    @Positive Long organizationId,
    @Size(max = 128) String invitationToken,
    @Size(max = 255) String informativeRole) {
    @Override public String toString() {
        return "RegistrationRequest[organizationId=" + organizationId + ", credentials=<redacted>]";
    }
    public RegistrationRequest {
        email = email == null ? null : email.trim();
        name = name == null ? null : name.trim();
        organizationName = organizationName == null ? null : organizationName.trim();
        informativeRole = informativeRole == null ? null : informativeRole.trim();
    }
}
