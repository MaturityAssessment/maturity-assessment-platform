package com.master_thesis.maturity_assessment.organizations;

import java.util.Set;
import java.util.UUID;

/** Plan 06 implements this hook to cancel pending batches/provisioning/delivery.
 * Runs in the deletion transaction under the exclusive identity barrier, before accounts disappear.
 * Implementations must only mutate database state; no mail, files or network calls.
 */
public interface OrganizationClosureParticipant {
    void deleteAccounts(Set<Long> deletedAccountIds, UUID operationId);
    void closeOrganization(long organizationId, Set<Long> deletedAccountIds, UUID operationId);
}
