# Organizations and membership execution contract

Status: implemented within the accepted foundation scope; verification recorded below.
Prepared on 25 November 2026 against the current repository. Scope and proposed defaults accepted by the user on 25 November 2026.

The product specification is [Organizations and membership](organizations-and-membership.md).
This document makes its implementation scope, sequence and completion evidence
explicit; it does not replace the agreed product rules.

## Accepted decisions

1. **Dependent plans.** Accepted scope: implement the organization foundation
   and adapt existing individual campaign onboarding so organization-free accounts
   cannot be created. Defer assessment-scoped individual/organization collaboration
   invitations, shared assessment management, module assignments and practice edit
   sessions to [Shared assessments](shared-assessments.md). Defer organization-mode
   campaigns and the remaining assignment/reporting changes to
   [Campaign assignments and reporting](campaign-assignments-and-reporting.md).
   This explicitly defers organization-specification acceptance criterion 8;
   foundation completion must not be reported as completion of that criterion.
2. **Implementation defaults.** Accepted: adopt the specification's proposed
   defaults, including normalized unique organization names, independent approval
   ordering, restricted account status, final-administrator protection and legacy
   reconciliation. No spelling-based fuzzy merges or invented affiliations.

The user accepted both recommendations. Criterion 8 remains deferred to the shared
assessments plan. Implementation proceeds under this contract.

## Findings from source validation

- `User.organizationName` is currently a profile string. There is no organization
  entity, fixed foreign key, organization access state or organization-admin grant.
- Public registration, platform-admin account creation and campaign provisioning
  are separate account creation paths. All must use the new affiliation rules.
- `AccountProvisioningService.findOrCreateInvitee` currently inserts a user using
  email alone. Campaign memberships require a user immediately. Deferring account
  creation therefore requires an explicit pending invitation representation and a
  safe path to attach the eventual registered account; changing registration alone
  is insufficient.
- Profile completion currently writes the organization name. It must cease to be
  an account reassignment mechanism after organization identity is introduced.
- Account approval and password/profile setup gates already exist. Organization
  authorization must remain an independent decision and must be checked against
  current database state, including with previously issued access tokens.
- Assessment lists and read checks currently use individual ownership. Evidence
  access and campaign response routes have separate checks. Organization reading
  must cover discovery, answers, results, evidence and history without accidentally
  granting editing or assessment administration.
- Membership mutations need serialization at organization scope. Locking only the
  target user cannot prevent two concurrent administrators removing each other's
  final active administrator privileges.
- PostgreSQL migrations currently extend through V60. Add new versioned migrations;
  do not edit historical migrations or run them against a live database as a test.

## Requirements

| ID | Requirement | Required evidence |
| --- | --- | --- |
| R1 | Every new account has exactly one immutable organization; email is globally unique without regard to case. | All creation paths and conflicting email/invitation tests. |
| R2 | Create, self-select/join and administrator-invitation registration paths work end to end. | API and frontend workflow checks for each path. |
| R3 | Platform approval and organization access are independent; only both together permit data access. Founder approval activates founder administration/access, and an accepted membership invitation supplies organization approval only. | Approval matrix tests in both decision orders, including pending and denied/revoked states. |
| R4 | Informative member roles are free text and confer no permissions. Members edit their own role; authorized organization administrators may edit any member's role. | Own/other role authorization and privilege isolation tests. |
| R5 | Organization administrators have equal authority, manage only their own organization, and can never leave it without an active administrator through a management operation. | Cross-organization denials and real concurrent final-administrator tests. |
| R6 | Access revocation preserves affiliation/contributions and blocks all protected assessment/data routes, including campaign routes, external grants when available, and evidence downloads. Restoration does not revive separately revoked/expired grants. | Existing-token denial checks and restoration checks across alternate routes. |
| R7 | Authorized members can discover and read their organization's assessments, answers, evidence, history and results without acquiring another member's write authority or a platform reviewer role. | Same-organization reading, other-organization denial and write denial checks. |
| R8 | Approved users awaiting organization access receive an account/access-status experience; restricted users cannot load organization members or assessment data. | Restricted frontend flow and direct API denial checks. |
| R9 | Membership invitations retain pending, accepted, declined, revoked and expired state; repeated actions are idempotent and email/account affiliation cannot change silently. | Lifecycle, expiry, replay, duplicate and wrong-account tests. |
| R10 | Migration groups trimmed, case-insensitive legacy names, preserves IDs and assessment instances, grants all existing approved members administrator/access status, and preserves pending approval. | Representative PostgreSQL upgrade fixtures and before/after identity/count checks. |
| R11 | Missing legacy names and organizations with no approved members are reported for reconciliation before activation; no fabricated affiliation or fuzzy merge. | Preflight report fixtures and a documented release gate. |
| R12 | Campaign invitations never create an organization-free account; existing accounts retain identity, credentials and organization. | New/existing invitee, concurrent registration and retained campaign-link checks. |

R12 is part of the recommended compatibility scope. Assessment-scoped organization
collaboration acceptance remains dependent on the explicit scope decision above.

## Execution sequence

1. **Settle scope and finalize this contract.** Record the user's dependency/default
   decisions and map deferred acceptance criteria to their owning plan.
2. **Build organization identity and migration.** Add the organization and membership
   state, normalized identity constraints, immutable affiliation protection and
   organization-scoped locking. Prepare a legacy inventory/reconciliation path,
   followed by data-preserving backfill and required-reference enforcement. Prove
   migration behavior on disposable PostgreSQL fixtures before release.
3. **Implement registration and independent approvals.** Centralize account creation;
   implement create/join/invitation registration, founder activation, membership
   requests and invitation lifecycle. Make profile organization display derived.
   Deliver registration frontend changes with the APIs.
4. **Implement organization administration.** Add organization details, own role,
   member role/access administration, promotion/demotion and invitations. Apply
   organization-level locking and final-active-administrator safeguards. Deliver
   the management and restricted access-status frontend experiences.
5. **Integrate authorization and campaign compatibility.** Apply current account and
   organization gates to protected data routes, read discovery, evidence/downloads,
   history and existing campaign flows. Preserve reviewer responsibilities and
   distinguish reading from writing. Adapt email-only campaign onboarding according
   to the selected dependency boundary, retaining invitation links through setup.
6. **Verify and document.** Run focused authorization, invitation, approval,
   concurrency and migration tests; then the relevant backend/frontend regressions,
   frontend type checking and lint/build checks. Update affected API/schema/setup
   documentation and record results and any environmental limitations here.

## Definition of done

- The selected scope is implemented in backend, database and frontend, and each
  in-scope requirement above has recorded passing verification.
- No supported account creation or profile update can bypass fixed affiliation;
  existing email conflicts cannot move an account.
- Approval combinations and revocation work through direct API calls, retained
  tokens, alternate assessment routes and downloads, independently of UI controls.
- Organization read permissions do not confer write, module assignment, submission
  or reviewer permissions that belong to another authority or plan.
- Invitation actions and competing administrator operations preserve invariants.
- Migration fixtures preserve user/assessment/evidence IDs, separate assessment
  instances, lifecycle state and audit attribution, with correct one-time grants.
- The release procedure identifies unresolved legacy data before activation and
  states how reconciliation precedes required affiliation enforcement.
- Appropriate existing regressions and frontend checks pass, or any unavailable
  verification is named explicitly with its practical impact. Unexecuted tests
  cannot be described as passing.
- Documentation matches the resulting APIs and workflows. Deferred dependent-plan
  features remain explicitly tracked rather than counted as delivered.
- Changes are reviewable in the workspace. Deployment and live database migration
  are separate from implementation and test completion.

## Delivered implementation

The foundation is implemented in the backend, database and frontend. Accounts have
one fixed organization, separate platform and organization approval, informative
roles and organization administrator privileges. Create/join/invitation registration,
founder activation, member administration, historical invitations, restricted access
status, organization assessment reading and existing campaign onboarding are wired
through the application. Pending email-only campaign invitations no longer create
accounts; the signed-in invited account claims the retained membership identity.

V61 provides the data-preserving backfill, required association, generated normalized
identity keys and affiliation-update trigger. The read-only preflight and
[release procedure](../../backend/docs/operations/organizations-release.md) define
reconciliation before activation. Neither deployment nor migration of an application
database was performed.

Organization/member updates serialize at organization scope and lock affected user
rows. Password refreshes retain their existing user-row lock without acquiring an
organization lock in the opposite order. User updates persist dirty fields only,
so an in-flight profile/help-preference save cannot undo a later access revocation
or password reset. Informative role edits do not confer permissions. Assessment and
evidence reading is granted separately from the existing personal write authority;
unauthorized deletion returns `403`.

API contracts are documented in
[organizations and membership](../../backend/docs/api/reference/organizations.md).
The frontend adds organization selection, invitation acceptance/decline, organization
management, restricted status, and a read-only assessment viewer with evidence,
results and activity. Login/registration preserve campaign and membership-invitation
destinations without accepting external redirects.

## Verification record — 25 November 2026

| Check | Result |
| --- | --- |
| Organization application integration | 17 tests passed against disposable PostgreSQL: approval order, all registration paths, founder/successor equality, role isolation, invitation lifecycle/replays, competing registrations, final-administrator races, existing-token denial/restoration, actual evidence downloads, read/write boundaries, stale metadata after revocation and concurrent password-reset preservation/lock order. |
| Actual V61 migration | 3 tests passed in isolated rolled-back PostgreSQL schemas: retained IDs, separate assessment instances, answers/evidence/lifecycle/audit, approved/pending grants, missing/variant names, required/immutable affiliation, normalized uniqueness, retained campaign composite constraints and future accounts without legacy-name writes or automatic administrator grants. |
| Main backend regression run | 505 passed, 0 failed/errors; 33 conditional tests skipped in this run. Includes the 20 organization/migration tests above and 12 password/account persistence tests. Two legacy migrated-baseline suites and the separately verified application-startup test were excluded from this main command. |
| Additional assessment/application verification | 23 passed: audit (9), target-profile persistence (4), branching persistence (3), evidence references (6), application startup (1). The disposable test schema supplies V12's existing assessment/question-evaluation delete-cascade semantics, which Hibernate create/drop alone does not reproduce. No application deletion behavior was changed for this harness. |
| Frontend unit tests | 52 passed. Includes membership-invitation return-destination coverage. |
| Frontend type checking | Passed. |
| Changed frontend source lint | All 15 changed/new TypeScript/TSX files passed. |
| Production frontend build | Passed with lint disabled for the repository's existing unrelated lint failures. |
| Whitespace/diff checks | Passed. |

The main backend command used explicit disposable organization/password database
URLs and excluded `MaturityAssessmentApplicationTests`,
`CampaignPersistenceIntegrationTest` and
`MaturityModelActivationPersistenceIntegrationTest`. Application startup passed in
the additional run. The latter two suites require a migrated legacy baseline; the
repository's historical migrations do not establish an empty-database baseline,
so these two suites have no passing verification in this work. The unconfigured
initial attempt failed during database/context setup; it is not counted as passing.
The actual new migration and campaign ownership/backfill constraints were tested
independently using representative PostgreSQL fixtures.

Full repository frontend lint still reports nine pre-existing
`@next/next/no-assign-module-variable` errors in unchanged files:
`assessmentLogs.ts`, `assessmentModulePrerequisites.ts`, editor
`modulePrerequisites.ts`, and editor `moduleRelationships.ts`. The changed-source
lint and production build pass independently. Browser automation was unavailable;
frontend checks cover type checking, compilation, static generation, changed-source
lint and existing unit tests, alongside real backend/API workflow tests. A browser
smoke test remains part of the release procedure.

The accepted foundation scope satisfies the implementation definition of done with
these verification limits recorded. Organization-specification criterion 8,
shared practice editing/module assignment and organization-mode campaigns remain
explicitly deferred to the dependent plans; they are not claimed as delivered.

## Confirmed follow-up: replace temporary organization assessment UI

Following the smoke test, the user requested that organization assessments be
accessible from the usual Dashboard and standard assessment flow. The delivered
`/organization` assessment list and `/organization/assessments/[id]` viewer are
explicitly temporary. This documentation update does not change current application
behavior or claim the dashboard integration has already shipped.

The [shared-assessments plan](shared-assessments.md#required-dashboard-and-assessment-flow-integration)
owns the replacement as a required completion condition: extend the existing
dashboard, preserve exact assessment identity and permission-aware reading/editing,
remove the temporary list/viewer, and redirect old viewer links. Keep organization
management. The campaign plan reuses that integration; shared-plan cleanup must not
wait for the remainder of campaign reporting. See shared-plan acceptance criteria
13–15 and its stage 4 exit condition.


The accepted shared-assessments follow-up now implements this replacement. See its
[execution and verification record](shared-assessments-execution.md). The temporary
viewer/list described in the historical foundation delivery above is no longer the
current assessment experience.
