# Organization campaigns operations handoff

Implementation: plan 05, 11 December 2026. **No application database migration or deployment was performed.** V72 is the E2/campaign C1 portion after V68–V71. Plan 06 and coordinated release gates remain separate.

## Prerequisites and upgrade

Plans 01–04 provide organization ownership/access, canonical named creation and practice saves, explicit collaboration modes/contribution projection, and reviewed deletion with manager revisions. V72 reuses V71's `management_revision` and `CampaignManagerTransfer`; it does not duplicate original creator attribution or manager journals. A prerequisite controller unit test still used the removed assessment-repository constructor argument and was corrected.

V72 `organization_campaign_lifecycle` adds kind/finalizer/frozen summary, participation inclusion/rounds/history, actor-bound review operations and durable file work. It snapshots legacy organization attribution and results **before** converting campaign assessment engine flags. It replaces V64 validation/configuration functions, fences old leases and removes obsolete acceptor uniqueness. Archive source email/user provenance stays private; unknown emails never resolve against later registrations. V72 does not merge entries, rewrite lifecycle/scores or delete accounts/content.

The version-one snapshot contains administrative detail/summary/results, source IDs, normalized dimension/profile comparisons and contributor metrics. It contains no answers, file payloads or personal invitation emails. Finalization additionally records reviewed roster/dispositions and finalizer identity. Finished review/history records cannot be rewritten. Manager succession may change the live manager/revision while preserving frozen results and original creator attribution.

## Locks and availability

The existing identity barrier precedes sorted organization locks. Campaign mutations take exclusive campaign/assignment/assessment locks before refreshing actor authority. Respondent/reviewer writes hold shared campaign/assignment locks before their exclusive assessment lock and refresh participation facts after waiting. This makes removal/finalization serialize with save/evaluation. Deadline lease cleanup follows the same order. No mail or physical file deletion runs inside these transactions.

Availability precedence remains organization closure, campaign removal, reacceptance required, archive, finalization, available. Pending reacceptance retains the assessment but grants no content access through any alternate authority. Campaign profile updates skip excluded/reacceptance-pending retained drafts so restoration preserves their original profile. Closure never changes included reporting scope. Ordinary account registration/email updates/deletion no longer claim or rewrite unbound archived campaign invitations. Delivery requires a current included pending organization target in a live campaign.

## Reviewed operations and recovery

Finalization and cleanup reviews expire after ten minutes and bind current revision, source/result digests, candidates, blockers and actor. UUID operation-key replay is scoped to the current manager, campaign/action and exact typed request. Stale reviews must be replaced, not forced. Finalization freezes content and reports without rewriting lifecycle; incomplete dispositions fabricate no scores.

Cleanup is an explicit later operation on excluded assessments. Unresolved evaluations/corrections, shared file paths and unknown assessment/evidence foreign references block candidates. Known safe dependencies are removed transactionally, preserving assignment/history tombstones and frozen summary. Physical deletion uses `campaign_file_cleanup` only after committed database work. The worker rechecks evidence references and refuses absolute/traversal/outside-storage paths. Missing files are idempotent successes. `FAILED` rows retry each cycle; `BLOCKED` rows stay retained for operator review. Do not remove blockers or mark work successful merely to empty the queue.

Settings: `app.campaigns.file-cleanup-ms` (default 60000) and `app.campaigns.deadline-cleanup-ms` (default 30000); existing evidence storage directory applies. Stop both workers during coordinated cutover/paired database-file restore. Physical deletion is irreversible after the explicit cleanup operation; use paired backups and durable operation journals for recovery. No migration or deadline job performs excluded-data cleanup.

## Rehearsal and remaining release work

The isolated server was stopped after verification. Disposable PostgreSQL 18 was initialized under `/tmp/organization-campaigns-pg`, listening only on localhost port 55477, with separate `campaigns_migration` and `campaigns_integration` databases. Rehearsals use rollback-isolated representative V67 → V68 → V69 → V70 → V71 → V72 fixtures and Hibernate-created integration schemas. They do not prove the full historical empty-database Flyway path (V43's reset must not be replayed), production content/file inventory, paired backup restoration or maintenance-window rollout.

See the [verified plan record](../../../docs/plans/organization-platform-update/05-organization-campaigns.md#verified-implementation-and-handoff--11-december-2026) for actual checks and skips. Plan 06 must share identity/closure contracts when staging/provisioning batches. Plan 07 must include V72, exported archive mappings (`campaign_participants.historical_*` and frozen summary roster/source IDs), file-work state and new worker shutdown in its preflight/recovery evidence. Keep REL-01–08 unchecked until their integrated release evidence exists.
