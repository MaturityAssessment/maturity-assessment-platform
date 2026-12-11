# Module collaboration implementation and release handoff

Prepared 11 December 2026 for plan 03. Source prerequisites are V68/V69, organization/grant access, canonical named creation and the single leased practice save engine. This handoff does not authorize or perform deployment or application-database migration. The coordinated release gates in [plan 07](../../../docs/plans/organization-platform-update/07-migration-and-release.md) remain open.

## Migration

V70 `module_collaboration` supplies the contributor/gap tables, original-event backfill, final existing-work mode initialization, collaboration revision fencing and lease closure. Run only after V68/V69 with old writers stopped. Preserve the existing shared-work provenance from V68: shared work with configured assignments stays strict; other work and V69's converted personal work stay open. Active runtime mode is never inferred from row counts.

Backfill uses answer/justification and evidence audit events, including `consumed_by_id` rows, preserving min/max original timestamps. Removed evidence uses its retained practice snapshot. Actor IDs have no live user FK. Names/organization labels come from reliable snapshots and immutable identity mapping, never current assignees or matching emails. Unmapped events or saved content lacking reliable events mark module history incomplete. Included contributor identities remain separate from current permissions.

Retain the preflight output, before/after content digests and projection/gap exports. Compare assessment IDs/status/ownership/model/version/dates/profiles/scores, answer/review/evidence/path rows and audit actors. Mode/revision and fenced session credentials are intentional differences. Example post-V70 review queries:

```sql
SELECT id,module_assignments_enabled,collaboration_revision FROM assessments ORDER BY id;
SELECT assessment_id,module_id,count(*),min(first_contributed_at),max(last_contributed_at)
FROM assessment_module_contributors GROUP BY 1,2 ORDER BY 1,2;
SELECT assessment_id,module_id FROM assessment_module_contribution_gaps ORDER BY 1,2;
SELECT count(*) FROM assessment_practice_sessions WHERE token IS NOT NULL;
```

The final query must be zero immediately after cutover and before reopening traffic. The primary key indexes contributor and gap reads by assessment/module. Do not clear gap markers merely because someone later contributes.

## Runtime and integration

The [API reference](../api/reference/shared-assessments.md) describes revision-checked mode and complete-set assignment writes. Transitions close leases, clear assignments and audit previous state atomically. Same-mode requests with current revision are no-ops; stale requests change nothing. Assignment selection locks all selected external organizations before the assessment, then refreshes users in ascending ID order. Membership/grant removal cannot turn a stale selection into authority.

`AssessmentAccess.canEditModule` and `SharedAssessmentService.editablePractice` enforce current respondent access, mode, lifecycle, model visibility and prerequisites for acquisition, heartbeat and practice saves/corrections. Submission remains independent host-admin authority. Existing direct evidence writers are retired with 410 by plan 02; evidence creation/change/deletion goes through the practice save and common audit/projection entry point. Evidence deletion also removes the row from a loaded aggregate to prevent cascade re-persistence.

`AssessmentAuditService` invokes `ModuleContributionService.project` before consolidation, within the successful content transaction. No-op snapshots, metadata, heartbeat and evaluator events do not project. Failed evidence validation rolls back answers, audit and projection together. `ModuleContributionService.read(assessmentId)` supplies indexed history; `count(assessmentId)` supplies distinct saved contributor IDs across modules for plan 05. That count is historical activity, not an active collaborator/access count.

Team uses contributions in both modes and filters by contributor, not assignments. Ordinary open-mode users have no assignment controls, badges or unassigned warnings. Host admins confirm mode changes and save each module's people. Stale dialogs retain selections and require review; lease loss retains unsaved practice input until renewed authorization and acquisition. Existing organization cards use saved contributors in open mode. English/Portuguese help, activity labels and assistant context describe explicit mode correctly.

## Next plans

- **04:** Delete active assignment/session references using the existing lock order; leave contributor/gap rows and actor snapshot IDs intact. Contributor tables deliberately have no users FK. Live display names use the account while present; after deletion the latest reliable contribution/backfill label remains. Refresh projection display snapshots from the current account before deletion if the deletion design requires its latest profile label. Never rebind historical IDs to a replacement account sharing an email.
- **05:** Consume `ModuleContributionService.count` for saved contributors; keep current-access counts distinct. Add campaign removal/finalization/archive facts to the common availability policy. Archive before converting campaign engine flags. Do not reconstruct authority from contribution rows or historical assignments.
- **07:** Integrate V70 into the coordinated ledger, perform actual-data preflight, paired DB/file backup and restore, full preservation comparisons and rollout smoke journeys. No automatic cleanup or application migration occurred here.

## Verification

See [plan 03's recorded checks](../../../docs/plans/organization-platform-update/03-module-collaboration.md#verified-implementation-and-handoff--11-december-2026) for exact executed commands, outcomes, skips and remaining release work. Disposable migration fixtures exercise representative populated V67 → V68 → V69 → V70 and the supported empty expansion; they do not replay the destructive historical V43 migration or establish a full historical empty-database baseline.
