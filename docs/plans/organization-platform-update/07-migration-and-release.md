# Migration rehearsal and integrated release

Status: execution runbook specification for roadmap P7. Implement and integrate [01](01-data-ownership-and-access.md) through [06](06-member-imports.md) before applying the cutover. The [shared contract](00-shared-contracts.md) governs identity, locks and compatibility.

## Migration ownership and ledger

The original baseline ends at [V67](../../../backend/src/main/resources/db/migration/V67__add_stable_model_element_keys.sql). Plans 01–06 now allocate V68–V73 below. Check the repository again before assigning subsequent Flyway versions. The logical labels below define dependencies; they are not file names or permission to edit historical migrations.

| Label | Owner/input | Ordered content | Gate |
| --- | --- | --- | --- |
| E1 Foundation expansion | 01, 02, 03, 04 | Nullable live attribution/snapshots; organization closure; explicit assignment mode/revision; operation/preview/deletion history; contributor projection storage; remove creator-required joins in matching code | Reference inventory complete; snapshots precede FK loosening |
| E2 Campaign expansion/archive preparation | 05 | Campaign kind/revisions/rounds/history/final snapshots/cleanup storage; safe manager and acceptor attribution; archive-aware trigger replacements | Archive representation preserves every legacy participant/assessment ID |
| E3 Import expansion | 06 | Batch/rows/consent/decision/delivery storage; encrypted-delivery metadata; pending org-admin request provenance | No staging record can activate accounts or dispatch email |
| C1 Coordinated data cutover | 01–06 | Backfill snapshots, archive personal campaigns, canonical organization ownership, deterministic direct names, explicit mode defaults, contributor history; remove old per-user draft/composite-owner rules; enforce new direct-name and live-target constraints | Preflight clean; old writers stopped; backups verified |
| C2 Compatibility removal | 02, 05 | Retire obsolete personal mutation handlers/mode selection/shared engine branches, remove redundant compatibility fields/columns when no callers remain | Matching clients verified; retained archive provenance does not depend on removed fields |

E1/E2/E3 may be separate versioned files, but the default deployment is one coordinated maintenance window. An earlier additive deployment requires its own backward-compatibility proof; do not assume an old Hibernate application can safely use the expanded schema. Keep feature code merge order separate from live data-migration order.

## Required preflight artifact

Create a read-only `backend/docs/operations/organization-platform-update-preflight.sql` and a documented result checklist. It should report:

1. Current Flyway/schema baseline and required V61–V67 constraints/triggers/indexes.
2. Accounts by platform approval, organization access/admin flags; organizations with no active admin; rejected/pending members; existing normalized-email/name conflicts.
3. Assessment IDs/status/model/version/reference date/assessed org/creator; invalid or missing org references; creator-org mismatches; direct/shared/campaign counts; missing/normalized-duplicate direct names.
4. Every user FK/live attribution dependency, current snapshot coverage, nullable-creator query hazards, and V66 recipient/rejection protections.
5. Campaign modes/targets/assessment links and legacy groups where several historical entries map to one organization. Unknown/unclaimed legacy recipients must remain unresolved, not matched by current email.
6. Existing explicit module assignments, stale assignees, practice sessions/revisions and available historical contribution attribution.
7. Evidence row/file-reference counts, retained storage paths, shared references and files that cannot be found; scoring/profile/evaluation/audit counts and identity inventories.
8. Pending invitations, queued deliveries/import batches if introducing the release into a partially expanded environment, and any configured background workers requiring shutdown.

Preflight reports inconsistencies without inventing affiliations, deleting accounts, merging assessments, approving users, or recomputing results. Resolve blocking identity/reference conflicts before cutover. Record deterministic naming decisions in an output mapping keyed by assessment ID.

## Disposable rehearsal fixtures

Build upgrade fixtures from the actual V67 deployment baseline rather than replaying V43's historical destructive reset. Existing operations docs state that historical migrations are not a complete empty-database baseline; verify both the supported fresh-schema path and populated upgrade path explicitly.

Minimum fixture set:

| Fixture | Required preserved outcome |
| --- | --- |
| Two direct drafts by one creator/model; duplicate/blank names | Distinct IDs; deterministic unique direct names; no new model-level draft limit |
| Individual completed/returned/draft work with evidence/profile/feedback | Organization-owned unified workflow; original lifecycle, content, dates, scores and versions |
| Shared work with assignments and shared work with none | Explicitly assigned work enabled; other work open; old leases fenced at cutover |
| Legacy individual campaign with two users in one org and unclaimed recipient | Read-only separate historical entries, original requested counts, unresolved target marker where no immutable organization known |
| Live org campaign with completed/withheld/unavailable/pending/returned/removed/readded targets | Common report scope and exact retained identity through restoration |
| Creator/uploader/acceptor/manager slated for deletion; rejected/pending closure members | Safe snapshots/references, manager succession, all reviewed account states deleted only by explicit operation |
| Old accepted/unbound invitations and new account reusing an email | Old identities/grants stay closed; fresh account has no inherited authority |
| Both list origins, new/existing organizations and failed email deliveries | Approval matrix, atomic roster/admin invariant and retry without reprovisioning |

Compare before/after ID sets and content digests for assessments, answer/evaluation rows, evidence/paths, profiles, scores and audit actors. New fields/projections may be added; retained content must not change merely because ownership changed. Rehearse a failed migration and restore the paired database/file backup as well as the successful path.

## Cutover order

- [ ] **REL-01 Capture release evidence.** Record application revision, actual Flyway versions, preflight report, test results, backup identifiers and recovery procedure. Resolve all blocking preflight findings.
- [ ] **REL-02 Stop old writers/workers.** Disable registration/provisioning/assessment mutations and scheduled lease/deadline/mail work through the maintenance procedure. Stop old frontend/backend instances; old client tabs must not continue writing through compatibility endpoints during conversion.
- [ ] **REL-03 Back up database and evidence together.** Verify restore on a disposable target and retain file-path consistency. Preserve the before inventories/digests.
- [ ] **REL-04 Apply E1–E3 and C1 transactionally where supported.** Backfill attribution before loosening live-user dependencies; mark/snapshot archives before converting individual campaign engine flags; generate names before name constraints; initialize strict/open modes; backfill contributors; replace obsolete constraints/triggers last. Record naming/archive mapping outputs.
- [ ] **REL-05 Start matching application versions.** Configure delivery encryption key for queued import credentials and worker settings, then start the new backend/frontend. Keep email delivery disabled until approval/outbox checks pass. No secrets go into rehearsal reports or version control.
- [ ] **REL-06 Run integrated smoke journeys.** Use the actors and checks below. Reopen traffic only after ownership, access, save/submission, archive reports and safe-delete preview agree. Enable accepted-batch delivery after its checks pass.
- [ ] **REL-07 Remove compatibility deliberately.** Verify exact bookmarks and supported clients, then apply C2/code cleanup. Archive source attribution must remain readable. Individual mutation routes may keep explicit retirement errors without retaining old save logic.
- [ ] **REL-08 Keep cleanup separate.** A finalized campaign's excluded-data cleanup uses its reviewed feature operation later. Do not execute it as a migration or automatic deadline job.

Snapshot/finalization correctness is not established by deleting test users in an application database. Use the disposable test environment and explicit product operations for smoke checks.

## Test execution and evidence

For code implementation, run relevant backend suites from `backend/` with `./mvnw test` or a targeted `-Dtest=...` selection, then the integrated suite. Current database tests are opt-in and may otherwise be skipped:

- `ORGANIZATIONS_TEST_DB_URL`/`ORGANIZATIONS_TEST_DB_USER` for organization integration/migration fixtures.
- `SHARED_TEST_DB_URL`/`SHARED_TEST_DB_USER` for shared assessment integration.
- `SHARED_MIGRATION_DB_URL`/`SHARED_TEST_DB_USER` for campaign/shared migration tests.

Use dedicated disposable PostgreSQL databases. These suites can create/drop schema; never point them at application data. Inspect each test's current environment contract before invocation and report skips explicitly. Add new suites using the same isolation pattern rather than assuming an unconfigured `mvn test` exercised SQL/concurrency.

From `frontend/`, run `yarn check:messages`, `yarn typecheck`, `yarn test`, the relevant `yarn test:browser` scenarios, and the production build when integrated. New browser coverage must exercise the actual coupled workflows, not only isolated mocked renderings.

| Actor/journey | Smoke acceptance |
| --- | --- |
| Platform approved, organization pending/revoked | Models/account work; exact assessment/evidence/team/editor routes do not |
| Host admin | Named active-version creation; duplicate conflict; metadata; submit; strict-mode activation starts empty |
| Host member and external collaborator | Open-mode saves; strict eligibility; lease contention; no manage/submit escalation |
| Evaluator | Original evaluation flow; no response-owner authority; removed/finalized/archive writes blocked |
| Campaign manager | Add/remove/reinvite/current-round acceptance/same-ID restore; consistent counts/export; finalization; cleanup preview |
| Platform admin | Delete preview and replacement managers; last-admin closure confirmation; retained included campaign results; safe email reuse |
| Organization admin importer | Upload/submit sends no emails; platform accepts whole list; new memberships active |
| Platform admin importer | Existing-org members await org acceptance; new-org roster/admin atomically active; row conflicts block; delivery retry safe |
| Legacy/archive reader | All separate historical organization entries and frozen results survive creator deletion; no active personal-target controls |

Check stale tabs, late responses, old invitation rounds, concurrent membership/assignment changes, pending bulk approval during closure, English/Portuguese text, narrow layouts, focus and unsaved recovery.

## Rollback and recovery

Before enabling traffic, a failed cutover can restore the paired database/file snapshot and previous matching app. After new organization work/account deletion has committed, the old creator-ownership version is incompatible: prefer a forward fix or a separately rehearsed reverse transformation. Do not claim that changing the application image alone restores deleted accounts or old schema semantics.

Durable delivery/cleanup operations may have external effects after commit. Record their state during recovery; avoid replaying account creation or removing retained files to make queues look clean. Preserve keys required to decrypt legitimate queued deliveries until those deliveries are sent/expired/cancelled.

## Documentation and final completion

Update `DATABASE_SCHEMA.md`, `CORE_FEATURES.md`, onboarding/account/organization/assessment/campaign API references, new member-import and account-deletion references, frontend help/tours, and an operations release runbook. Link this execution index from the roadmap. Mark superseded product rules in older plans without rewriting historical migration/test evidence.

Complete the release only when the agreed product matrix, preserved-content comparison, concurrency checks, browser journeys and tested recovery procedure have recorded results. Plan documents alone are not implementation or deployment evidence.

## Allocated migrations (10–11 December 2026)

| Actual version | Logical scope | State | Remaining release dependency |
| --- | --- | --- | --- |
| V68 `organization_ownership_foundation` | 01's E1 portion: closure metadata, immutable attribution, nullable creator/uploader/acceptor, historical invitation IDs, mode/revision and operation/preview envelopes | Implemented; disposable SQL upgrade/fresh expansion and PostgreSQL service tests recorded in 01 | No application DB migration/deployment performed. Other E1 portions belong to 03/04; E2/E3, the remaining C1 portions and C2 remain unallocated. |
| V69 `organization_assessment_workflow` | 02's direct C1 portion: naming map/backfill, name constraints, old draft-index removal, direct engine conversion and lease fencing | Implemented; UTF-8 disposable upgrade/empty expansion and PostgreSQL HTTP/concurrency tests recorded in 02 | No campaign flag conversion or full C1/release completion. 03 owns remaining modes/contributors; 05 archives before converting campaign flags. No application migration/deployment. |
| V70 `module_collaboration` | 03’s E1/C1 portion: contributor/gap storage and backfill, final assignment defaults and lease fencing | Implemented; disposable SQL upgrade/empty expansion and PostgreSQL HTTP/history/concurrency checks recorded in 03 | No application migration/deployment. 04 deletion, 05 campaign/archive integration, other release scopes and REL-01–08 remain pending. |
| V71 `reviewed_account_deletion` | 04's E1 portion: immutable deletion/target/manager journals, narrowly authorized rejected-row deletion, management/roster revision fencing | Implemented; populated-upgrade/empty-expansion/rollback disposable SQL and PostgreSQL HTTP/service/race checks recorded in 04 | No application migration/deployment. 05 reuses manager adapter/revision and verifies actual finalized/archive state; 06 implements cancellation callbacks and real import races. REL-01–08 remain pending. |
| V72 `organization_campaign_lifecycle` | 05's E2/campaign C1 portion: kind/inclusion/rounds/history, frozen final/archive summaries, reviewed cleanup/outbox; archive capture before engine conversion and lease fencing | Implemented; populated-upgrade/empty-expansion/rollback disposable SQL and PostgreSQL HTTP/service/concurrency checks recorded in 05 | No application migration/deployment. 06's E3 and full coordinated preflight/content/file recovery/rollout remain pending. REL-01–08 stay unchecked. |
| V73 `reviewed_member_imports` | 06's E3: immutable normalized batch/row history, revisions/consent/decisions/idempotency, exact-account encrypted delivery queue and pending member/admin-request provenance | Implemented; populated/empty expansion and failed-SQL rollback on disposable PostgreSQL; real provisioning/delivery/closure races and browser paths recorded in 06 | No application migration/deployment. Configure runtime keyring, include import queue state and worker shutdown in integrated preflight/paired restore. REL-01–08 remain pending. |

V70 `module_collaboration` supplies 03's E1/C1 portion: indexed contributor/gap storage, original/consumed-event backfill, final explicit modes and lease fencing. It follows V68/V69 and has populated-upgrade and empty-expansion disposable SQL coverage plus PostgreSQL service/HTTP/race checks. See [03's verified evidence](03-module-collaboration.md#verified-implementation-and-handoff--11-december-2026) and [operations handoff](../../../backend/docs/operations/module-collaboration.md). No application-database migration or deployment occurred; REL-01–08 remain open.

Use the [foundation inventory/runbook](../../../backend/docs/operations/organization-platform-update-foundation.md) and [read-only preflight SQL](../../../backend/docs/operations/organization-platform-update-preflight.sql). V68 retains strict shared behavior during expansion; V70 supplies the agreed final defaults and fences leases during coordinated cutover. Preserve the normalized organization-name reservation. V71 replaces the rejected-account trigger only with the executing-operation/exact-target/current-transaction guard; ordinary rejection/email edits remain protected.

The 01 verification record excludes three legacy tests tied to the default application schema and reports every opt-in skip. It does not substitute for the full coordinated release matrix, file/DB backup restore, C1 content comparison or rollout smoke test. REL-01–08 remain unchecked.

Plan 02's [operations handoff](../../../backend/docs/operations/organization-assessment-workflow.md) describes V69, naming-map export and compatibility boundaries. Its verified results are 729 selected backend checks (694 passed, 35 skipped), 87 frontend test files and 24 Chromium journeys. Supported expansion SQL was rehearsed only on disposable UTF-8 PostgreSQL databases; this does not close REL-01–08 or certify the full historical fresh-schema path. Verify UTF-8 in the application preflight. Keep feature source readiness separate from the coordinated migration/deployment decision.


Plan 04 allocates **V71 `reviewed_account_deletion`**, after V68–V70. [Verified evidence](04-account-deletion-and-organization-closure.md#verified-implementation-and-handoff--11-december-2026) records 761 selected backend checks (726 passed, 35 opt-in skips), 87 frontend unit files, 34 Chromium journeys and production build. [Operations handoff](../../../backend/docs/operations/account-deletion-and-organization-closure.md) documents journals, exact rejected-row authorization, reference teardown, manager succession and 06 cancellation callbacks. Supported expansion SQL runs only in disposable PostgreSQL databases; no application migration/deployment occurred. Finalized/archive/import storage and full fresh historical baseline/recovery remain later integrated gates. REL-01–08 remain unchecked.


Plan 05 allocates **V72**, after V68–V71. [Verified evidence](05-organization-campaigns.md#verified-implementation-and-handoff--11-december-2026) records 772 selected backend checks (737 passed, 35 opt-in skips), 683 frontend unit cases, 36 integrated Chromium journeys and focused final campaign rechecks/build. [Operations handoff](../../../backend/docs/operations/organization-campaigns.md) covers archive mappings, finalization/dispositions, immutable summaries, reference-blocked cleanup and durable file retries. `CampaignDeadlineCleanup` and `CampaignFileCleanupWorker` must both stop during cutover/paired restore. V72's archive guard runs before attribution capture so unknown historical identities cannot rebind. Full historical fresh-schema and paired backup/restore remain integrated release gates, not outcomes of the feature's supported expansion fixtures. No application migration/deployment occurred; REL-01–08 remain unchecked.


Plan 06 supplies **V73** and both real `OrganizationClosureParticipant` callbacks. Its [operations handoff](../../../backend/docs/operations/member-imports.md) documents importer limits, runtime AES keyring/rotation, claim recovery, disabled-mail behavior, exact-account cancellation and explicit resets for expired setup. Include `ImportDeliveryWorker` with both campaign workers in REL-02/05 and recovery. Feature source/test readiness leaves the coordinated preflight, paired database/file backup/restore, full historical fresh-schema path and application migration/deployment separate. No release checkbox is completed by 06.


Plan 06's final clean integrated backend selection records **802 checks: 766 passed, 36 opt-in skips, zero failures/errors**, including the permanent-consent-invalidation regression. See its verification record for all excluded application-schema suites and separately tested browser-harness details. The final feature checks do not close any release gate.
