# Organization campaign lifecycle and retained work

Status: implemented in source and verified on 11 December 2026; deployment/application migration remain separate. Prerequisites: [01](01-data-ownership-and-access.md), integrating [02](02-assessment-workflow.md) and [03](03-module-collaboration.md). Covers roadmap P5 and the manager-transfer adapter consumed by [04](04-account-deletion-and-organization-closure.md).

## Result

New campaigns invite organizations only. Removal suspends access and excludes reporting while retaining the assessment. Readdition requires a fresh acceptance round and restores the exact original assessment. Deadline, roster inclusion, organization closure, assessment status and finalization remain distinct. Legacy individual campaigns become read-only organization-attributed archives without merging their assessments.

## Storage and invariants

| Storage | Proposed fields/constraints |
| --- | --- |
| `campaigns` | `kind=ORGANIZATION|LEGACY_ARCHIVE`, `management_revision`, `finalized_at`, finalizer snapshot, immutable final/legacy summary snapshot; original creator snapshots separate from current manager |
| Organization assignment row | Keep stable participant/assignment ID, campaign ID, organization ID and assessment relation. Add `included=true`, `invitation_round=1`, nullable `accepted_round`, removal timestamp/actor snapshot. One row per live campaign/organization. |
| Decision history | Append assignment ID, invitation round, decision, actor snapshot and timestamp. Enforce one terminal decision per round; retain removal/reinvitation events separately. |
| Final result records | Snapshot included roster, per-target lifecycle/reporting disposition, per-target computed result summaries, counts/dimensions/profile comparisons and the final aggregates. Keep original source IDs. |
| Cleanup operations | Reviewed candidate IDs/digest, actor, status and per-file cleanup work. Preserve operation/result history after purging excluded content. |

Keep current `mode` only as internal migration compatibility until C2; new API callers cannot select it or send email targets. Preserve raw legacy participant IDs/email/user attribution for archival migration, with deleted-user-safe snapshots. Do not populate their live organization target field when that would collapse several historical entries into the unique live assignment constraint.

Store snapshots with `schemaVersion: 1`, the existing campaign result-summary shape, and a roster of assignment ID, organization ID/name snapshot, assessment ID/status, reviewed disposition and per-target summary. No answers, evidence payloads or personal invitation emails belong in a public summary snapshot. The reader adapts versioned snapshots to the current DTO; do not make old archives depend on a future live-user join. Label frozen contributor metrics as recorded at finalization/archive time rather than current active-user counts.

Replace V64 triggers in new migrations: active organization campaigns require organization targets; archives retain historical target identities but reject mutations. Campaign assessment validation binds assessed organization to the live organization assignment, not its accepting user. Archive assessments retain their source links and are read-only even after the unified engine conversion.

## Participation state machine

| Action/state | Inclusion and decision | Assessment/access/reporting |
| --- | --- | --- |
| Add new organization | Included, pending round 1 | No content until acceptance; requested denominator includes the invitation |
| Accept first time before deadline | Accepted current round | Create exactly one assessment with organization owner |
| Remove at any stage before finalization | Excluded; retain history | Close leases; deny all content access; remove from all included metrics; retain original assessment |
| Readd retained organization | Included, increment round, pending | Original assessment retained but inaccessible and excluded from results until fresh acceptance; pending invitation counts as a requested target |
| Accept current readdition round | `accepted_round=invitation_round` | Restore same assessment/status/profile/assignments; new leases only |
| Decline current round | Included requested invitation, declined | No content grant; no assessment result counted for that round |
| Organization closes while included/accepted | Inclusion/acceptance unchanged | Ordinary content denied; completed results remain in campaign summaries |
| Deadline passes | No roster-state change | Drafts freeze; returned corrections remain possible before finalization |
| Finalize | Freeze included roster/dispositions/results | All assessment writes and roster/deadline/profile changes stop |

A repeated decision for an old round cannot accept the current one. Readdition must not use idempotent “already accepted” behavior from the previous round. Known closed organizations are not selectable new/readded targets because they have no accepting accounts; their existing included results stay preserved.

After the deadline, managers may add/remove/reinvite until finalization. Retained work can be reaccepted and read in its preserved lifecycle; draft editing needs extension. A new target without retained work needs extension before its assessment can start.

## Proposed API changes

Keep existing campaign list/detail/results, organization target preview/add and `/campaign-assignments` discovery paths. New requests omit `mode` and `participantEmails`; reject personal target payloads rather than ignoring them.

| Route | Request/result |
| --- | --- |
| Existing add/preview assignments | `{organizationIds, revision}`; add restores an excluded stable row into a new pending round, rather than duplicate-target rejection |
| `POST /campaigns/{id}/assignments/{assignmentId}/remove` | `{revision}` → updated detail; repeated same-state request has no additional effect |
| Existing assignment accept/decline | Add `{invitationRound}`; response preserves exact assignment/assessment IDs |
| `POST /campaigns/{id}/finalization-preview` | Current included roster, unresolved work, proposed final dispositions and revision/digest |
| `POST /campaigns/{id}/finalize` | `{revision, impactDigest, incompleteDispositions, operationKey}` → immutable final summary |
| `POST /campaigns/{id}/cleanup-preview` | Finalized excluded-work candidates, unresolved issues/reference blockers, digest |
| `POST /campaigns/{id}/cleanup` | `{previewId, impactDigest, operationKey}` → recorded cleanup operation |

Routes above use `/api/v1` and existing campaign-manager authority. Cleanup execution requires that manager's explicit current review and a finalized campaign. Legacy archive routes are read-only; attempts to add/remove/reissue/change deadline/profile/finalize return `409 LEGACY_CAMPAIGN_READ_ONLY`.

Expose `transferManagersWithinDeletion(operation, replacements)` to 04: lock-order aware, same transaction, validated new manager outside deletion set, expected management revisions, and original creator snapshots retained. It must handle active/finalized/archive campaigns. The adapter does not require the rest of the campaign UI to be implemented first.

## One report scope

Implement a shared campaign report scope used by repositories/services/export mappers:

- Requested target denominator: included live organization assignments, including pending/declined invitations and closed organizations.
- Assessment progress/results: included assignment with acceptance for the current invitation round and its retained assessment.
- Computed aggregates: that assessment scope plus the existing completed/usable/withheld/unavailable rules. Use the same assessment ID set for overall, levels, dimensions, profile comparisons and per-organization rows.
- Active contributor count: distinct currently active authorized contributors from 03's saved-contribution projection within scope. Historical saved contributors and invitation recipients are different metrics; label them separately if displayed.
- Finalized/archived reports: read the immutable stored summary, not current live user rows or mutable result queries.

Audit `CampaignService.getCampaignResults`, `toSummary`, `toDetail`, dimension-result queries, participant stage/count helpers, charts, PDF/XLSX exports and navigation counters. Filtering only the frontend table is insufficient. Campaign managers continue to receive summaries, not answers/evidence/log payloads without an independent content grant.

## Finalization and cleanup

Preview every included assessment awaiting evaluation or respondent corrections. Require resolution or an explicit reviewed incomplete/unavailable disposition for each, including unfinished closed-organization work. Preserve completed stored results; final disposition does not rewrite the assessment's lifecycle or fabricate a score.

Finalization takes the campaign/assignment/assessment locks, revalidates the preview, closes leases, stores the roster/result snapshot and sets finalization metadata atomically. No later reviewer completion or correction save may mutate the finalized report/source work. No deadline extension or automatic reopening is introduced.

Cleanup is separate and never runs merely because a deadline/finalization timestamp exists. Candidates are excluded retained assessments in that finalized campaign with no unresolved issue or reference requiring preservation. Skip included closed-organization results, legacy archives, and unrelated organization work. Preserve an exclusion/cleanup tombstone and historical target IDs.

Delete safe dependent database content transactionally; schedule idempotent physical file removal only after commit after checking no retained evidence/reference uses the path. Track failures for retry without restoring deleted content or altering final aggregates. A blocker report is a successful preview outcome, not permission to skip references.

## Legacy archive conversion

Before removing personal ownership paths, mark existing `INDIVIDUAL` campaigns as archives and snapshot their currently represented summary/result state. For started work, attribute each entry to its immutable assessed organization and retain assessment/participant IDs. Several entries for the same organization remain separate historical rows, not merged answers or an arbitrary selected result.

For unstarted legacy invitations, use only a known immutable bound account's organization. An unclaimed historical email without a known account gets an unresolved historical target marker; do not look up a later account by email or create an organization. Preserve historical counts and conceal rejected-recipient identities using existing rules. Archive UI uses organizations and historical-entry labels, with no active individual invitations or participation actions.

The archive flag must take effect before setting all assessment engine flags to the unified workflow, otherwise current V64 validation rejects formerly individual campaign work. Preserve raw source provenance through the compatible trigger replacement in 07.

## Ordered work packages and source

- [x] **CAM-01 Storage/scope and transfer adapter.** Add management/participation fields, decision history, common availability/report scope, safe manager transfer and DTO fixtures.
- [x] **CAM-02 Roster/acceptance services.** Organization-only validation, remove/reinvite rounds, exact restoration, current acceptance decisions and after-deadline behavior.
- [x] **CAM-03 Authorization integration.** Apply availability to every content/lease/evidence/evaluation/export route, including accepted external grants and campaign respondent adapters.
- [x] **CAM-04 Reports.** Replace every count/result/dimension/export input with common scope and 03 contributor reader.
- [x] **CAM-05 Finalization/cleanup.** Preview/digest/dispositions, immutable summaries, all-write freeze and reviewed cleanup/outbox operations.
- [x] **CAM-06 Legacy archives.** Capture attribution/result fixtures, migrate without merging, implement read-only APIs and UI.
- [x] **CAM-07 Pages and regression evidence.** Implement the states below; supply E2/C1 migrations and rehearsal expectations to 07.

Existing sources: [CampaignService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignService.java), [CampaignAssignmentService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignAssignmentService.java), [CampaignPolicy](../../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignPolicy.java), campaign participant/repository/DTOs, dimension repository, campaign response controller/service, `campaignForm.ts`, `campaignStages.ts` and [campaign detail tabs](../../../frontend/src/app/curator/campaigns/[id]/page.tsx).

## Frontend design and verification

Campaign creation removes mode/email controls and retains organization search/selection, active model, deadline and existing profile configuration. Detail replaces people-target labels with organizations, provides included/removed views and clear remove/reinvite actions, and explains that restoration requires a fresh organization-admin decision.

Dashboard/organization requests include invitation round and retained-work context. Removed/reacceptance-pending deep links show access unavailable without leaking content. Closed-organization result rows retain their historical name with a closed label. Archive pages show historical entries, frozen summaries and no active actions.

Finalization review lists included targets and unresolved dispositions before one explicit confirmation. Cleanup review lists only eligible excluded data, retained blockers and file counts; keep it separate from Finalize. Mobile layouts keep actions visible without relying on a very wide table. Localize new states and update tours/charts/export labels.

Extend existing campaign service/respondent/security/integration/migration, shared integration and frontend campaign stage/workflow/form/export tests. Include browser remove→reinvite→accept→same-ID restoration and archive flows.

Prove all aggregate scopes agree for completed/withheld/unavailable/returned/pending/removed/readded/closed targets; old acceptance rounds fail; double acceptance creates one assessment; old leases remain fenced; removal races save/evaluation; finalization races review/save/roster change; cleanup cannot delete an included/archived/shared-reference file; manager deletion preserves final/archive access.

Complete when the same inclusion/availability rules govern every path, final/legacy summaries survive account deletion and excluded cleanup, and no active individual campaign-targeting branch remains.


## Plan 04 prerequisite handoff (11 December 2026)

04 supplies the small `CampaignManagerTransfer` adapter and V71 `campaigns.management_revision`/manager audit storage before the full campaign workstream. Reuse these fields/triggers and adapter; do not allocate another management-revision column or overwrite `original_creator_*` attribution. Succession includes every managed campaign irrespective of mode/deadline; extend verification to finalized/archive storage once introduced here. `CampaignResultsResponse.ParticipantResult.organizationClosed` labels retained included organization results. Closure does not change accepted campaign inclusion. CAM-01 remains unchecked because participation/history/report-scope and other campaign storage are still pending. See the [deletion handoff](../../../backend/docs/operations/account-deletion-and-organization-closure.md).


## Verified implementation and handoff — 11 December 2026

Prerequisites were checked against source revision `298fbe8`: plans 01–04 and V68–V71 were present. The existing ownership/availability boundary, canonical creation/practice engine, collaboration projection and manager-transfer adapter were reused. V72 was the next free migration version. The roadmap/product rules remain unchanged. A prerequisite unit fixture using the obsolete `AdminController` constructor argument was corrected.

**CAM-01–07 are verified implementation work, not release approval.** Source includes organization-only target validation; management revisions/current invitation rounds; stable removal/restoration; availability through every canonical/compatibility content boundary; common result/dimension/count/export scope; saved-contributor metrics; reviewed finalization and separate cleanup; immutable archives; English/Portuguese forms, roster cards, request context, settings, tours and export labels. No new assessment lifecycle status, account transfer or individual campaign-targeting writer was introduced.

### Backend and SQL evidence

Executed the selected integrated suite with organization/shared/campaign migration and password/identity databases configured:

```sh
./mvnw -q '-Dtest=*Test,!MaturityAssessmentApplicationTests,!CampaignPersistenceIntegrationTest,!MaturityModelActivationPersistenceIntegrationTest' test
```

**772 selected: 737 passed, 35 skipped, zero failures/errors.** This includes **13** `OrganizationCampaignIntegrationTest` cases and **2** `OrganizationCampaignMigrationTest` cases. Final focused archive/SQL/lifecycle checks passed **15/15** after frozen-identity validation was moved ahead of attribution capture; respondent/security/service rechecks passed **24/24** after removing dead personal claim logic and retaining non-mutating organization link copying. Existing shared/organization integration fixtures seed historical archives directly rather than invoking removed personal creation APIs. A final **34/34** reporting/profile/lifecycle selection verifies the shared saved-contributor reader and adds a fourteenth campaign integration case: later campaign profile changes cannot rewrite excluded retained work before restoration.

Disposable PostgreSQL 18 used `/tmp/organization-campaigns-pg`, localhost port 55477, and separate `campaigns_migration`, `campaigns_integration` and `campaigns_password` databases. Environment contracts were `ORGANIZATIONS_TEST_DB_URL`/`ORGANIZATIONS_TEST_DB_USER`, `SHARED_TEST_DB_URL`/`SHARED_TEST_DB_USER`, `SHARED_MIGRATION_DB_URL` and `PASSWORD_TEST_DB_URL`/`PASSWORD_TEST_DB_USER`. No application database was used. The disposable PostgreSQL server was stopped after verification. V72 was rehearsed on representative populated V67 → V68 → V69 → V70 → V71 fixtures and empty supported expansion, including transaction rollback/retry.

Verified retained ID/content/evidence/audit digests and lifecycle; separate same-organization legacy entries; unresolved unclaimed targets; stored raw/normalized dimension/profile comparisons; archive manager/acceptor deletion safety; immutable snapshots and rejected rebinding. PostgreSQL 18 exposed a cached row-descriptor error when a forbidden archive binding reached generic attribution capture in a same-transaction expansion fixture. The new archive identity guard now rejects it first with the required constraint error, and the complete fixtures pass.

Real transactions and bearer HTTP checks cover double acceptance; stale rounds; same-ID/content/profile/assignment retention; old-lease fencing; removed/external/reviewer/log denial; late retained acceptance versus new-work extension; closed included results; computed/withheld/unavailable/returned/pending/removed/readded/declined scope agreement; save/removal and finalization/save/reviewer/roster races; actor/revision/digest/disposition checks; final manager succession; separate cleanup tombstones; shared file/unknown-reference blockers; after-commit file work and failure retry without altering final results. Included and unrelated assessments remain intact.

The **35 opt-in skips** are `AssessmentAuditIntegrationTest` (9), `MaturityModelExcelPersistenceIntegrationTest` (2), `BranchingPersistenceIntegrationTest` (3), `ElementIdentityMigrationTest` (1), `NamedEvidenceRequirementsMigrationTest` (1), `EvidenceQuestionReferencesIntegrationTest` (6), `TargetProfilesPersistenceIntegrationTest` (4), `EvidenceQuestionReferencesMigrationTest` (1), `GatingPersistenceIntegrationTest` (1), `PracticeEvidenceMigrationTest` (6), `EvidenceLifecycleMigrationTest` (1). Their separate environment contracts were not configured. Three older suites tied to default application-schema configuration were explicitly excluded: `MaturityAssessmentApplicationTests` (1), `CampaignPersistenceIntegrationTest` (18), `MaturityModelActivationPersistenceIntegrationTest` (2).

### Frontend evidence

`yarn check:messages`, `yarn typecheck`, `yarn test` (**683 cases**, zero failures/skips), and production `yarn build` passed. The integrated browser selection passed **36 Chromium journeys** across assessment workspace, organization creation, collaboration, deletion, restricted browsing and campaigns. Four campaign journeys were rerun after final form/read-only-settings refinements: desktop and 375px remove → reinvite → current-round accept → same-ID restoration → reviewed finalization, plus English and Portuguese read-only archives retaining distinct historical rows. Tests exercise actual page navigation/components with stateful API fixtures; separate backend HTTP/service tests use real PostgreSQL. They do not substitute for plan 07's deployed full-stack smoke gate.

The mobile finalized-settings view was inspected from `/tmp/organization-campaign-finalized-mobile.png`; frozen settings show recorded values, with cleanup as a separate review. Browser checks cover no active archive controls, explicit unfinished dispositions, stable operation keys, retained-work explanation and no page-level horizontal overflow. Existing modal focus/keyboard behavior is reused. No separate Storybook bundle or unrelated model-editor browser suite was run.

### Migration versions, remaining gaps and next-plan handoff

- **V72 `organization_campaign_lifecycle`** is 05's E2/campaign C1 portion; historical migrations V1–V71 were not edited. It archives/snapshots before campaign engine conversion, fences leases, replaces V64 validation and preserves raw legacy source IDs without merging. V71 remains the owner of manager revisions/journals.
- No plan 05 feature gap remains from these checks. Full historical fresh-schema Flyway validation, production preflight/content/file inventory, paired database/file backup-and-restore, real deployed full-stack smoke and maintenance-window rollout remain **plan 07** gates. They were not run here. REL-01–08 remain unchecked. Source readiness is distinct from deployment or application-database migration.
- **Plan 06:** use current organization/account authority, the existing identity barrier and closure cancellation callbacks. Do not revive campaign email claiming or dispatch unapproved credentials. New account IDs cannot inherit archived targets or old contribution/access identities. V73 is the next candidate only after rechecking the migration head; it is not reserved.
- **Plan 07:** include V72, exported `historical_*`/frozen roster/source-ID mappings, finalization/disposition operations, cleanup queue states and both campaign worker shutdowns in cutover/recovery. Run the remaining combined import/closure/delivery races and actual release smoke. Cleanup remains a later explicitly reviewed operation; never run it during migration or deadline maintenance.

See the [current API](../../../backend/docs/api/reference/campaigns.md), [workflow](../../../backend/docs/api/workflows/campaigns.md) and [operations handoff](../../../backend/docs/operations/organization-campaigns.md).
