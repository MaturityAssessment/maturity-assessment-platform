# Migration rehearsal and integrated release

Status: implementation verified and representative disposable migration/recovery rehearsal verified on 11 December 2026. **Deployment remains pending**, gated on actual-backup rehearsal, deployment storage/configuration and deployed smoke. [01](01-data-ownership-and-access.md)–[06](06-member-imports.md) are integrated in source; the [shared contract](00-shared-contracts.md) governs identity, locks and compatibility. See the [release runbook](../../../backend/docs/operations/organization-platform-update-release.md) and current evidence below. REL-01–08 describe actual cutover and remain unchecked.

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
| V68 `organization_ownership_foundation` | 01's E1 portion: closure metadata, immutable attribution, nullable creator/uploader/acceptor, historical invitation IDs, mode/revision and operation/preview envelopes | Implemented; disposable SQL upgrade/fresh expansion and PostgreSQL service tests recorded in 01 | Implemented alongside V69–V73; actual baseline/preflight, paired backup rehearsal and coordinated deployment remain pending. |
| V69 `organization_assessment_workflow` | 02's direct C1 portion: naming map/backfill, name constraints, old draft-index removal, direct engine conversion and lease fencing | Implemented; UTF-8 disposable upgrade/empty expansion and PostgreSQL HTTP/concurrency tests recorded in 02 | V70 supplies modes/contributors; V72 archives before campaign conversion. Matching application cutover remains pending. |
| V70 `module_collaboration` | 03’s E1/C1 portion: contributor/gap storage and backfill, final assignment defaults and lease fencing | Implemented; disposable SQL upgrade/empty expansion and PostgreSQL HTTP/history/concurrency checks recorded in 03 | Integrated with V71–V73; actual application migration/deployment and REL-01–08 remain pending. |
| V71 `reviewed_account_deletion` | 04's E1 portion: immutable deletion/target/manager journals, narrowly authorized rejected-row deletion, management/roster revision fencing | Implemented; populated-upgrade/empty-expansion/rollback disposable SQL and PostgreSQL HTTP/service/race checks recorded in 04 | 05/06 integration and real import/closure races are implemented and checked. Actual deployment/REL-01–08 remain pending. |
| V72 `organization_campaign_lifecycle` | 05's E2/campaign C1 portion: kind/inclusion/rounds/history, frozen final/archive summaries, reviewed cleanup/outbox; archive capture before engine conversion and lease fencing | Implemented; populated-upgrade/empty-expansion/rollback disposable SQL and PostgreSQL HTTP/service/concurrency checks recorded in 05 | V73 supplies E3; representative integrated preflight/recovery is verified below. Actual-data rehearsal/deployment remain pending. |
| V73 `reviewed_member_imports` | 06's E3: immutable normalized batch/row history, revisions/consent/decisions/idempotency, exact-account encrypted delivery queue and pending member/admin-request provenance | Implemented; populated/empty expansion and failed-SQL rollback on disposable PostgreSQL; real provisioning/delivery/closure races and browser paths recorded in 06 | Representative combined rehearsal verified; actual keyring/queue/storage/worker readiness and deployment remain pending. |

V70 `module_collaboration` supplies 03's E1/C1 portion: indexed contributor/gap storage, original/consumed-event backfill, final explicit modes and lease fencing. It follows V68/V69 and has populated-upgrade and empty-expansion disposable SQL coverage plus PostgreSQL service/HTTP/race checks. See [03's verified evidence](03-module-collaboration.md#verified-implementation-and-handoff--11-december-2026) and [operations handoff](../../../backend/docs/operations/module-collaboration.md). No application-database migration or deployment occurred; REL-01–08 remain open.

Use the [foundation inventory/runbook](../../../backend/docs/operations/organization-platform-update-foundation.md) and [read-only preflight SQL](../../../backend/docs/operations/organization-platform-update-preflight.sql). V68 retains strict shared behavior during expansion; V70 supplies the agreed final defaults and fences leases during coordinated cutover. Preserve the normalized organization-name reservation. V71 replaces the rejected-account trigger only with the executing-operation/exact-target/current-transaction guard; ordinary rejection/email edits remain protected.

The 01 verification record excludes three legacy tests tied to the default application schema and reports every opt-in skip. It does not substitute for the full coordinated release matrix, file/DB backup restore, C1 content comparison or rollout smoke test. REL-01–08 remain unchecked.

Plan 02's [operations handoff](../../../backend/docs/operations/organization-assessment-workflow.md) describes V69, naming-map export and compatibility boundaries. Its verified results are 729 selected backend checks (694 passed, 35 skipped), 87 frontend test files and 24 Chromium journeys. Supported expansion SQL was rehearsed only on disposable UTF-8 PostgreSQL databases; this does not close REL-01–08 or certify the full historical fresh-schema path. Verify UTF-8 in the application preflight. Keep feature source readiness separate from the coordinated migration/deployment decision.


Plan 04 allocates **V71 `reviewed_account_deletion`**, after V68–V70. [Verified evidence](04-account-deletion-and-organization-closure.md#verified-implementation-and-handoff--11-december-2026) records 761 selected backend checks (726 passed, 35 opt-in skips), 87 frontend unit files, 34 Chromium journeys and production build. [Operations handoff](../../../backend/docs/operations/account-deletion-and-organization-closure.md) documents journals, exact rejected-row authorization, reference teardown, manager succession and 06 cancellation callbacks. Supported expansion SQL runs only in disposable PostgreSQL databases; no application migration/deployment occurred. Finalized/archive/import storage and full fresh historical baseline/recovery remain later integrated gates. REL-01–08 remain unchecked.


Plan 05 allocates **V72**, after V68–V71. [Verified evidence](05-organization-campaigns.md#verified-implementation-and-handoff--11-december-2026) records 772 selected backend checks (737 passed, 35 opt-in skips), 683 frontend unit cases, 36 integrated Chromium journeys and focused final campaign rechecks/build. [Operations handoff](../../../backend/docs/operations/organization-campaigns.md) covers archive mappings, finalization/dispositions, immutable summaries, reference-blocked cleanup and durable file retries. `CampaignDeadlineCleanup` and `CampaignFileCleanupWorker` must both stop during cutover/paired restore. V72's archive guard runs before attribution capture so unknown historical identities cannot rebind. Full historical fresh-schema and paired backup/restore remain integrated release gates, not outcomes of the feature's supported expansion fixtures. No application migration/deployment occurred; REL-01–08 remain unchecked.


Plan 06 supplies **V73** and both real `OrganizationClosureParticipant` callbacks. Its [operations handoff](../../../backend/docs/operations/member-imports.md) documents importer limits, runtime AES keyring/rotation, claim recovery, disabled-mail behavior, exact-account cancellation and explicit resets for expired setup. Include `ImportDeliveryWorker` with both campaign workers in REL-02/05 and recovery. Feature source/test readiness leaves the coordinated preflight, paired database/file backup/restore, full historical fresh-schema path and application migration/deployment separate. No release checkbox is completed by 06.


Plan 06's final clean integrated backend selection records **802 checks: 766 passed, 36 opt-in skips, zero failures/errors**, including the permanent-consent-invalidation regression. See its verification record for all excluded application-schema suites and separately tested browser-harness details. The final feature checks do not close any release gate.

## Executed release-readiness evidence — 11 December 2026

### Verdict and boundaries

**Implementation verified. Representative migration rehearsal verified. Deployment still pending.** No new feature prerequisite from 01–06 was found missing in source. Actual-data release approval remains blocked on the deployment gates below. No application database was read/migrated, nothing was deployed, no real mail was sent, and no application-data cleanup occurred. Destructive service/browser/recovery checks used disposable fixtures only. REL-01–08 remain unchecked because they refer to the real cutover.

The inspected source baseline was `df5bfd232840a9a89581c828b6928a0a2c951d2c`. Migrations end at V73, with no duplicate versions. Existing migrations through V73 were not edited; no new Flyway version was necessary. The current ledger above supersedes its earlier statements that E2/E3 were unallocated. Earlier dated feature handoffs remain historical evidence, not outstanding feature implementation requests.

| Status | Evidence |
| --- | --- |
| Implementation verified | Current ownership/availability, workflow, collaboration, deletion, campaign and import services plus the integrated backend and browser selections below. All six features share the identity barrier/canonical access boundary; feature-specific revision/replay exceptions are documented in 00. |
| Migration rehearsal verified | Actual Flyway 10.20.1 V68–V73 on populated and empty representative V67 surfaces; failed V73 rollback/retry; repeat migrate/validate; paired pre-cutover schema/file restore and re-upgrade; retained-content equality. |
| Deployment still pending | Actual V67 history/data/storage/key inventory, actual-backup rehearsal on deployment PostgreSQL, maintenance/backup/migration/deployed smoke and reopening have not occurred. |

### What plans 01–06 actually delivered

The index, shared contracts, all six verified handoffs, source entry points and actual SQL were inspected. The current source provides:

| Plan | Delivered surface and integrated evidence |
| --- | --- |
| 01 / V68 | `AssessmentAccess` and `AssessmentAvailabilityPolicy`, required canonical organization ownership, nullable live attribution with immutable snapshots and restricted-account browsing. Foundation SQL/contract and organization/shared HTTP tests pass. |
| 02 / V69 | Canonical retry-safe named creation, exact-instance discovery, one practice save engine, retired personal mutations returning 410, deterministic direct naming map/constraints and lease fencing. Workflow SQL/shared HTTP/browser tests pass. |
| 03 / V70 | Explicit assignment modes/revisions, saved module contributors/gaps and consumed-event backfill, lease fencing and ordinary-reader history. Shared PostgreSQL service/race and Team browser tests pass. |
| 04 / V71 | Reviewed actor-bound deletion/closure journals and narrow rejected-row authorization, manager-transfer adapter/revisions, safe reference teardown and transactional cancellation callbacks. Deletion HTTP/races pass; 05 verifies final/archive retention and 06 verifies real import/closure races and callback rollback. |
| 05 / V72 | Organization targets/current rounds, inclusion and same-ID restoration, common reporting scope, immutable final/legacy JSON and separate reviewed cleanup/file queue. Campaign SQL/service/HTTP/race/browser tests pass. Frozen summaries preserve separate legacy rows and unresolved targets without email rebinding. |
| 06 / V73 | Immutable XLSX list review/corrections, all three atomic approval paths, receiving-admin consent, exact-account encrypted delivery/retry and both real closure/deletion callbacks. Import SQL/HTTP/races and eight real browser journeys pass. Runtime keys remain a deployment requirement. |

C2's applicable behavior is already present: obsolete personal writes are retired, exact bookmarks select/resolve retained IDs, and legacy campaign provenance is private/read-only. No compatibility column removal was attempted. Existing schema/product/API/help documentation already contains the feature changes; the new [deployment/recovery runbook](../../../backend/docs/operations/organization-platform-update-release.md) supplies the remaining operational artifact.

### Completed applicable work

- [x] Completed the [read-only SQL preflight](../../../backend/docs/operations/organization-platform-update-preflight.sql): baseline/history/checksums; explicit required catalog objects and definitions; normalized identities/admin/account states; assessment/model/version/owner IDs; every live FK; snapshot coverage; campaigns/archive/rounds/frozen summaries; assignments/history/leases; per-ID retained digests; evidence/reference paths; import/deletion/review/file-work recovery state. Optional expansion queries execute only when their tables/columns exist. No credentials, ciphertext, bearer tokens or operation bodies are exported.
- [x] Added the [read-only file inventory](../../../backend/docs/operations/organization-platform-update-files.py), consuming psql CSV and reporting SHA-256/size, shared references, external URL sentinels, missing files and unsafe/unreadable paths. Disposable checks verified valid shared/external paths and four missing/absolute/traversal/symlink-escape findings with nonzero exit. No file is changed by the tool.
- [x] Added `OrganizationPlatformReleaseTest`, reusing the existing fixture builders through small setup-method extractions. It assembles their representative legacy columns before any V68 SQL, marks **only its random disposable schema** with a synthetic V67 baseline, then invokes real Flyway. This marker is not a procedure for baselining an application database.
- [x] Verified actual ordering/transactions/constraints/backfills with existing feature migration tests plus the combined test. V72 captures historical identities/results before campaign engine conversion; names precede constraints; snapshots precede FK loosening; consumed contribution events are retained; old lease tokens are fenced without resetting practice revisions. No scoring is recomputed.
- [x] Compared retained assessment IDs/core fields, lifecycle/dates/version links, responses/evaluations/feedback/justifications, profiles/comparisons, dimension scores, evidence/path IDs and original audit actors/events. New snapshots/name/engine/mode/revision changes are excluded explicitly and checked separately. Two same-organization legacy entries, an unresolved recipient, frozen reporting counts and contributors survive.
- [x] Rehearsed a V73 failure injected after its SQL: Flyway rolls the file back, leaves head V72 with no import tables, then the original migration retries successfully without repair. Repeated migrate applies zero files and validate passes.
- [x] Rehearsed paired recovery with actual `pg_dump`/`pg_restore` of the random pre-cutover V67 schema and `tar` of a retained fixture evidence file. After upgrade, remove only that disposable schema/file, restore both backups, compare retained content and exact file bytes/head, then upgrade successfully again. Both populated and empty representative surfaces pass. Other schemas are untouched.
- [x] Executed preflight at V67/V73 and on the documented fresh Hibernate bootstrap with no Flyway history. SQL query success does not turn intentionally absent synthetic/fresh catalog protections into passing release gates. An initial optional campaign-review inventory queried nonexistent `status`; it was corrected to `action`/`completed_at`, then verified.
- [x] Verified the documented empty-database application bootstrap (`ddl-auto=update`, Flyway off) followed by normal `ddl-auto=validate` startup on a separate empty disposable database. This passes application startup, not the unsupported full historical Flyway install. Existing `DataInitializer` still performs legacy DDL/backfill SQL at startup; preflight now inventories its affected null/old-role cases so a populated baseline cannot silently treat those changes as V68–V73 preservation.
- [x] Prepared the runbook covering maintenance, final preflight/paired backups, existing Compose/Flyway startup, runtime keyring and worker timing, retained-data comparison, actor smoke, reopening and recovery. No new infrastructure or unrelated application refactor was added.

### Executed checks and limits

Disposable PostgreSQL **18.7**, UTF-8 / `C`, ran under `/tmp/platform-release-pg` on loopback `127.0.0.1:55493` as `release_test`. Separate databases were `release_organizations`, `release_shared`, `release_migrations`, `release_password`, `release_import`, `release_browser` and `release_fresh`. Tests created/dropped fixture schemas only there. No application connection settings were used. The cluster was stopped after verification; ephemeral browser tokens were removed.

Focused release/migration checks ran first. After the optional SQL inventory fix, the stable integrated command from `backend/` was:

```sh
./mvnw -o -q clean '-Dtest=*Test,!MaturityAssessmentApplicationTests,!CampaignPersistenceIntegrationTest,!MaturityModelActivationPersistenceIntegrationTest' -Dapp.member-imports.worker-ms=3600000 -Dapp.campaigns.file-cleanup-ms=3600000 -Dapp.campaigns.deadline-cleanup-ms=3600000 test
```

Configured contracts were `ORGANIZATIONS_TEST_DB_URL`/`ORGANIZATIONS_TEST_DB_USER`, `SHARED_TEST_DB_URL`/`SHARED_TEST_DB_USER`, `SHARED_MIGRATION_DB_URL`, `PASSWORD_TEST_DB_URL`/`PASSWORD_TEST_DB_USER` and `MEMBER_IMPORT_TEST_DB_URL`/`MEMBER_IMPORT_TEST_DB_USER`.

**804 selected: 768 passed, 36 explicitly skipped, zero failures/errors.** This includes 25 organization, 69 shared, 18 deletion, 14 campaign and 21 import integration cases, 12 password persistence cases, 13 V68–V73 feature migration cases and the two combined release/recovery cases. Following discovery of legacy startup SQL, the added preflight counters were rechecked with the focused release suite (**2/2**) and fresh-schema read-only inventory; no application behavior changed.

The skipped cases were `AssessmentAuditIntegrationTest` (9), `MaturityModelExcelPersistenceIntegrationTest` (2), `BranchingPersistenceIntegrationTest` (3), `ElementIdentityMigrationTest` (1), `NamedEvidenceRequirementsMigrationTest` (1), `EvidenceQuestionReferencesIntegrationTest` (6), `TargetProfilesPersistenceIntegrationTest` (4), `EvidenceQuestionReferencesMigrationTest` (1), `GatingPersistenceIntegrationTest` (1), `PracticeEvidenceMigrationTest` (6), `EvidenceLifecycleMigrationTest` (1), and the optional `MemberImportBrowserServerTest` (1). Their separate opt-ins were not enabled in the main run. The browser harness was subsequently executed separately and passed **1/1**. The first 35 remain skipped, not passing.

Three legacy default-schema suites were excluded from the main command. `MaturityAssessmentApplicationTests` subsequently passed once for fresh bootstrap and once for normal validation, with explicit disposable URL/user/password, test JWT secret, disabled Flyway/mail/import worker and temporary evidence root overrides. `CampaignPersistenceIntegrationTest` (18) and `MaturityModelActivationPersistenceIntegrationTest` (2) remain unperformed because they require a complete historical migrated baseline. No separate Storybook bundle, unrelated model-editor browser suite, real SMTP provider or deployed full-stack smoke was run.

Frontend `yarn check:messages`, `yarn typecheck`, `yarn test` (**88 unit files**, zero failures/skips) and `yarn build` all passed. Integrated browser command:

```sh
MEMBER_IMPORT_BROWSER=true yarn test:browser tests/browser/assessmentWorkspace.spec.ts tests/browser/organizationAssessmentWorkflow.spec.ts tests/browser/moduleCollaboration.spec.ts tests/browser/accountDeletion.spec.ts tests/browser/organizationBrowsing.spec.ts tests/browser/organizationCampaigns.spec.ts tests/browser/memberImports.spec.ts
```

**44/44 Chromium journeys passed**, zero skips/failures. Eight import journeys used the existing real-HTTP `MemberImportBrowserServerTest`/PostgreSQL harness (separate `release_browser` database, mail disabled); 36 journeys used existing stateful API fixtures. Coverage includes exact named instances/save/submission/bookmarks, errors/retry/unsaved recovery/evidence, open/strict collaboration/history, reviewed closure/successors/consent, restricted browsing/deep-link denial, remove/reinvite/restore/finalization/archive reports, and all import approval paths in English/Portuguese at desktop/375px. Backend HTTP/service tests independently establish server enforcement. This is not a deployed end-to-end rollout claim.

Reproducible commands are in the runbook; local transient execution logs were `/tmp/platform-release-{backend-integrated,browser,browser-server,build,frontend-tests,preflight-final,preflight-fresh,fresh-bootstrap,fresh-validate}.log`. Durable review evidence is this record and the checked-in tests/artifacts, not those temporary logs.

### Remaining blockers and exact next deployment steps

1. Obtain the actual V67 database/evidence backup and run the completed preflight privately. Resolve catalog/checksum/reference/identity/admin/file/startup-backfill findings; review the deterministic name map and archive mapping. No actual-data preflight was performed here.
2. Rehearse that backup's upgrade, content/report/file comparison and paired restore on the actual deployment PostgreSQL version. Only PostgreSQL 18.7 was available here; Compose specifies 16, and Flyway 10.20.1 warns that its tested maximum is 17. The missing full historical Flyway baseline remains a blocker for greenfield deployment, not permission to replay V43.
3. Verify persistent, writable evidence storage before replacing a backend container. The committed Compose file has no evidence volume, as the existing setup guide states. Supply the established deployment override/storage arrangement; do not assume database backups contain the files. Provision runtime import AES keys and retain old queued-payload key versions through the secret manager.
4. Stage matching immutable backend/frontend images; enter maintenance and stop/drain **all** old writers/workers. Capture final paired backups/inventories and verify their disposable restore. Keep mail/import worker disabled; defer existing physical cleanup during validation using the runbook's bounded startup settings.
5. Start the new backend with Flyway enabled, baseline-on-migrate/out-of-order disabled, target 73 and Hibernate validation. Apply V68→V73 through that existing mechanism. Start the matching frontend behind maintenance; compare retained IDs/digests/files, naming/archive mappings, snapshots/leases/queues and campaign report scopes.
6. Run deployed non-destructive actor smoke and disposable destructive journeys. Reopen traffic only after approval/outbox/key/storage checks pass, then deliberately enable delivery and resume reviewed existing worker work. New excluded-data cleanup stays a separate later reviewed product operation. Record REL-01–08 against actual execution; do not check them from this source rehearsal.

Before reopening, failure recovery restores the complete paired snapshot and previous matching app/config/secret versions with every worker stopped. After new work/deletion/delivery commits, prefer a forward fix or a separately reviewed/rehearsed recovery transformation; image rollback alone is incompatible. The runbook gives the concrete sequence and limitations.
