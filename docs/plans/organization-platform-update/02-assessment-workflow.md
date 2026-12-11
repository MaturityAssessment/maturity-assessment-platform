# Unified organization assessment workflow

Status: implemented and verified in source on 11 December 2026 after [01](01-data-ownership-and-access.md), using [00](00-shared-contracts.md). Application-database migration and deployment remain separate, pending the coordinated release. Covers roadmap P2. [03](03-module-collaboration.md) supplies module eligibility; [05](05-organization-campaigns.md) supplies campaign availability and archives.

## Result

An organization admin starts a named assessment in the active version of a model. Every entry point opens that exact organization-owned assessment using one practice-save engine. Members and accepted external collaborators contribute according to the current access/mode; only host organization admins manage metadata and submit.

Remove individual creation, one-draft-per-user behavior, “Just me / My team,” and conversion-to-shared UI. Preserve assessment identity, saved work, lifecycle, evidence, scores, profiling, evaluation and bookmarked links.

## API contract

| Route | Request/result | Authority |
| --- | --- | --- |
| `POST /api/v1/assessments/organization` | `{maturityModelId, name, context?, operationKey}` → canonical `AssessmentResponse` | Active own-organization admin; exact model version must currently be active |
| `GET /api/v1/assessments/visible` | Accessible assessments once per ID; current permissions and availability | Current data access; existing read/evaluator boundaries apply |
| Existing exact assessment detail | Canonical response including organization owner and creator snapshot | Composed read policy |
| `PUT /api/v1/assessments/{id}/details` | Existing metadata payload/revision → canonical response | Host admin in editable lifecycle |
| `POST /api/v1/assessments/{id}/submit` | Existing `{acknowledgeActiveEditors, acknowledgeMissingProfile}` JSON → canonical response | Host admin; normal validation/correction rules |
| Existing practice lease/save routes | Keep practice-scoped multipart payload, lease token and revision | Current module eligibility plus valid lease |

The new create endpoint takes no organization ID or campaign ID; ownership derives from the actor. Campaign assessments are created/restored only through campaign acceptance. Treat unknown forbidden ownership fields as invalid input, not a way to select another host.

`POST /shared`, `PUT /{id}/shared-details`, and `POST /{id}/shared-submit` may delegate to the canonical service during the compatibility window, with identical new authority and validation. Retire `/convert-to-shared` and personal multipart/full-snapshot draft/submit/reset/ensure-by-model writes at cutover. A retired route returns `410 INDIVIDUAL_ASSESSMENTS_REMOVED`; it does not save a partial client snapshot or silently create a new assessment.

Keep old exact-ID GET links and redirects. A model-only legacy URL with several accessible instances opens the assessment picker; it must not choose someone else's/latest draft or create one as a side effect of reading.

## Name and model contract

Direct names are required, trimmed, at most 255 characters, and unique case-insensitively within the organization across direct assessment history. Campaign assessments are exempt. Use the same rule for create and rename. A frontend availability check is optional convenience; the database is the final conflict check.

After the C1 backfill, enforce:

```sql
CREATE UNIQUE INDEX assessments_direct_org_name
  ON assessments (assessed_organization_id, lower(btrim(name)))
  WHERE campaign_id IS NULL;
```

Also enforce nonblank names for non-campaign rows and drop the old `ux_assessments_user_model_draft`. Do not add a replacement model/version draft limit. Translate only the specific name-uniqueness violation to `409 ASSESSMENT_NAME_EXISTS`; do not mask unrelated constraint failures.

Lock/recheck the selected model's active state during creation. If deactivation wins the race, return a model-not-active validation conflict and keep the form. Subsequent model activation/deactivation never changes an existing assessment's pinned version.

For legacy direct names, retain a valid unique name where possible. Process assessment IDs in ascending order; generate missing names from model display name plus assessment ID; suffix duplicate names with ` (assessment #ID)`, truncating the base to fit 255 characters. Check generated names against all reserved names and use a deterministic additional suffix if necessary. Produce a naming map. Do not recalculate scores or reference dates during naming.

## Backend work packages

- [x] **ASM-01 Canonical creation.** Refactor `SharedAssessmentService.create` into a common organization workflow service or clearly named facade. Derive host from the current actor, validate active version/name, persist creator snapshots and defaults, record actual creator audit, and return exact ID/capabilities. Operation-key retries return the same created ID after current authorization is rechecked.
- [x] **ASM-02 Canonical metadata/submission.** Reuse current metadata revision, missing-profile acknowledgement, active-editor warning, required-answer/evidence/prerequisite checks and correction behavior. Submission freezes only latest committed practice content and closes leases atomically.
- [x] **ASM-03 One save engine.** Route every live organization assessment through practice leases and practice-scoped saves. Remove ownership/full-snapshot branches in `AssessmentService`, evidence adapters, campaign-response adapters, evaluation entry points and repository selectors. Preserve reviewer saves as their own authority.
- [x] **ASM-04 Discovery and routes.** Use organization/grant discovery, deduplicate overlapping grants by assessment ID, map creator snapshots, and preserve campaign/assignment/assessment context through navigation. List/history reads have no creation side effects.
- [x] **ASM-05 Retired endpoints.** Add coded retirement responses and compatibility delegates with the canonical checks. Remove creator-based direct-draft delete rights; this update does not add a new organization draft-deletion feature.
- [x] **ASM-06 Backfill handoff.** Supply C1 name mapping, individual→organization engine conversion, old-index removal and archive-aware validation requirements to 07. 05 marks legacy individual campaigns as read-only before conversion.

Existing entry points: [SharedAssessmentService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentService.java), [AssessmentController](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/controllers/AssessmentController.java), [SharedAssessmentController](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/controllers/SharedAssessmentController.java), assessment repository/service, evidence workflow service and campaign respondent service.

## Frontend work packages and design

- [x] **ASM-07 One create dialog.** Adapt [NewAssessmentDialog](../../../frontend/src/app/dashboard/components/NewAssessmentDialog.tsx) and [StartTeamAssessmentDialog](../../../frontend/src/app/organization/components/StartTeamAssessmentDialog.tsx) to one shared form. Fields: read-only host organization, searchable active model/version selector, required name, existing optional context/profile controls. Submit has one meaning: create a fresh organization assessment.
- [x] **ASM-08 Catalog and setup.** Replace `useModelAssessmentStart` personal draft lookup. An admin can deliberately open existing assessments or create another named instance. Members/pending-approval users browse without creation authority. `/assessment/setup` uses the common form or redirects to it with a selected model.
- [x] **ASM-09 Workspace integration.** Remove conversion state, dual autosave selection, owner-only submission branches, and shared/personal UI labels from [AssessmentFlow](../../../frontend/src/app/assessment/AssessmentFlow.tsx). Keep one exact-ID loaded state. Integrate 03's `canEditModule` rather than reading assignment IDs directly.
- [x] **ASM-10 Lists and supporting surfaces.** Update Dashboard hooks, organization overview/history, `/assessments`, old organization viewer redirect, top bar, evidence/results/export owner labels, evaluator identity, assistant context, navigation and tours. Show organization ownership and creator attribution separately where useful.

Creation layout:

```text
New assessment                 [close]
Organization: Example Org
Maturity model/version [select active model]
Assessment name        [required input]
Context                [optional existing control]
                  [Cancel] [Create assessment]
```

Retain form values on model-deactivation/name/network errors. Map name conflicts inline to the name field, focus the first invalid field, and prevent duplicate submits while preserving the operation key for a retry of the same request. Generate a new key after the user edits a failed request body.

Opening work shows current access and saved/editing state. A read-only viewer never acquires a lease. Navigating among several instances of one model keeps the selected assessment ID; a late response from a previous assessment cannot overwrite current state. Preserve unsaved local content if access or a lease is lost, but do not submit it through a retired endpoint.

Update `frontend/messages/en.json`, `pt-PT.json`, tours and related stories. Keep URLs with `draftId` working even though the assessment may no longer be a personal draft.

## Verification

Extend existing assessment lifecycle, shared integration, evidence workflow, assessment routes/autosave/dashboard/setup unit suites and `assessmentWorkspace.spec.ts`.

| Scenario | Expected evidence |
| --- | --- |
| Two simultaneous creates/renames to normalized-equivalent names | One succeeds; other gets specific 409; no duplicate row or overwritten content |
| Two distinct names, same org/model/version | Two IDs; both discoverable and independently editable |
| Campaign name equals direct name or another campaign name | No direct-name uniqueness failure |
| Current/old active version race | Creation rechecks activity; existing assessments keep original version |
| Non-admin, external collaborator, creator of an older assessment | Cannot create/manage/submit solely through those identities |
| Legacy full-snapshot save/reset/convert URL | Retirement error; no side effects |
| Existing answer/evidence/profile/feedback migration fixture | Same IDs and stored values after conversion; no scoring recomputation |
| Two exact-ID tabs plus overlapping grants | No draft substitution; revisions/leases isolate writes |
| Submission races a practice save | Linearized latest committed state; active sessions close; late save fails |

## Completion

All live assessment entry points use organization ownership and one editing engine; direct names are enforced; personal mutation routes cannot bypass it; frontend paths preserve exact identity and role boundaries. Hand off C1 constraints/backfill and test evidence to 07. Merge `AssessmentFlow` changes before 03 and 05 integrate their decorations.

## Verified implementation and handoff — 11 December 2026

Prerequisites were verified against actual starting revision `48c69a5` and Flyway V68: roadmap, execution index, shared contracts, plan 07 and relevant assessment/access/evidence/campaign/frontend source were read first. Plan 01's ownership, attribution, permissions, lock barrier, revisions and operation-record storage are present. No agreed product rule changed.

**Migration allocation: V69__organization_assessment_workflow.sql**, plan 02's direct-assessment C1 portion. It records every direct name in `assessment_name_migration_map`, reserves all existing valid names before generation, enforces normalized uniqueness/nonblank names, drops the personal model draft index, converts direct engine flags and fences old leases without changing saved content or practice revisions. Campaign flags are untouched; 05 must mark/snapshot archives before its conversion. Existing shared assignment modes remain for 03's final cutover. No historical migration was edited, application database migrated, or application deployed.

**ASM-01–06 evidence.** Canonical creation derives ownership from the refreshed active host admin, locks/rechecks the exact model's activity and binds a UUID operation key to actor/canonical route/organization/request digest/result ID. Retries return that ID after current authorization is rechecked; changed bodies, including changed surrounding name whitespace, conflict. Create/rename trim before counting up to 255 Unicode characters, with PostgreSQL as the final normalized uniqueness check. Only the specific direct-name constraint maps to `ASSESSMENT_NAME_EXISTS`.

Canonical details/submission and compatibility aliases share authority and validation. Every respondent save uses the same leased practice engine, including retained direct rows with an old compatibility flag. Personal snapshot/ensure/reset/convert/delete and campaign full-snapshot writes return coded 410s before touching content/files; legacy campaign GETs no longer bind/accept/create. Submission races are linearized on the assessment and close sessions. Existing scoring, evidence, prerequisites, profiling, accepted-answer locks, feedback and evaluator operations remain covered. Legacy individual campaign content is guarded read-only through evaluator and campaign-profile adapters while 05 prepares full persisted archives.

**ASM-07–10 evidence.** Home, Organization and setup share a single host/model/name/context creation form with inline name conflicts, focused invalid fields, retained errors and retry keys. Model shortcuts and model-only legacy links open an explicit picker with all accessible instances; list actions preserve exact IDs. `AssessmentFlow` and autosave have one save engine; read-only viewers acquire no lease, navigation uses `canEditModule`, and old snapshot submission/conversion branches are gone. Organization ownership and creator attribution are separate in details, exports, evaluator/assistant context and history. English/Portuguese messages, tours, creation/picker stories and coupled browser journeys are updated.

### Recorded checks

Final SQL verification used PostgreSQL **18.7**, UTF-8 / `C.UTF-8`, on a dedicated `/tmp/assessment-workflow-pg` instance at `127.0.0.1:55440`. The four databases were `assessment_workflow_org_utf8`, `assessment_workflow_shared_utf8`, `assessment_workflow_migrations_utf8`, and `assessment_workflow_other_utf8`. The original disposable SQL_ASCII defaults exposed a Unicode boundary mismatch in the test environment; final acceptance reran on new UTF-8 databases. Application configuration/data was not used. Migration fixtures use rolled-back private schemas; service tests create/drop schema only in those dedicated databases. Mail is disabled/mocked. The disposable PostgreSQL instance was stopped after backend verification.

From `backend/`, with `ORGANIZATIONS_TEST_DB_URL`, `SHARED_TEST_DB_URL`, `SHARED_MIGRATION_DB_URL`, `PASSWORD_TEST_DB_URL`, their user settings and an explicit disposable `SPRING_DATASOURCE_URL`:

```sh
./mvnw -q '-Dtest=*Test,!MaturityAssessmentApplicationTests,!CampaignPersistenceIntegrationTest,!MaturityModelActivationPersistenceIntegrationTest' test
```

Result: **729 selected; 694 passed, 35 skipped, zero failures/errors**. This includes `SharedAssessmentIntegrationTest` (60), `AssessmentServiceLifecycleTest` (136), `AssessmentWorkflowErrorContractTest` (1), `AssessmentWorkflowMigrationTest` (2), `OwnershipFoundationMigrationTest` (2), `OrganizationIntegrationTest` (25), existing shared/campaign migrations and password/organization suites. Obsolete personal-wrapper tests were replaced with no-side-effect retirement coverage; retained scoring/evidence/profile/correction checks now exercise the common calculation/scoped-save paths.

PostgreSQL evidence covers same-name create/rename races and the specific HTTP 409, distinct same-model instances, overlapping grant deduplication, operation retries/current-authority recheck, active-version locking and pinned versions, Unicode/trim boundaries, exact bookmark reads without creation, retained creator/evidence, save/revocation serialization, independent organization saves and submission racing a practice save. Migration fixtures compare parent fields plus normalized answer/review/justification, dimension results, profiling/comparison, evidence/path and audit-actor snapshots before/after. They cover supported empty expansion, populated V68 upgrade, generated-name collisions against later reservations, truncation, campaign-name exemption and stale lease fencing. This is not a full historical empty-database Flyway replay or an application-data rehearsal.

From `frontend/`:

```sh
yarn check:messages
yarn typecheck
yarn test
yarn test:browser organizationAssessmentWorkflow.spec.ts assessmentWorkspace.spec.ts organizationBrowsing.spec.ts guidedTourOptOut.spec.ts
yarn build
```

Message parity/ICU, TypeScript, unit tests (**87 reported test files; zero failures**) and production build passed. **24 Chromium journeys passed**: mobile/desktop creation conflicts, inactive-model and network retries with stable/new operation keys, retained form context, exact same-model instances through saves/discovery/submission, model-only picker navigation, read-only viewers, leases/recovery, evidence references, module navigation/focus, English/Portuguese restricted browsing and tour settings. Browser HTTP is mocked; backend HTTP, SQL constraints and races are independently exercised against disposable PostgreSQL. Story definitions are typechecked; a separate Storybook bundle was not run. Unrelated model-editor browser suites were not run.

### Explicit skips and remaining release work

The 35 opt-in skips are `AssessmentAuditIntegrationTest` (9), `MaturityModelExcelPersistenceIntegrationTest` (2), `BranchingPersistenceIntegrationTest` (3), `ElementIdentityMigrationTest` (1), `NamedEvidenceRequirementsMigrationTest` (1), `EvidenceQuestionReferencesIntegrationTest` (6), `TargetProfilesPersistenceIntegrationTest` (4), `EvidenceQuestionReferencesMigrationTest` (1), `GatingPersistenceIntegrationTest` (1), `PracticeEvidenceMigrationTest` (6), and `EvidenceLifecycleMigrationTest` (1); their separate environment contracts were not configured. Three older default-application-schema suites are explicitly excluded: `MaturityAssessmentApplicationTests` (1), `CampaignPersistenceIntegrationTest` (18), and `MaturityModelActivationPersistenceIntegrationTest` (2). These exclusions are not migration validation.

Plan 03 still owns assignment activation/deactivation, collaboration revision enforcement, contributor storage/history and final existing-shared mode defaults. Plan 05 owns persisted archives, reporting snapshots, organization-only campaign controls, roster restoration/removal and finalization. Current individual target authoring controls remain until 05 even though individual execution writes are already retired. Plans 04/06 retain deletion/closure/import responsibilities. No new organization assessment deletion operation was introduced.

No application-data preflight/file-existence audit, paired database/evidence backup restore, full historical fresh baseline, full coordinated C1/C2 conversion, live SMTP, real-account browser journey, application migration or deployment was performed. UTF-8 encoding is now explicitly reported by the read-only preflight and must be verified for the application database before release. REL-01–08 remain open.

The next plan can consume the now-unified `AssessmentFlow`, required practice autosave callback, exact route context, canonical DTOs and common `canEditModule`. Add contribution/mode UI without restoring a second save engine. The [operations handoff](../../../backend/docs/operations/organization-assessment-workflow.md) records naming-map export, migration ordering, compatibility limits and recovery boundaries; the actual V69 allocation is registered in 07.
