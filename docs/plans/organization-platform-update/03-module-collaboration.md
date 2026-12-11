# Optional module assignments and contribution history

Status: implemented and verified in source on 11 December 2026 after [01](01-data-ownership-and-access.md), integrated with [02](02-assessment-workflow.md). Application-database migration and deployment remain separate pending release steps. Covers roadmap P3. Shared permissions, revisions and locks are defined in [00](00-shared-contracts.md).

## Result and invariants

Assignments are off by default. Every active authorized collaborator can edit all visible/unlocked modules through the practice lease workflow. Host admins can enable strict assignments; every activation starts empty and immediately ends previous editing eligibility until explicit assignees are saved. Unassigned modules then deny editing to everyone, including admins. Disabling restores eligible open editing and does not restore old assignment sets on a later activation.

Team shows historical saved contributions in both modes. A contribution does not grant current access. An assignment does not prove that someone worked in a module.

## State and API contract

Add `moduleAssignmentsEnabled` and `collaborationRevision` to assessment/collaboration DTOs. Extend collaboration state with `contributors` grouped by module; keep active practice occupancy and manager-only eligiblePeople/invitations.

```ts
type ModuleContributor = {
  userId: number; // Historical identity; need not have a live account.
  name: string;
  organizationName: string;
  accountDeleted: boolean;
  firstContributedAt: string;
  lastContributedAt: string;
};
type ModuleContributions = {
  moduleId: number;
  people: ModuleContributor[];
  historicalAttributionIncomplete: boolean;
};
```

Do not expose contributor email merely because an ordinary reader can see the Team table. Eligible-member emails stay manager-only. A user rename updates live displays without rewriting prior audit events; retained projection snapshots supply the last reliable historical label after deletion.

| Mutation | Proposed contract |
| --- | --- |
| `PUT /api/v1/assessments/{id}/module-assignment-mode` | `{enabled, revision}` → canonical assessment + refreshed collaboration state |
| Existing `PUT /{id}/modules/{moduleId}/assignees` | Add `{userIds, revision}`; complete set for that module; enabled mode required |
| Existing `GET /{id}/collaboration` | Return mode/revision/contributors plus existing occupancy; do not infer mode from empty assignment arrays |

Only host admins in editable assessment lifecycle may change mode or assignments. Use `409 COLLABORATION_STALE` for stale revisions and `409 MODULE_ASSIGNMENTS_DISABLED` if assigning while off. Reject hidden/out-of-model modules and users without current assessment reading access or approved active accounts. Several assignees per module remain supported.

## Mode transitions

| Current → requested | Atomic behavior |
| --- | --- |
| Off → on | Close all respondent leases, clear active assignment rows, set enabled, increment revision, append mode-change audit. No assignees are implicit. |
| On → off | Close respondent leases, clear active assignments after recording the transition, set disabled, increment revision. Old assignments remain auditable rather than dormant authority. |
| Same mode → same mode | No change; do not clear a current enabled assignment set on a harmless repeated desired-state request. Enforce revision/operation replay semantics. |
| Enabled assignee set changes | Update only that module; close sessions whose editor loses eligibility; increment revision; record previous/next IDs. |

Lease acquisition, renewal and save call the same `canEditModule` policy. A mode change fences old tokens; turning off and back on does not revive them. Submission remains host-admin authority and is validated by saved content, not whether the admin has a module assignment.

## Contribution persistence

Create `assessment_module_contributors` with primary key `(assessment_id, module_id, actor_user_id_snapshot)`, first/last contribution timestamps, actor name/organization snapshots and source (`LIVE` or `AUDIT_BACKFILL`). Assessment/module references remain stable; actor snapshot is not a user FK. Add an assessment/module lookup index and preserve rows on account deletion.

Project only committed respondent changes to answers, justifications, or evidence. No-op snapshots, viewing, acquiring/renewing a lease, metadata edits, and evaluator-only changes do not count. Removing a saved answer/evidence is also saved work and retains the contributor. Evidence's owning practice determines its module; enforce existing practice/question boundaries before updating the projection.

Update the projection in the same transaction as the successful save/evidence mutation. Upsert min/max timestamps; do not maintain a change counter whose meaning depends on audit consolidation. Replay of a saved revision must not create new activity. Session renewal is not contribution activity.

Backfill from reliable answer/evidence audit events and their module mapping. Preserve original event timestamps and actor snapshots; never attribute work by current assignee or matching email. Records without reliable historical attribution set the module's incomplete-attribution marker without inventing a contributor. Check consumed/consolidated audit records so the backfill includes the historical interval once rather than dropping it.

## Ordered work packages

- [x] **MOD-01 Mode storage/contracts.** Add fields/revision, migration initialization, DTO fixtures and common frontend eligibility helper. Existing shared work with explicit assignments migrates enabled; other work migrates open. Active runtime writes after cutover never infer mode from rows.
- [x] **MOD-02 Server mode/assignment services.** Implement transitions, host authority, revision conflicts, audit and session fencing under 00's lock protocol.
- [x] **MOD-03 Write-path enforcement.** Replace unconditional assignment checks in `SharedAssessmentService.editablePractice`, lease handling, evidence mutations and correction saves. Integrate canonical capabilities with 01/02.
- [x] **MOD-04 Contributor projection.** Add transactionally maintained projection, indexed reader and backfill fixture. Ensure standalone evidence actions and practice saves share the same projection entry point.
- [x] **MOD-05 Team UI.** Implement default contribution table, manager enable/disable confirmation, strict assignment controls and contributor history. Use contributor filters rather than assignee filters in default mode.
- [x] **MOD-06 Workspace integration.** Update module navigation, “your modules,” next-practice, read-only states, top bars, help/tours, assistant context and current-editor labels. Hide assignment concepts when off.
- [x] **MOD-07 Regression/concurrency proof.** Run/save actual results for the scenarios below; hand schema/backfill to 07 and the contributor-count reader to 05.

Existing sources: [SharedAssessmentService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentService.java), [SharedContracts](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/SharedContracts.java), [AssessmentAuditService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentAuditService.java), [AssessmentTeamTab](../../../frontend/src/app/assessment/AssessmentTeamTab.tsx), [assessmentTeam](../../../frontend/src/app/assessment/assessmentTeam.ts), [useSharedAssessment](../../../frontend/src/app/assessment/useSharedAssessment.ts), `assessmentWorkspace.ts` and `AssessmentFlow.tsx`.

MOD-04 can be developed independently of the mode service after its event contract is fixed. Team layout can use fixtures. MOD-06 integrates after 02's single-engine workspace change.

## Page and design specification

Default Team layout:

```text
Team                                  [Invite people] [Enable assignments]
Module              Progress     Worked on this module       Editing now
Delivery            4/8          Ana, Rui                    Ana
Governance          0/6          No contributions yet         —
```

The two actions are host-admin controls and follow lifecycle restrictions. Default readers see contributors/progress/occupancy only. A module with saved work but incomplete historical attribution gets a plain explanation rather than an invented author.

Enable confirmation explains that editing pauses until people are assigned. After enabling, show a prominent empty-assignment setup state, all modules, eligible people selection, and per-module Save. Distinguish “Assigned people” from “Contributors.” Members see their eligible modules and a clear read-only reason elsewhere. Disable confirmation explains the return to all authorized collaborators.

On stale mode/assignment saves, preserve the draft selection locally, refresh current state, and require review before retrying. On lost editing eligibility, retain unsaved local input, show that it was not saved, and allow recovery only after new authorization/lease. Do not expose internal revision/token wording in product copy.

Provide a narrow-screen card/list alternative, keyboard-operable member selection, focus return after dialogs, and English/Portuguese variants. Update existing Team/workspace unit tests, tours and any stories describing mandatory assignments.

## Verification and completion

Extend `SharedAssessmentIntegrationTest`, audit/evidence workflow tests, `assessmentTeam.test.mts`, `assessmentWorkspace.test.mts`, `sharedAssessmentWorkflow.test.mts`, navigation/overview/tour tests and browser workspace coverage.

Required races: save versus activation; heartbeat versus reassignment/revocation; disabling/re-enabling while an old save is retried; access removed between member selection and saving assignments. Verify no partial content/projection write on validation failure.

Verify open editing with zero assignments, newly accepted external collaborators, newly approved members, strict zero-assignee denial, admin editing rules, prerequisites in both modes, former/deleted contributors, no-op/evaluator/heartbeat exclusion, evidence deletion attribution, incomplete backfill, and submission without an admin assignment.

Complete when all write paths enforce explicit mode, the default UI contains no assignment cues for ordinary users, historical Team data survives deletion, and current eligibility cannot be reconstructed from past assignments or contribution rows.


## Verified implementation and handoff — 11 December 2026

Prerequisites verified: no applicable repository `AGENTS.md`; clean starting worktree; implemented 01/02 storage/access/creation contracts; one exact-ID practice save engine and common frontend `canEditModule`; Flyway head V69 before allocation. No agreed product rule changed. **V70 `module_collaboration`** is registered in 07; historical migrations were not edited.

### Completed packages

- **MOD-01–03:** Explicit mode/revision in canonical and collaboration DTOs; revision-checked complete-set assignment writes; host-admin/lifecycle checks; stale/disabled coded errors; audited previous/next mode and assignments. Activation/deactivation closes leases and clears assignments. Same-state requests preserve assignments, while stale requests change nothing. Grant decisions/revocations advance collaboration revision. Selected external organizations precede assessment locks, then refreshed users in ascending ID order. Acquisition, heartbeat, practice/evidence/correction saves share explicit mode, read-access, visibility, lifecycle and prerequisite enforcement. Submission does not require the administrator's assignment.
- **MOD-04:** Indexed `assessment_module_contributors` and `assessment_module_contribution_gaps`; actual respondent content diffs project inside the content/audit transaction before consolidation. V70 includes original and consumed events, deleted-evidence practice snapshots, reliable actor IDs/labels and original first/last times. Missing history produces a gap, never an inferred person. No-op snapshots, viewing, heartbeats, metadata, evaluator events and rejected saves do not add activity. Retired standalone evidence writers remain 410 under 02; all active evidence writes use the common practice boundary. Evidence deletion now also updates the loaded aggregate, preventing cascade re-persistence. Contributor/gap history has no live actor FK and survives deletion.
- **MOD-05–06:** Team defaults to responsive module progress/contributor/editor rows in both modes, with contributor filters, deleted-account labels and incomplete-history explanations. Host admins confirm mode changes and save each module's people. Strict activation starts empty; current assignees are separate from contributors. Stale dialogs keep draft selections and require review. Existing lease recovery retains unsaved input until fresh authorization/acquisition. Navigation/next practice use canonical eligibility; ordinary open-mode viewers see no assignment controls, warnings or “your modules” cues. Organization/Home summaries, read-only notices, English/Portuguese help/activity and assistant context distinguish saved work from current assignments.
- **MOD-07:** PostgreSQL HTTP/service/concurrency and SQL migration checks plus frontend unit/browser/build checks below. [API reference](../../../backend/docs/api/reference/shared-assessments.md), `DATABASE_SCHEMA.md`, `CORE_FEATURES.md`, common preflight, migration ledger and [operations handoff](../../../backend/docs/operations/module-collaboration.md) are updated.

### Recorded checks

PostgreSQL **18.7**, UTF-8 / `C`, isolated `/tmp/mod03-pg` instance at `127.0.0.1:55473`. Databases: `mod03_shared`, `mod03_organizations`, `mod03_migrations`. Migration fixtures create rollback-isolated private schemas; service tests create/drop schema only in disposable databases. No application database, deployed service or real mail delivery was used. The disposable PostgreSQL instance was stopped after verification.

From `backend/`, the integrated command used explicit disposable `ORGANIZATIONS_TEST_DB_URL`, `SHARED_TEST_DB_URL`, `SHARED_MIGRATION_DB_URL`, `PASSWORD_TEST_DB_URL`, their user settings, and `SPRING_DATASOURCE_URL`/username/password overrides:

```sh
./mvnw -q '-Dtest=*Test,!MaturityAssessmentApplicationTests,!CampaignPersistenceIntegrationTest,!MaturityModelActivationPersistenceIntegrationTest' test
```

**740 selected: 705 passed, 35 skipped, zero failures/errors.** Includes `SharedAssessmentIntegrationTest` (69), `ModuleCollaborationMigrationTest` (2), `AssessmentLanguageErrorContractTest` (5), existing ownership/workflow/shared/campaign migrations, organization/password concurrency, audit/evidence units and assessment lifecycle coverage. Final targeted rerun of those first three suites: **76 passed, zero skipped/failures/errors**, including the distinct contributor-count handoff and explicit rollback after a staged V70 expansion error.

SQL checks cover representative populated V67 → V68 → V69 → V70 and supported empty expansion; compare retained assessment fields, answers/reviews/justifications, scores, evidence/file paths and audit snapshots; preserve configured strict work, open unassigned/converted work, fence old tokens without resetting practice revisions, include consumed-event time spans, mark incomplete history and retain deleted actor identity. Injected post-expansion FK failure rolls back new tables before retry. This is not a full historical empty-database Flyway replay or an application-data rehearsal.

Runtime proof covers zero-assignment open editing, accepted external people/newly approved members, strict zero-assignee/admin denial, same-mode no-op and stale revisions, hidden/invalid modules/people, prerequisite behavior in both modes, submission without an admin assignment, no-op/evaluator/heartbeat exclusion, evidence deletion and failed-save projection rollback. Races cover save/activation, heartbeat/reassignment/revocation, old-token retry after toggling, grant removal during selection and deterministic external membership removal winning the organization lock. IDs, rather than email or contributions, remain authority.

From `frontend/`:

```sh
yarn check:messages
yarn typecheck
yarn test
yarn test:browser moduleCollaboration.spec.ts assessmentWorkspace.spec.ts organizationAssessmentWorkflow.spec.ts organizationBrowsing.spec.ts guidedTourOptOut.spec.ts
yarn build
```

**Passed:** message key/ICU parity, TypeScript, **87 reported unit-test files**, **28 Chromium journeys**, production build. Browser journeys exercise the full application workspace/hooks with mocked HTTP: desktop/mobile activation, empty strict mode, per-module saves, stale draft review, disabling, preserved contributor filters/history, focus return, Portuguese confirmations, ordinary open readers, exact-ID creation/discovery, navigation, leases/recovery, restricted browsing and tour preferences. Backend HTTP, transactions and races run independently against PostgreSQL. An earlier browser run encountered a transient development chunk error during in-flight source edits; the complete suite passed after source was stable. Early fixture/mock/selector failures were corrected and rerun.

### Skipped checks and remaining release work

The **35 opt-in skips** are `AssessmentAuditIntegrationTest` (9), `MaturityModelExcelPersistenceIntegrationTest` (2), `BranchingPersistenceIntegrationTest` (3), `ElementIdentityMigrationTest` (1), `NamedEvidenceRequirementsMigrationTest` (1), `EvidenceQuestionReferencesIntegrationTest` (6), `TargetProfilesPersistenceIntegrationTest` (4), `EvidenceQuestionReferencesMigrationTest` (1), `GatingPersistenceIntegrationTest` (1), `PracticeEvidenceMigrationTest` (6), `EvidenceLifecycleMigrationTest` (1). Their separate environment contracts were not configured. Three older default-application-schema suites were explicitly excluded: `MaturityAssessmentApplicationTests` (1), `CampaignPersistenceIntegrationTest` (18), `MaturityModelActivationPersistenceIntegrationTest` (2). Audit/evidence projection behavior is instead exercised through the current canonical PostgreSQL save engine. No separate Storybook bundle or unrelated model-editor browser suites were run.

No known plan-03 implementation gap remains. Full historical fresh-schema replay, actual-data preflight/content/file inventories, paired database/file backup and restore, integrated 04–06 smoke/recovery, release cutover and application-database migration/deployment remain **unperformed** under 07; REL-01–08 stay unchecked. Feature source readiness does not establish old-client/new-schema compatibility.

### Handoff for the next plans

**04:** Preserve contributor/gap rows and actor snapshot IDs while removing live assignment/session/account references in the shared lock order. Live names come from current accounts; deleted names fall back to the last reliable contribution/backfill snapshot. Do not bind a new account to historical IDs through reused email. Existing deletion guards remain until its reviewed operation is integrated.

**05:** `ModuleContributionService.read(assessmentId)` supplies module history; `count(assessmentId)` returns distinct historical saved contributors across modules, verified with two modules for one person and multiple/former people. Keep that count distinct from active collaboration access counts. Add campaign/archive availability to the shared policy and archive before campaign flag conversion.

**07:** Apply V70 only after V68/V69 as part of coordinated cutover with old writers stopped. Export contributor/gap inventories, compare preserved content and require zero pre-cutover live session tokens before reopening traffic. The [operations handoff](../../../backend/docs/operations/module-collaboration.md) supplies integration boundaries and review queries.
