# Account deletion and closure implementation handoff

Prepared 11 December 2026 for plan 04. Prerequisites verified in source: V68 attribution/closure foundation, V69 canonical ownership/workflow and V70 contribution history. Plan 05's small manager-transfer dependency is supplied early as `CampaignManagerTransfer`; complete campaign archival/finalization and import features remain their respective plans. No deployment or application-database migration is part of this implementation.

## Migration and retained data

**V71__reviewed_account_deletion.sql** follows V70. It adds campaign management revisions and roster-change fencing, deletion preview/operation/target history, manager-change audit snapshots, and a narrow replacement for V66's rejected-account trigger. It performs no account or evidence cleanup and does not replay historical migrations.

`account_deletion_operations` binds the actor snapshot, target, organization, immutable reviewed impact/digest and expiry. `account_deletion_targets` stores the complete reviewed set without live-user FKs. Transitions are `PREVIEW` → `EXECUTING` → `COMPLETED`; committed history cannot be changed/deleted. The actor/operation key is unique. The rejected-account trigger requires the executing operation, exact target ID, transaction-local marker and matching PostgreSQL transaction ID. An absent, preview-only, completed, wrong-transaction or unrelated marker cannot release a rejected identity. Ordinary rejected email/decision edits remain prohibited.

Campaign `management_revision` advances for settings/manager and participant changes. `created_by_user_id` is the current manager; immutable `original_creator_*` fields remain historical attribution. `campaign_manager_changes` records old/new manager IDs/names and acting platform administrator under the deletion operation. There is no mode, deadline or lifecycle filter in manager succession. Plan 05 must preserve this adapter/revision when adding finalized/archive facts.

The service acquires the exclusive transaction-scoped identity barrier, then sorted organizations, campaigns, participants, assessments, current users and practice sessions. A consistent journal lock is acquired inside that barrier before consuming/replaying a preview. Authority, complete membership/admin set, campaign revisions, counts and saved revisions are rechecked. Managers transfer before user deletion. Leases close with editor/token/expiry cleared together and incremented revision; assignments and refresh tokens are removed. A stale principal cannot merge a deleted user. Model-author creation/versioning reloads current identity; model mutations participate in the shared barrier.

Keep evidence files and their paths. Snapshot IDs/names, contributor rows, lifecycle, answers, scores, reviews, profiles and audit attribution remain. Campaign acceptors use V68's `SET NULL` FK only after deletion, preserving historical binding checks. Accepted campaign inclusion is unchanged; accepted organization grants keep historical acceptors unless the organization/host closes. Pending identity-bound/unbound email invitations and personal grants are closed/revoked. After-commit invitation workers recheck the exact invitation and original recipient ID, preventing queued messages from following an email to a new account.

## Import cancellation contract for plan 06

Implement `OrganizationClosureParticipant` as a Spring bean. Both callbacks execute in the account-deletion transaction under the exclusive identity barrier:

- `deleteAccounts(deletedAccountIds, operationId)` runs for every deletion. Cancel/suppress queued account credential deliveries and pending provisioning references to these exact account IDs.
- `closeOrganization(organizationId, deletedAccountIds, operationId)` additionally runs for closure. Cancel pending submissions/provisioning/delivery for the closed organization, including rows for not-yet-created accounts.

Callbacks must mutate database state only, with no network/file/email side effects. An exception rolls back the entire deletion, including manager changes. Plan 06's approval/provisioning must acquire the same exclusive barrier and recheck `closed_at`; delivery must bind exact account/batch identity and check cancellation after commit. No import tables/workers exist at this implementation boundary. Hook rollback/participation is tested now; actual import approval/delivery races must be added by 06 against its real storage.

## Preflight and coordinated release

Use the read-only [platform preflight](organization-platform-update-preflight.sql) and [plan 07](../../../docs/plans/organization-platform-update/07-migration-and-release.md). Verify V68–V70 snapshots, all user FK delete actions, required session constraints and current management eligibility. Preserve before/after assessment/evidence/result/audit identity and content inventories. Record V71 in Flyway only through the coordinated release, with old writers stopped and paired database/file backups restored on a disposable target first.

Review pending deletion previews and operation outcomes privately; they contain reviewed emails. Do not copy credential/token material into operation records or reports. Example read-only checks after V71:

```sql
SELECT id,management_revision,created_by_user_id,original_creator_user_id_snapshot FROM campaigns ORDER BY id;
SELECT status,count(*) FROM account_deletion_operations GROUP BY status;
SELECT id,closed_at,closure_operation_id FROM organizations WHERE closed_at IS NOT NULL;
SELECT count(*) FROM assessment_practice_sessions WHERE editor_id IS NULL AND (token IS NOT NULL OR expires_at IS NOT NULL);
SELECT count(*) FROM account_deletion_targets t JOIN account_deletion_operations op ON op.id=t.operation_id
JOIN users u ON u.id=t.user_id_snapshot WHERE op.status='COMPLETED';
```

The final two counts must be zero. Do not run example destructive operations against application users to validate deployment. Retry a rolled-back deadlock through the original idempotent service request; do not manually advance operation status or set a deletion marker.

The isolated disposable PostgreSQL server was stopped after verification. See [plan 04's verification record](../../../docs/plans/organization-platform-update/04-account-deletion-and-organization-closure.md) for executed checks/skips. Supported empty expansion and representative populated V67 → V68 → V69 → V70 → V71 are disposable fixtures; they do not establish the full historical empty-database Flyway path or complete the release backup/restore gates.
