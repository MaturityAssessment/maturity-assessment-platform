package com.master_thesis.maturity_assessment.auth.deletion;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;

public final class AccountDeletionContracts {
    private AccountDeletionContracts() {}
    public record Account(long userId, String name, String email, String approval) {}
    public record Organization(long id, String name) {}
    public record Retained(long assessments, long evidence, long campaignResults) {}
    public record Campaign(long campaignId, String name, long currentManagerId) {}
    public record Blocker(String code, String messageKey) {}
    public record Preview(UUID previewId, Instant expiresAt, String impactDigest, Account target,
        boolean closesOrganization, Organization organization, List<Account> accountsToDelete, Retained retained,
        List<Campaign> campaignsRequiringReplacement, List<Blocker> blockers) {}
    public record Replacement(@NotNull @Positive Long campaignId, @NotNull @Positive Long managerUserId) {}
    public record Delete(@NotNull UUID previewId, @NotBlank @Pattern(regexp="[a-f0-9]{64}") String impactDigest,
        boolean confirmOrganizationClosure, @NotNull @Size(max=10000) List<@Valid Replacement> replacements, @NotNull UUID operationKey) {}
    public record Outcome(UUID operationId, int deletedAccountCount, boolean organizationClosed) {}
    public record Candidate(long userId, String name, String email, String organizationName) {}
}
