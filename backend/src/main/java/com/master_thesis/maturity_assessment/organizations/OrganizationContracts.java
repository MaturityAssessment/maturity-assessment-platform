package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import jakarta.validation.constraints.*;
import java.time.Instant;

public final class OrganizationContracts {
    private OrganizationContracts() {}
    public record Summary(Long id, String name) {
        public static Summary of(Organization o) { return new Summary(o.getId(), o.getName()); }
    }
    public record DirectoryEntry(Long id, String name, boolean closed) {
        public static DirectoryEntry of(Organization o) { return new DirectoryEntry(o.getId(), o.getName(), o.isClosed()); }
    }
    public record Account(Summary organization, OrganizationAccess access, boolean administrator, String informativeRole) {}
    public record Member(Long id, String name, String email, UserApprovalStatus platformApproval,
                         OrganizationAccess access, boolean administrator, String informativeRole, java.util.UUID importBatchId, boolean administratorRequested) {
        public static Member of(User u) {
            return new Member(u.getId(), u.getName(), u.getEmail(), u.getApprovalStatus(),
                u.getOrganizationAccess(), u.isOrganizationAdministrator(), u.getInformativeRole(), u.getMemberImportBatchId(), u.isImportAdministratorRequested());
        }
    }
    public record Details(@NotBlank @Size(max = 255) String name) {}
    public record Role(@NotNull @Size(max = 255) String informativeRole) {}
    public record MemberChange(OrganizationAccess access, Boolean administrator, @Size(max = 255) String informativeRole) {}
    public record Invite(@NotBlank @Email @Size(max = 255) String email) {}
    public record Invitation(Long id, Summary organization, String email, OrganizationInvitation.Status status,
                             Instant expiresAt, String registrationUrl) {
        @Override public String toString() { return "Invitation[id=" + id + ", status=" + status + ", expiresAt=" + expiresAt + "]"; }
    }
}
