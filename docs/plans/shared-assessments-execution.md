# Shared assessments execution contract

> Current-rule note (11 December 2026): personal creation/ownership, draft reset/conversion and dual save behavior in this historical plan are superseded by [organization workflow plan 02](organization-platform-update/02-assessment-workflow.md). Its recorded historical migration/test evidence is unchanged. Remaining campaign policy work belongs to plan 05.

Prepared on 25 November 2026 against [Shared assessments](shared-assessments.md).
Status: implemented within the accepted standalone scope; verification and limits
are recorded below. Dependency boundary accepted by the user on 25 November 2026.

## Dependency decision

The organizations and membership foundation (V61) is implemented. Reuse its fixed
affiliation, platform approval, active organization access and administrator rules.

The user accepted implementing standalone shared assessments in full and preserving
existing individual campaigns. New campaign capabilities remain owned by the
campaign assignments/reporting plan: organization-mode invitation/launch,
assignment identity, deadline policy/extension and creator summary/reporting.
Campaign-only initiation and post-expiry correction remain integration obligations
for that plan. Exact-ID opening of current individual/shared assessments, including
legacy individual campaign work, is implemented here. Dashboard integration and
temporary-viewer removal are included here and do not wait for campaign reporting. No campaign
acceptance criteria are silently counted as delivered.

## Source validation before implementation

- Assessments initially identified their creator/owner and optional individual
  campaign participant, without a stable assessed organization or shared mode.
- The standard flow already opens an exact draft ID. Its ownership capabilities
  and autosave/evidence contracts require explicit shared and reader support.
- Full answer and evidence snapshots can delete omitted rows. Shared saves must
  be scoped to one server-validated practice and merged with current persisted
  content under a transaction, never merged from a stale client snapshot.
- Dashboard discovery was personal-only. Organization reading exists through a
  temporary organization list/viewer that this plan must replace.
- Submission, corrections, branching, prerequisite validation, profiling locks,
  evidence rules and audit events already exist and should be reused.

## Requirements

| ID | Requirement |
| --- | --- |
| R1 | Separate creator, assessed organization, assessment-scoped read grants, management authority and module assignments. Every route applies current account/organization access gates. |
| R2 | Only assessed-organization administrators create/manage/submit shared work. Editing additionally requires explicit module assignment, including for administrators. |
| R3 | Direct creation uses the exact model version; conversion changes an unsubmitted standalone draft in place, preserving its ID, content, evidence and history. Campaign/submitted work cannot convert. |
| R4 | Personal external invitations activate after the invitee accepts; organization invitations activate after a receiving administrator accepts. Grants reveal only that assessment. Revoking one grant preserves independent grants. |
| R5 | Each practice has one exclusive editor and each user has one active practice session across assessments. Acquire atomically; require token, heartbeat, expiry and revision for writes. No administrator takeover. |
| R6 | Practice-scoped answers/evidence preserve other practices under competing and stale writes. Invalidated sessions cannot write. Assignment/access/lifecycle changes invalidate editing authority. |
| R7 | Standard flow provides occupied-practice status, explicit editing entry, save/release, loss-of-session feedback and retained unsaved content without false saved indicators. |
| R8 | Administrator metadata/profiling changes have revision protection and existing first-submission locks; these rights never authorize module writes. |
| R9 | Submission validates latest persisted content atomically, warns about active editors, closes sessions and rejects delayed saves. Corrections preserve existing ID, assignments, accepted answers and reviewer feedback. |
| R10 | Dashboard includes personal and readable organization/external work once per exact ID with context/actions. Standard flow supports readers, contributors and administrators without creating/replacing/converting on read. |
| R11 | Remove the temporary organization assessment list/viewer. Redirect old viewer bookmarks to the exact standard-flow assessment, retaining server authorization. Keep organization/member administration. |
| R12 | Audit actual actors, grants, assignments, metadata, conversion and lifecycle changes; omit heartbeat noise. Preserve legacy individual behavior and exclude destructive shared actions. |
| R13 | Add a data-preserving versioned migration, API/schema/workflow documentation and meaningful authorization, persistence, concurrency and frontend verification. |

## Execution sequence

1. Resolve the campaign dependency boundary and record it here. Finalize routine
   defaults within the specification: 90-second configurable leases, 25-second
   heartbeat, no takeover, explicit assignments, accepted invitations, and
   practice revisions plus a separate metadata revision.
2. Add the shared domain, assessed-organization backfill, grants/assignments and
   leases, constraints and centralized operation-specific authorization. Close
   legacy write/download/history bypasses before enabling shared editing.
3. Implement atomic practice sessions and scoped persistence by reusing existing
   answer/evidence validation. Integrate administrator metadata and persisted-only
   submission, review restrictions and actual-actor audit attribution.
4. Deliver creation/conversion, invitations/acceptance and module management UI
   with their APIs; reuse the existing invitation email infrastructure.
5. Integrate dashboard discovery and exact-ID standard flow, reader capabilities,
   practice entry/heartbeat/save/release/recovery and active-editor submission
   warnings. Remove the temporary list/viewer and redirect its bookmarks.
6. Verify on explicitly disposable databases, run relevant regressions/frontend
   checks, update contracts and record results and any limitations below.

## Definition of done

- All in-scope requirements above work through backend, database and frontend.
- Direct API tests prove the permission matrix and alternate-route protections;
  UI hiding alone is insufficient.
- Real concurrent transactions prove exclusive acquisition, one practice per
  user, isolated practice saves, revocation/reassignment and submission races.
- Stale/expired/revoked sessions cannot write or mark unsaved changes as saved.
- Conversion and migration preserve IDs, answers, evidence and audit attribution;
  individual and existing campaign work retain their authorized behavior.
- Dashboard discovery and standard-flow access cover owners, organization and
  external readers, assignees and host administrators, including overlapping
  grants and multiple same-model assessments.
- Temporary viewer removal and exact-ID bookmark redirects are included.
- Relevant automated checks pass; unavailable checks are explicitly recorded,
  never described as passing. Documentation matches the final implementation.
- Changes are reviewable in the workspace. Deployment and live migration are
  separate operations and are not part of implementation verification.

## Delivered implementation

The accepted standalone scope is implemented across backend, frontend and V62.
Shared assessments retain a stable assessed organization and creator, accepted
assessment-scoped personal/organization read grants, explicit module assignments,
exclusive practice leases and persistent practice revisions. Accepted personal
access binds to the accepting account ID, preventing email reuse from transferring
access. Organization administrators can revoke read grants after submission too.

Every shared mutation locks the assessment and current actor; actor refresh
serializes against membership changes. Shared locks do not acquire a joined
creator row before the actor, avoiding reciprocal-collaboration lock inversions.
Practice snapshots modify only their server-validated practice, including evidence.
Metadata uses a separate revision. Submission accepts no answer/evidence snapshot:
it freezes persisted content and closes sessions atomically after validation.
Legacy full snapshots, reset/deletion and direct evidence mutations reject shared
work. Existing individual campaign evidence reading remains read-only and does not
attempt mutation locks. Actual contributor/organization/campaign audit context is
retained; heartbeat renewal produces no audit noise.

Dashboard discovers each readable assessment once, with subject/campaign context
and current actions. Standard flow opens exact IDs and supports readers,
contributors and administrators. Practice editing starts only after acquisition;
occupied practices identify their editor. Lost sessions retain unsaved work in the
current tab; failed late writes never report success. Saved work and retained local
work remain distinct through reacquisition, revision conflicts and navigation.
Administrators manage invitations, assignments, details/profiling and persisted-only
submission. Inactive assignees remain visible for removal. The organization page
now contains organization/member administration; its old assessment viewer is an
exact-ID redirect into standard flow.

The [shared API](../../backend/docs/api/reference/shared-assessments.md),
[V62 preflight](../../backend/docs/operations/shared-assessments-preflight.sql),
[release procedure](../../backend/docs/operations/shared-assessments-release.md),
workflow, authentication and schema documentation describe the delivered contracts.
No application database migration or deployment was performed.

## Requirement evidence

| Requirements | Evidence |
| --- | --- |
| R1–R2 | Organization/reader/contributor/host-administrator matrix, external-administrator denials, actual bearer-authenticated routes, legacy write bypass denials and retained-token revocation checks. |
| R3 | Creation/conversion preserve creator, assessment ID, answers, evidence and audit history; submitted/campaign conversion is rejected; personal by-model draft creation remains separate. |
| R4 | Personal acceptance, receiving-admin organization acceptance, overlapping independent grants, withdrawal, acceptance/revocation race and account-ID binding after email reuse. Actual external file download succeeds before revocation and fails afterward. |
| R5–R6 | Competing acquisition; one practice per user across assessments; reciprocal external contributors; concurrent different-practice saves; stale revisions/tokens; cross-practice payload rejection; reassignment and own-organization revocation races; submission/save race. |
| R7 | Production hook/transport checks for acquisition before editing, occupied cue rendering, rejected late saves without saved callbacks, retained recovery, failed-save release prevention, heartbeat/save revision ordering and pre-acquisition poll races. |
| R8 | Metadata revision conflict and permission tests; retained existing profiling persistence checks cover first-submission locks and profile handling. Shared metadata reuses that validation and does not accept module content. |
| R9 | Active-editor acknowledgement, persisted-only submission, failed-validation rollback, automatic completion, manual return/correction/resubmission with accepted answers and assignments retained. |
| R10–R11 | Deduplicated visible discovery, exact detail permissions, same-model conversion/personal separation, current individual campaign identity/evidence, route-context tests and executable exact-ID legacy-bookmark redirect checks. |
| R12–R13 | Actual actor audit assertions, heartbeat audit deduplication, immutable organization/campaign snapshots, three shipped-SQL migration fixtures and updated API/schema/release documentation. |

## Verification record — 25 November 2026

| Check | Result |
| --- | --- |
| Main backend regression | **544 passed**, zero failures/errors, 24 conditional tests skipped. Includes 27 shared application/API/concurrency tests, three actual V62 migration tests, organization/membership and V61 migration checks, password/account persistence and assessment audit integration. |
| Additional persistence/startup | **9 passed**: target profiles (4), branching (3), gating (1), application startup (1). Eight of these were conditional skips in the main command. |
| Frontend unit verification | **53 test files passed**, including production shared session/transport tests, occupied/lost-session rendering, exact campaign/assessment routing, viewer redirect and existing regressions. |
| Frontend types | Passed. |
| Changed frontend source lint | Passed without warnings/errors. |
| Production frontend build | Passed with lint disabled for the existing unrelated repository lint errors. |
| Whitespace, API examples and links | Diff whitespace checks passed; shared JSON examples parse; new document links checked. |

The main backend command uses explicitly disposable PostgreSQL databases and
excludes `MaturityAssessmentApplicationTests`, `CampaignPersistenceIntegrationTest`
and `MaturityModelActivationPersistenceIntegrationTest`. Application startup passed
in the additional run. The latter two legacy suites still require a migrated
historical baseline and have no passing verification in this task; the repository
has no complete empty-database Flyway baseline. Actual V62 SQL and the retained
individual campaign file/read/identity workflow were tested independently. The
other unconfigured conditional suites are not claimed as passing.

Full repository frontend lint reports **eight existing errors** in unchanged files:
`assessmentModulePrerequisites.ts`, editor `modulePrerequisites.ts`, and editor
`moduleRelationships.ts` (`@next/next/no-assign-module-variable`). Changed source
lint passes; the touched activity formatter's previous instance was renamed.
Browser automation was unavailable. Production hook execution, server rendering,
route/redirect checks, compilation and actual API workflows provide automated UI
coverage; a real multi-session browser smoke test remains in the release procedure.

At completion of the accepted standalone scope, these verification limits were
recorded and new campaign capabilities remained deferred to their owning plan.
See the subsequent campaign integration note below for its later delivery; no
production rollout was established by the standalone verification.

## Smoke-test corrections

Shared submission now redirects to Dashboard and reuses the existing review/results
status popup. Platform administrator/curator roles no longer implicitly activate
evaluator UI: Evaluations links explicitly carry `mode=evaluation`, retained across
assessment navigation. Ordinary Dashboard links open reading/respondent mode.

The user selected a five-second audit consolidation threshold. V63 retains older
snapshots with a transactional supersession link instead of erasing them. Only
immediately consecutive content edits by the same actor/role to the same target
consolidate; another user's edit or a lifecycle event breaks the chain. Visible
history retains the original before-value and latest after-value. Apply V63 before
running the updated backend; no live migration was performed by this correction.

Correction verification: 53 focused backend tests passed, covering actual V62/V63
SQL, concurrent collaboration, audit consolidation and retained legacy audit
behavior. All 53 frontend test files, type checking, changed-source lint and diff
whitespace checks passed. V63 has only been exercised against disposable data.


## Subsequent campaign integration

The deferrals above describe the accepted standalone scope at that time. The
[campaign execution record](campaign-assignments-and-reporting-execution.md)
subsequently delivered organization-mode campaigns, exact assignments, deadline
policy/extension and creator reporting. The historical checks and release limits
above remain unchanged.
