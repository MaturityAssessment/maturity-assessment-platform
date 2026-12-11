# Campaign assignments and reporting execution contract

> Superseded for active campaign product behavior by [organization platform plan 05](organization-platform-update/05-organization-campaigns.md), implemented in source with V72. Personal targeting, registration claims, old report scope and roster restrictions below are historical. The original implementation/test evidence remains unchanged.

Prepared on 25 November 2026 against [Campaign assignments and reporting](campaign-assignments-and-reporting.md).
Status: implementation delivered; final verification record below. The user accepted the dependency boundary and all proposed defaults on 25 November 2026.

## Accepted scope and dependencies

Reuse the implemented [organization foundation](organizations-and-membership-execution.md) and [shared assessment foundation](shared-assessments-execution.md), including changes necessary for campaign integration. Implement both campaign modes and the proposed reporting contract and implementation defaults in full.

Any approved account with active organization access may create campaigns and manage only its own campaigns. Campaign ownership supplies progress and final-result summaries. Organization administrators control their organization's shared assessment; platform curator/admin review remains a separate authority. Model version and mode are fixed. Deadlines may be extended, and new targets may be requested before expiry. Automated reminders, withdrawal after launch, reassignment, weighted comparisons and contribution analytics remain outside scope.

## Requirements

| ID | Requirement |
| --- | --- |
| R1 | Campaign mode selects one person or one organization per assignment. Reject mixed targets and enforce uniqueness and one fresh assessment per assignment. Preserve exact model version and idempotent opening/acceptance. |
| R2 | Receiving organization administrators alone accept organization participation and atomically initiate its fresh shared assessment. Pending/declined requests grant no assessment access. Preserve invitation lifecycle independently of assessment lifecycle. |
| R3 | Reuse host-administrator management/submission, explicit module assignments, exclusive practice leases, scoped saves, external grants and existing completeness/evidence/correction rules. Campaign ownership grants none of these powers. |
| R4 | Apply platform approval, fixed affiliation, current organization access and setup gates to campaign/assessment APIs and downloads. Campaign invitations cannot create accounts or change affiliation. |
| R5 | Expired unsubmitted drafts remain readable but cannot save or first-submit. Expiry invalidates leases. Extension reopens the same drafts with newly acquired sessions; stale tokens cannot revive. |
| R6 | Reading, evidence downloads and evaluator review continue after expiry. Returned work remains correctable/resubmittable, including returns after expiry, with existing permissions and correction restrictions. |
| R7 | The usual Dashboard discovers invitations and exact assessments without duplicates. Standard assessment flow preserves assignment/campaign identity through setup and navigation. No separate organization viewer is introduced. |
| R8 | Progress/results/exports use requested assignments as denominator, separate participating organizations and unique people/collaborators, and count submitted/returned/completed states separately. Each assessment contributes once. |
| R9 | Aggregate usable final scores once each and expose included counts. Preserve unavailable/withheld states. Creator summary DTOs and exports exclude answers, justifications, profiling, evidence and response-bearing audit records. |
| R10 | Migrate existing campaigns to individual mode in place, retaining participant/assessment/evidence/history IDs, unstarted invitations and setup links. Do not merge work by organization. |
| R11 | Deliver creation/preview, target addition, acceptance/decline, progress/results/export and deadline extension UI with backend authorization. Retain deletion restrictions and invitation email delivery. |
| R12 | Document API, migration compatibility and release checks. Verify modes, races, access boundaries, expiry/extension/corrections, summary privacy and representative legacy data. |

## Execution sequence

1. Add mode and assignment target/state with a versioned, data-preserving migration. Retain the historical participant identity as the assignment identity for compatible links and foreign keys.
2. Implement validated target preview/addition, invitations, administrator acceptance and idempotent fresh launch. Reuse fixed-affiliation onboarding.
3. Integrate shared campaign work with existing collaboration and exact assessment discovery/navigation.
4. Centralize state-aware deadline policy across alternate writes, submission, leases and reads. Add extension and expiry cleanup without stale lease revival.
5. Deliver consistent summary/reporting contracts and UI/exports that consume only summary data under campaign ownership.
6. Run focused API/persistence/concurrency/migration tests and relevant regressions, frontend unit/type/lint/build checks. Record actual outcomes and practical limits.

## Definition of done

- All 13 specification acceptance criteria and R1–R12 above are implemented across database, backend and frontend.
- Direct API checks establish creator/recipient/reader/contributor/administrator/reviewer boundaries, including current organization-access revocation and alternate routes/downloads.
- Real competing transactions establish idempotent organization acceptance and retained shared editing invariants. Expired and stale saves cannot bypass deadline or lifecycle state.
- Reporting and exports share assignment counts, display their denominator and included-result counts, and never load full assessment content solely for campaign ownership.
- Migration fixtures preserve IDs, independent instances, content, history and pending invitations; legacy exact links remain compatible.
- Relevant automated checks pass. Unavailable checks or existing failures are recorded explicitly and are not claimed as passing.
- API/schema/release documentation matches the implementation. Changes remain reviewable in the workspace; deployment and migration of application data are separate operations.

## Delivered implementation

V64 generalizes the historical participant rows into stable individual or organization assignment requests. Existing campaigns remain individual, including unstarted requests; IDs, independent assessment instances, evidence and history remain intact. Configuration/identity triggers and retained composite keys enforce mode, subject and one assessment per assignment. Receiving administrators accept under serialized transactions and initiate fresh shared work, including when the campaign's pinned model version has subsequently become inactive.

Campaign creation, preview, target addition, request discovery/decisions, extension and creator summaries are implemented with their frontend flows. Recorded invitation recipients support separate person counts without creating email-only accounts. Dashboard and standard assessment navigation retain exact campaign, assignment and assessment IDs; the temporary organization viewer remains retired by the shared foundation.

The central deadline policy freezes only unsubmitted drafts. Reading/downloads and platform review continue; returned work keeps existing correction restrictions and can be restaffed, corrected and resubmitted after expiry. Practice leases expire no later than a draft deadline, cleanup removes expired tokens and extension closes retained expired sessions. The individual save query locks the assessment without joining/locking its campaign, avoiding inverse locks against deadline extension.

Creator progress/results and XLSX exports use summary data exclusively. Numerical averages include finite usable final scores once each, with separate included/withheld/unavailable counts and no employee weighting. Returned assessments are separate from currently submitted assessments; completion shows completed/requested. Historical participant-named fields remain documented compatibility aliases. Campaign workspace exports no longer fetch full participant assessments.

The [campaign API](../../backend/docs/api/reference/campaigns.md), [workflow](../../backend/docs/api/workflows/campaigns.md), [schema](../../DATABASE_SCHEMA.md), [preflight](../../backend/docs/operations/campaign-assignments-preflight.sql) and [release procedure](../../backend/docs/operations/campaign-assignments-release.md) describe the delivered contracts.

## Requirement evidence

| Requirements and specification criteria | Evidence |
| --- | --- |
| R1–R2; criteria 1–4 | Mixed-mode API denial, receiving-administrator matrix, concurrent/replayed acceptance, fresh work alongside an existing same-model draft, exact inactive pinned version, declined/expired requests without assessment creation, duplicate target rejection and actual V64 constraints. |
| R3; criterion 6 | Existing shared assignment/lease/scoped-save/submission concurrency suite plus shared campaign acceptance, administrator assignment requirement, legacy endpoint denials, active-editor closure and post-expiry restaffing/correction/resubmission. |
| R4; criterion 9 | Organization/password/account regression suites, retained-token campaign/external-assessment revocation denials, account-bound individual invitation identity across email changes/reuse, email invitations without account creation and fixed-affiliation migration constraints. |
| R5–R6; criteria 7–8 | Expired shared/individual saves and submission denied, continued actual file download/read/history, capped lease expiry, stale tokens after extension, evaluator returns after expiry, preserved accepted answers and same-ID resubmission in both modes. |
| R7; criterion 13 | Production Dashboard acceptance/creation handlers, exact IDs through auth and practice navigation, existing deduplicated shared discovery/redirect tests and real API opening. |
| R8–R9; criteria 5, 10–11 | Six assignees/two organization targets/two assessment results, creator-versus-independent-collaborator content/evidence/history checks, returned/submitted/completed denominators, stale withheld/unavailable score suppression, summary-only XLSX verification and included-result counts. |
| R10; criterion 12 | Three actual V64 SQL fixtures preserve IDs, separate same-organization assessments, answers/evidence/audit actors and pending/revoked requests. Retained composite FKs, exact legacy individual campaign opening and setup destinations are exercised independently. |
| R11–R12 | Creation preview, target preview/addition, extension, recipient decisions and summary UI tests; real save/extension and acceptance/extension races; unused-campaign deletion and started-campaign deletion denial; updated API/schema/release documentation. |

## Verification record

| Check | Result |
| --- | --- |
| Clean backend compile and main regression | **564 passed**, zero failures/errors, 24 conditional skips (588 total). Includes 42 shared/campaign application/API/concurrency tests, three actual V64 migration tests, prior organization/shared migrations, password/account persistence and audit integration. |
| Additional persistence and startup | **9 passed**: target profiles (4), branching (3), gating (1), application startup (1). Eight were conditional skips in the main run. |
| Frontend unit verification | **54 test files passed**, including production campaign creation/acceptance handlers, auth/navigation identity, summary-only XLSX and retained shared session/recovery regressions. |
| Frontend types | Passed. |
| Changed frontend source lint | All 17 changed/new source files passed without warnings/errors. |
| Production frontend build | Passed with lint disabled for the repository's existing unrelated lint errors. |
| Whitespace, local document links and JSON examples | Passed. |

The main run used only explicitly disposable PostgreSQL databases on local port 55433. Hibernate fixture setup supplied V12's existing question-evaluation delete cascade, which create/drop alone omits. The final run began with `mvn clean` to eliminate stale IDE-generated classes. Earlier runs with missing disposable-cluster usernames, outdated unit fixtures and a test helper type mismatch were corrected and are not counted as passing.

The main command excludes `MaturityAssessmentApplicationTests`, `CampaignPersistenceIntegrationTest` and `MaturityModelActivationPersistenceIntegrationTest`. The latter two historical suites require a migrated baseline that this repository cannot construct from an empty database, and have no passing verification in this task. Application startup passed in the additional run. New V64 SQL and representative legacy campaign identity/content constraints were verified independently in rolled-back schemas. Other conditional skips are not claimed as passing.

Full repository lint retains eight pre-existing `@next/next/no-assign-module-variable` errors in unchanged `assessmentModulePrerequisites.ts`, editor `modulePrerequisites.ts` and editor `moduleRelationships.ts`. Changed source lint and production compilation pass independently. Browser automation was unavailable; production handler/hook execution, rendering, route/redirect tests and actual authenticated API workflows provide automated coverage. A multi-session browser smoke check and production upgrade rehearsal remain in the release procedure.

No application database migration, deployment, external invitation delivery or production data change was performed. The accepted implementation is reviewable in the workspace, with these verification limits recorded.



## Campaign profile follow-up

The user confirmed on 25 November 2026 that campaign creators may either select an existing model profile or create a campaign-specific profile, and that missing profiles must never prevent confirmed submission in any assessment type. Reuse the implemented target-profile engine and extend its campaign integration. This supersedes the earlier organization-admin profiling rule for campaign work.

Requirements: campaign profiles are creator-managed, validated against the exact pinned model, copied to all existing drafts and later assignments, and independent of model configuration. Both campaign modes use the inherited profile for final comparison; respondents cannot override it. Creator updates use revision protection and serialize with launch/submission. As an implementation default, profiles become fixed at the first assessment submission, preserving submitted history.

All submit/resubmit routes require explicit `acknowledgeMissingProfile` when no profile applies, including unfinished profiling, a no-profile branch or a model without profiles. UI cancellation retains editable work; confirmation supplies the acknowledgement. Normal scoring/maturity output, required answers, evidence, corrections and deadlines remain intact. Missing profiles produce no profile evaluation in result DTOs, screens or assessment PDF/XLSX exports. Valid profile comparisons remain unchanged.

Definition of done: creation and management support existing/custom/no-profile selections; both campaign modes inherit profiles; authorization, stale revisions, submitted-profile locking, model isolation and custom-target validation are enforced server-side. All assessment types support confirmed missing-profile submission. V65 preserves existing identities/content/results. Relevant regression, persistence, API, UI-handler, export, type/lint/build checks pass, with existing verification limits retained.

Delivered: V65 stores campaign/assessment profile snapshots and a campaign profile revision. Campaign creation and `PUT /campaigns/{id}/profile` validate and propagate definitions without model edits. Shared and individual respondent launch serialize against configuration changes. Campaign profile context is visible read-only in the usual assessment flow. Standalone profiling remains editable before submission; inherited campaign profiling is managed by the creator. All submission paths enforce confirmation, and no-profile comparison output is omitted without rewriting historical stored results.

Verification: clean backend regression **569 passed**, zero failures/errors, 24 conditional skips (593 total); additional target-profile/branching/gating persistence and startup **9 passed**. Includes four actual V64/V65 SQL migration fixtures and 45 shared/campaign application tests, with new profile propagation, existing/custom selection, immutable model, authorization, stale revision, submitted lock, missing-profile confirmation and no-evaluation coverage. All **54 frontend test files**, type checking, changed-source lint, and production build passed. Frontend tests execute the production profile editor, confirmation helper and summary/assessment exporters; legacy full-repository lint errors and browser/baseline limitations documented above remain. The production build uses `--no-lint`; changed source passes lint separately.

V65 has only run against disposable fixtures. No application database migration, deployment or external invitation delivery was performed. Deploy frontend/backend together because missing-profile submissions now require acknowledgement in the request contract. See the [release follow-up](../../backend/docs/operations/campaign-assignments-release.md#campaign-profiles-v65).
