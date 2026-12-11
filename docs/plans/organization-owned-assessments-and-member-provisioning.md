# Organization owned assessments and member provisioning plan

Prepared on 10 December 2026. Status: agreed roadmap based on the completed product interview. Foundation (01/P1), assessment workflow (02/P2), module collaboration (03/P3), account deletion/closure (04/P4), organization campaigns (05/P5), and reviewed member imports (06/P6) are implemented in source; coordinated rehearsal, application migration and deployment remain pending.

Every assessment belongs to an organization. People contribute to assessments through their current access, while campaigns collect organization assessments. Account affiliation remains fixed: changing organizations requires deleting the old account and registering a new account. This plan covers the data, authorization, backend, frontend, design, migration, and release changes needed to support those rules.

## Detailed execution plans

The [execution plan index](organization-platform-update/README.md) expands this roadmap into shared contracts and separate implementation plans for ownership/access, the assessment workflow, module collaboration, account deletion/organization closure, campaigns, member imports, and migration/release. It includes the dependency graph, shared-file ownership, and suggested first implementation slice. Product decisions below remain authoritative; proposed API/storage details live in those execution plans.

## Agreed product rules

### Assessments and collaboration

| Concern | Agreed behavior |
| --- | --- |
| Ownership | The organization owns every assessment. A creator is historical attribution and gains no independent ownership rights. |
| Starting work | Only an active organization admin can start an assessment directly or accept campaign participation for the organization. |
| Model selection | New assessments use the currently active version of a maturity model. Existing assessments keep their original version. |
| Direct assessments | Multiple assessments of the same model/version are allowed. Names must be unique within the organization; campaign assessments are exempt. |
| Default editing | All people with accepted assessment access and active account/organization access can edit every module, subject to practice editing sessions, prerequisites, and assessment lifecycle. |
| Special assignments | An organization admin explicitly enables assignments for an assessment. Activation starts with no assignees. Every module then requires explicit assignees; an unassigned module cannot be edited, including by admins. |
| Disabling assignments | Editing returns to everyone with assessment access. Saved contributions remain intact. |
| Team table | In default mode, show who has saved answers, justifications, or evidence in each module. Merely opening a module does not count. Keep contributor history after access removal or account deletion. Hide assignment controls, assignment badges, and unassigned-module warnings from ordinary users while assignments are disabled. |
| External collaboration | Organizations can still invite individuals from other organizations to a specific assessment. These invitations do not change anyone's affiliation. |

### Accounts and organization lifecycle

| Concern | Agreed behavior |
| --- | --- |
| Affiliation | Every account has exactly one fixed organization. There are no organization transfers or accounts without an organization. |
| Removing access | Organization admins retain remove/restore access. Removal preserves the account, affiliation, email reservation, and saved contributions. |
| Deleting accounts | Only platform admins delete accounts. After actual deletion, the same email may register a new account in another organization. The new account receives a new identity and inherits no grants, assignments, sessions, or historical authorship. |
| Approval interval | After platform approval but before organization approval, users may browse maturity models and manage their accounts, with no assessment access. |
| Last active admin | Demotion or access revocation remains blocked when it would remove the last active organization admin. |
| Organization deletion | A platform admin explicitly deleting the last organization admin must confirm organization closure and deletion of all remaining member accounts. Their emails become available again. |
| Retained data | Hide the closed organization from normal use but retain its assessments, results, evidence, and historical attribution. Campaigns where it remained included can still show its results. |
| Campaign management | Before deleting any campaign manager account, including during organization closure, the platform admin chooses an eligible replacement manager. |

“Organization admin” and “platform admin” are separate privileges throughout this plan. Excel `is_admin` means organization admin; it never grants platform `ADMIN` or `CURATOR`.

### Campaigns

| Concern | Agreed behavior |
| --- | --- |
| Targets | New campaigns contain organizations only, with one assessment per organization per campaign. Remove individual/email targeting and the mode selector. |
| Roster changes | Add or remove organizations until explicit finalization, including after the deadline. The deadline still freezes draft editing unless extended. |
| Removal | Remove access to the assessment and exclude the organization from campaign progress, denominators, results, charts, and exports. Persist the original assessment and state for possible restoration. |
| Readdition | Require fresh organization-admin acceptance, then restore the original assessment and saved state. Do not create a replacement assessment. Deadline restrictions still apply. |
| Organization closure | Closing the organization does not remove its campaign participation. Its included results remain reportable. Explicit campaign removal remains a separate exclusion decision. |
| Finalization | Explicitly finish campaign participation and freeze the final roster/reporting state. Cleanup is a separate reviewed action. |
| Cleanup | Only excluded, retained campaign data is a cleanup candidate. Included results from closed organizations must remain available. |
| Legacy campaigns | Keep existing individual campaigns as read-only archives with organization-attributed results. Preserve separate assessment instances when several participants belonged to the same organization. New campaign rules do not merge legacy answers. |

### Bulk member lists

| Initiator and destination | Organization approval | Platform approval | Organization-admin flags |
| --- | --- | --- | --- |
| Platform admin, existing organization | Receiving organization admin must approve new members. | Supplied by platform-admin acceptance of the import. | Allowed, subject to receiving organization-admin approval. |
| Platform admin, new organization | Activate the initial roster together; require at least one valid new admin. | Supplied by platform-admin acceptance of the import. | At least one `is_admin=true` row is required. |
| Organization admin, own organization | Submission supplies organization approval. | A platform admin accepts the entire list before accounts are activated or emails sent. | `is_admin=true` is prohibited; return a validation error. |

The workbook contains `name`, `email`, and `is_admin` columns. Blank `is_admin` values default to false. Existing unchanged accounts in the selected organization are skipped without changing permissions. Accounts affiliated with another organization are errors. Resolve every error before submission or approval; do not partially approve a list.

## Implementation defaults

These details make the agreed behavior executable without introducing further product flows:

- Require a nonblank direct-assessment name, trim surrounding whitespace, and enforce case-insensitive uniqueness across the organization's existing non-campaign assessments, including completed assessments. Enforce the same rule on rename and concurrent creation.
- Preserve existing configured assignments by migrating those assessments with assignment mode enabled. New assessments and formerly individual assessments start with assignments disabled. For existing shared assessments with no assignments, migrate to default open editing.
- Each later activation of assignments starts empty. Disabling ends their enforcement; earlier assignments remain historical events rather than silently returning on reactivation.
- Generate deterministic names for unnamed legacy direct assessments and append the assessment ID when needed to resolve duplicate names. Preserve a before/after naming report and every assessment ID.
- Keep closed organizations as retained records with stable IDs. Any subsequently created organization is a new identity and cannot acquire the retained data through a matching name.
- Use persistent campaign removal state, not process memory. Invitation decisions, roster inclusion, assessment lifecycle, and organization closure are separate facts.
- Finalization requires review of included assessments awaiting evaluation or respondent corrections. Resolve outstanding work or explicitly record it as incomplete/unavailable in the final reporting state. This also covers unfinished work whose organization has closed. Preserve every completed result. Finalization closes further writes and roster changes; it does not delete data.
- Existing individual invitation flows remain separate from the new bulk-list review workflow. Ordinary registration rejection continues to retain the rejected identity and reserve its email. Explicit account deletion is a different operation: confirmed organization closure deletes all remaining account states and releases their emails, while retaining historical attribution. Adapt the existing rejection-retention constraints for that authorized deletion path.

## Phases and dependencies

Work packages can be developed independently against agreed contracts. Schema and permission changes still need a coordinated release; development independence does not mean every phase can be deployed alone.

| Phase | Result | Prerequisites | Work that can proceed alongside it |
| --- | --- | --- | --- |
| P0 | Behavior contracts, screen designs, migration inventory | Interview decisions above | UX states, API contracts, and read-only migration analysis |
| P1 | Organization ownership and safe account references | P0 | Client adapters, import parser, and page designs against the agreed contracts |
| P2 | Unified assessment creation and discovery | P1 | P3, P4, and campaign UI development |
| P3 | Optional assignments and module contribution history | P1 | P2, P4, and bulk-list UI development |
| P4 | Safe account deletion and confirmed organization closure | P1 | P2, P3, and P5 |
| P5 | Organization campaigns, restoration, and finalization | P1; integrates with P2 and P3 | P4 and P6 |
| P6 | Validated bulk provisioning and approval queues | P0 contracts; P1/P4 access and identity rules | Parser, approval UI, and delivery tracking can be separate tasks |
| P7 | Migration rehearsal, integrated verification, and rollout | P2 through P6 | Documentation and release preparation throughout earlier phases |

### P0 Define contracts and inventory the migration

1. **P0.1 Permission contract.** Define capabilities for organization admins, members, accepted external collaborators, evaluators, campaign managers, and platform admins. Cover platform-pending, organization-requested, denied/revoked, active, deleted-account, and closed-organization states. Browsing models must not grant assessment or authoring authority.
2. **P0.2 State transitions.** Define assignment activation/deactivation; campaign inclusion/removal/reinvitation/acceptance/finalization; account deletion/organization closure; and bulk submission/acceptance/rejection/provisioning/delivery. Specify error responses and retry behavior before frontend/backend work diverges.
3. **P0.3 Migration inventory.** Report individual/shared assessment counts, current organization references, missing/duplicate names, explicit assignments, legacy campaign entries, account references, and retained files. Identify campaign manager replacements needed for account deletion.
4. **P0.4 UX designs.** Produce the screen states in the page inventory below using the existing component system. Review creation, Team, deletion, campaign restoration/finalization, and both import approval paths before wiring them to APIs.

**Complete when:** API/state contracts, the permission matrix, migration reconciliation rules, and the affected screen designs are concrete enough for separate work packages to implement consistently.

### P1 Establish organization ownership and account reference safety

1. **P1.1 Make organization identity authoritative.** Use `assessed_organization_id` for assessment ownership and discovery. Keep creator attribution separately. Preserve the required, fixed `User.organization` relationship.
2. **P1.2 Remove creator ownership from permissions.** Refactor assessment, evidence/download, activity, results, discussion, and evaluation access paths to use current grants and roles. Campaign management supplies campaign summaries, not automatic access to another organization's assessment content.
3. **P1.3 Prepare account deletion.** Inventory and adapt references from assessments, evidence uploaders, campaign acceptance, invitations, assignments, editing sessions, and model authorship. Preserve historical identity snapshots or immutable numeric attribution without requiring the deleted login account to exist. Preserve closed invitations' former recipient identity; do not turn them into unbound email invitations that a replacement account could claim. Do not replace historical authors with a shared user or a new account with the same email.
4. **P1.4 Replace obsolete database constraints.** Add explicit assignment-mode state and prepare normalized direct-assessment name uniqueness. Enforce required names/uniqueness only after the P2 legacy backfill is valid. Remove the per-user/per-model draft uniqueness rule and campaign constraints that make the accepting user the assessment owner. Retain one live campaign assessment per target organization.
5. **P1.5 Add organization closure state.** Retain organization identity/data while blocking its normal access and excluding it from selectable organization directories. Keep closure separate from campaign exclusion.
6. **P1.6 Split browsing from assessment access.** Update backend request gates and frontend authentication guards so platform-approved users awaiting organization approval can browse permitted model pages and account settings. Keep all assessment routes, evidence, team data, and writes blocked until organization access is active.

Primary backend surfaces: [Assessment](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/models/Assessment.java), [AssessmentAccess](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/AssessmentAccess.java), [AssessmentService](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentService.java), [Evidence](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/models/Evidence.java), [JwtAuthFilter](../../backend/src/main/java/com/master_thesis/maturity_assessment/config/JwtAuthFilter.java), and new versioned database migrations.

**Complete when:** creator identity grants no ownership authority, organization work survives deletion of a contributing account, and the approval interval exposes models/account settings without exposing assessment data.

### P2 Unify assessment creation and discovery

1. **P2.1 One creation service.** Require an active organization admin, active model version, required unique name, and a fresh assessment instance. Multiple named assessments of the same model/version must coexist.
2. **P2.2 One editing workflow.** Use the existing shared assessment engine for all organization work: exact assessment IDs, practice leases, revision checks, practice-scoped saves, evidence retention, admin submission, and returned corrections. Retire individual save/submit/delete authority and conversion-to-shared behavior after migration.
3. **P2.3 Creation UI.** Replace “Just me / My team” with organization assessment creation. Show the organization, active model/version, name, and any existing metadata/profile controls. Keep the primary organization entry point; any Dashboard/catalog shortcuts invoke the same organization-scoped operation.
4. **P2.4 Discovery and navigation.** Update Dashboard, assessment lists/history, model start actions, and organization summaries. Remove personal/team ownership distinctions. Non-admin members can open accessible assessments but cannot start them. Preserve exact assessment IDs in bookmarked and redirected URLs.
5. **P2.5 Data conversion.** Convert legacy direct individual assessments to organization-owned work without changing answers, evidence, status, model/version, reference dates, profile snapshots, scores, evaluation feedback, or audit actors. Preserve existing shared assessed-organization IDs. Reconcile inconsistent references instead of guessing.

Primary frontend surfaces: [NewAssessmentDialog](../../frontend/src/app/dashboard/components/NewAssessmentDialog.tsx), [StartTeamAssessmentDialog](../../frontend/src/app/organization/components/StartTeamAssessmentDialog.tsx), [useModelAssessmentStart](../../frontend/src/app/maturity-models/useModelAssessmentStart.ts), Dashboard hooks, assessment setup, [AssessmentFlow](../../frontend/src/app/assessment/AssessmentFlow.tsx), assessment routes, and API types.

**Complete when:** every entry point creates organization-owned work, only organization admins can initiate it, name conflicts are enforced server-side, and no active individual-ownership or conversion path remains.

### P3 Make assignments optional and show actual contributions

1. **P3.1 Explicit mode.** Add assessment-level assignment activation/deactivation endpoints or equivalent revision-checked settings. The absence of assignment rows must not implicitly determine the mode: disabled means everyone eligible; enabled with zero assignees means nobody can edit.
2. **P3.2 Server enforcement.** Apply the mode consistently to lease acquisition/renewal, answer saves, evidence changes, module prerequisites, and corrections. On activation, fence existing editing sessions before the empty assignment set takes effect. Assignment changes invalidate affected sessions; saved content remains.
3. **P3.3 Client permissions.** Replace unconditional reliance on `assignedModuleIds` with capabilities that distinguish unrestricted editing from explicit module eligibility. Update navigation, next-practice selection, read-only cues, autosave, and the occupied-practice experience.
4. **P3.4 Contribution summaries.** Record/project saved respondent changes by assessment, module, and immutable contributor identity. Include answers, justifications, and evidence; exclude viewing, lease heartbeats, and evaluator-only actions. Aggregate efficiently rather than loading full audit history on every collaboration refresh.
5. **P3.5 Historical backfill.** Use reliable existing activity and answer/evidence attribution. Preserve deleted contributors' display snapshots. Where historical activity does not establish an author, show that attribution is unavailable rather than equating assignments with contributions.
6. **P3.6 Team redesign.** Default to a module contribution table with progress, contributors, and current editing status. Provide an admin-only “Enable module assignments” control with an explanation that activation starts empty and stops editing until assignment. In enabled mode, provide assignee management, unassigned states, and a clear disable action. Historical contributors and current assignees are different columns/concepts.

Primary surfaces: [SharedAssessmentService](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentService.java), [SharedContracts](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/SharedContracts.java), [AssessmentAuditService](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentAuditService.java), [AssessmentTeamTab](../../frontend/src/app/assessment/AssessmentTeamTab.tsx), [assessmentTeam](../../frontend/src/app/assessment/assessmentTeam.ts), [useSharedAssessment](../../frontend/src/app/assessment/useSharedAssessment.ts), and assessment workspace/navigation helpers.

**Complete when:** default assessments can be edited without any assignment setup, activation produces the agreed strict behavior, stale sessions cannot bypass restrictions, and Team reports real saved contributions in both modes.

### P4 Preserve fixed affiliation and implement safe deletion

1. **P4.1 Retain member access controls.** Organization admins approve, deny, revoke, restore, promote, and demote within their own organization. Preserve the last-active-admin protection for demotion/revocation. Account deletion remains a platform-admin operation.
2. **P4.2 Deletion impact preview.** Return the account/organization impact and campaigns requiring replacement managers before execution. If deleting the final organization admin, explicitly list the remaining accounts that will also be deleted, retained organization data, and preserved campaign results.
3. **P4.3 Confirmed transactional deletion.** Recheck current authority, administrator counts, the affected account set, and replacement-manager eligibility under organization/account locks. Reject stale confirmation when the impact changes. Apply campaign manager replacements before deleting accounts.
4. **P4.4 Close the organization.** On confirmed final-admin deletion, hide/close the organization, delete its remaining accounts across approved/pending/rejected states, invalidate tokens and editing sessions, and retain its assessment/evidence/result records. Distinguish this explicit deletion from ordinary retained registration rejection. Validate the entire deletion set against existing platform safeguards, including self-deletion restrictions and replacement managers who would themselves be deleted.
5. **P4.5 Reuse email safely.** Close old personal invitations and grants, remove active assignments/sessions, and preserve historical attribution. Registration with the freed email produces a new account ID and normal organization/platform approvals. Old tokens, accepted invitations, and links must not grant the new account access.
6. **P4.6 Closed-organization presentation.** Keep historical organization identity in authorized campaign results, marked as deleted/closed. Do not expose retained assessment content to unrelated users or former account identities.

Primary surfaces: [OrganizationService](../../backend/src/main/java/com/master_thesis/maturity_assessment/organizations/OrganizationService.java), organization authorization/contracts, [AdminController](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/controllers/AdminController.java), [AccountIdentityLock](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountIdentityLock.java), organization People/member controls, and Admin Users deletion dialogs.

**Complete when:** platform admins can safely delete a contributing account, confirmed final-admin deletion performs the full closure policy, organization admins cannot delete accounts, and a reused email gains no previous identity or access.

### P5 Make campaigns organization only and retain removed work

Implemented in source with V72; see [05’s verified checklist and handoff](organization-platform-update/05-organization-campaigns.md#verified-implementation-and-handoff--11-december-2026). Application migration/deployment remain separate.

1. **P5.1 New campaign contract.** Require organization targets and remove individual target fields/mode selection from active creation and target-management APIs. Keep assessment-scoped personal collaboration invitations available inside organization work.
2. **P5.2 Persistent participation.** Track inclusion/removal independently from invitation status and assessment status. Removing an organization closes sessions and blocks all of its campaign assessment access, including independent collaboration grants to that removed assessment. Retain content and identity in the database.
3. **P5.3 Reinvite and restore.** Readding creates a fresh pending participation decision against the retained target. After an organization admin accepts, restore the same assessment ID, content, evaluation state, profile, and applicable assignment configuration. Never revive old lease tokens. Acceptance after the deadline restores the frozen draft; extension is required for draft editing. New targets without retained work can be invited after the deadline, but starting their assessment requires extension.
4. **P5.4 Consistent reporting scope.** Centralize which organizations/results are included, then apply it to target counts, progress, completion rates, averages, maturity distributions, dimensions, profile comparisons, collaborator counts, rows, charts, and exports. Closed organizations remain included unless separately removed. Do not count assigned users as actual contributors in the new default mode.
5. **P5.5 Deadline and finalization.** Keep deadline and finalization separate. Allow roster changes until finalization; retain the existing post-deadline correction behavior before finalization. Review outstanding included evaluations/corrections and resolve or explicitly record incomplete/unavailable work, including unfinished work from closed organizations. Freeze final reporting and prohibit subsequent roster changes or deadline extensions after finalization.
6. **P5.6 Reviewed cleanup.** Provide a candidate report and explicit cleanup action after finalization. Scope candidates to excluded retained campaign work, check references and unresolved issues, and delete dependent records/files only when safe. Never use cleanup to erase included closed-organization results or legacy archives.
7. **P5.7 Legacy archives.** Preserve legacy campaigns and each assessment/result separately, with organization attribution and read-only presentation. Retain IDs, lifecycle state, evidence, scores, and audit history. Implement the archival representation without active user-targeting paths; live one-assessment-per-organization constraints must not merge or discard historical entries.
8. **P5.8 Campaign UI.** Replace target mode/email inputs with organization selection. Add active/removed views, remove confirmation, reinvitation/acceptance states, finalization review, cleanup review, closed-organization labels, and archive presentation. Campaign management continues to show authorized summaries rather than full assessment content by default.

Primary surfaces: [CampaignService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignService.java), [CampaignAssignmentService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignAssignmentService.java), [CampaignRespondentService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignRespondentService.java), [CampaignPolicy](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignPolicy.java), campaign repositories/DTOs, campaign form/detail tabs, campaign stage/count helpers, and export mappers.

**Complete when:** removal blocks access and excludes all reporting consistently, reacceptance restores exactly the original work, closure preserves included results, finalization/cleanup are distinct, and legacy archives remain intact.

### P6 Add reviewed Excel member provisioning

1. **P6.1 Workbook contract and parser.** Provide a downloadable template with `name`, `email`, and `is_admin`. Validate the complete workbook, required columns, email normalization, duplicate rows, boolean values, and account/organization conflicts. Blank `is_admin` is false. Use the existing Excel parsing infrastructure, with a member-specific parser and clear row errors.
2. **P6.2 Draft and submission.** Persist a batch with its initiator, destination organization, row actions, reviewed revision, validation results, and status. Organization admins can submit only for their own organization and cannot nominate admins. Submission provides organization consent but sends no emails and creates no active accounts.
3. **P6.3 Platform review.** Add a queue where platform admins inspect the entire normalized list, new/skip actions, administrator flags where permitted, and errors. Accept or reject the entire submitted revision. Edits require validation and review of the changed list. Platform admins can upload their own lists and explicitly accept their preview.
4. **P6.4 Provision atomically.** Revalidate identities, current organization/initiator authority, and duplicate races at acceptance. Create each new account once. Apply the approval matrix above; do not bypass the receiving organization admin for platform-originated imports into existing organizations. New organization creation, initial roster creation, and at least one active admin must succeed together.
5. **P6.5 Deliver after approval.** Reuse the current account setup/credential mechanism after the accepted batch commits. Track delivery status and retry failed delivery without recreating users, changing existing users' credentials, or reapplying grants. A submitted/rejected list cannot send emails.
6. **P6.6 Organization acceptance and admin flags.** Show platform-originated pending members to the receiving organization admin. Apply requested organization-admin status only with that approval. Existing unchanged members remain skips even if their Excel flags differ; permission changes use the existing explicit member-management flow.
7. **P6.7 User-facing workflows.** Organization People gets upload/template/preview/submit/status controls. Admin Users gets direct import, destination choice, batch review/accept/reject, row errors, and delivery results. Support correction/resubmission and cancellation before acceptance. Keep “submitted,” “platform approved,” “awaiting organization approval,” and “email sent” distinct.

Primary surfaces: [AdminUserService](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AdminUserService.java), [AccountProvisioningService](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java), organization services, new batch persistence/controllers, [Admin Users](../../frontend/src/app/admin/users/page.tsx), [Organization People](../../frontend/src/app/organization/people/page.tsx), and shared import-preview components.

**Complete when:** both initiators have complete workflows, entire-list approval precedes delivery, new-organization admin requirements are enforced, existing memberships require the correct consent, and duplicate/conflicting accounts cannot be provisioned silently.

### P7 Rehearse migration and release the integrated change

1. **P7.1 Inventory and backup.** Rehearse on a disposable copy with database and evidence storage backed up. Record IDs, content/file references, statuses, model/version IDs, profile snapshots, scores, and contributor/audit identities.
2. **P7.2 Add versioned migrations.** Expand the schema first, backfill ownership/creator snapshots, names, assignment mode, contribution history where supported, organization closure fields, campaign participation/finalization/archive structures, safe account references, and bulk-list persistence, then validate and enforce the final constraints. The backfill precedes required-name and uniqueness enforcement. Do not edit historical migrations or replay historical reset migrations.
3. **P7.3 Compare before and after.** Check all retained assessment/campaign/evidence/audit identities and values. Confirm duplicate legacy organization campaign results remain separate; existing configured assignments remain enabled; formerly individual work defaults to open collaboration.
4. **P7.4 Release compatible services and clients together.** Stop old creation/deletion writers during cutover. Deploy the matching APIs and frontend, redirect preserved bookmarks, and retire individual save/submit/conversion/targeting contracts after the integrated checks pass. Remove the shared/individual runtime distinction once all live data and callers use the unified engine.
5. **P7.5 Update product documentation.** Update schema, core features, registration/approval, organization management, shared assessment, campaign workflow, account deletion, bulk template, API contracts, and release instructions. Mark the older plan rules that this specification replaces, while preserving historical implementation records.
6. **P7.6 Separate cleanup from rollout.** Campaign data cleanup remains a later explicit reviewed action. Do not combine irreversible excluded-data deletion with the ownership migration. Define rollback to a compatible application version or restore the paired database/file backup; the old creator-ownership application must not run against newly mutable ownership semantics.

**Complete when:** the migration rehearsal preserves the agreed data, the permission/lifecycle checks below pass, all affected frontend flows have been reviewed, and the release/restore procedure is reproducible.

## Frontend page and design inventory

Routes below omit the configured `/filipevm` application prefix. Aliases and curator portals should reuse the same behavior and preserve exact assessment identity.

| Page or surface | Required behavior and design changes | Phase |
| --- | --- | --- |
| `/dashboard` | Organization-owned assessment discovery; admin-only creation; remove “Just me / My team”; update requests, contributor counts, and pending-approval state. | P1–P3, P5 |
| `/assessments` | Audit list/redirect behavior; remove personal ownership filters; preserve exact links and organization context. | P2 |
| `/assessment/setup` | Replace personal draft-selection creation with organization-scoped named creation or redirect to the unified entry point. | P2 |
| `/maturity-models`, `/maturity-models/[id]`, version pages | Allow approved users awaiting organization approval to browse permitted models; admin-only start actions; new work uses the active version. Existing inactive-version work remains readable through its assessment. | P1, P2 |
| `/organization` | Unified assessment summaries/start action, accepted campaign decisions, consistent contributor counts, and bulk-list status where useful. | P2, P3, P5, P6 |
| `/organization/people` | Retain access management; add Excel template/upload/preview/submission/status and platform-originated member approvals. Distinguish access removal from account deletion. | P4, P6 |
| `/organization/details`, `/organization/history` | Retain organization administration; update ownership labels and historical assessment visibility. Closed organizations leave normal navigation. | P2, P4 |
| `/organization/assessments/[id]` | Preserve legacy redirects to the exact assessment; enforce new access and campaign-removal checks. | P2, P5 |
| `/assessment` overview | Remove individual/shared conversion choices; organization ownership; correct management/submission capabilities; hide assignment cues when disabled. | P2, P3 |
| `/assessment` Team tab | Default contribution table; admin-only assignment switch; empty strict-mode setup; assignee controls only when enabled; retain former contributors. | P3 |
| Module/practice assessment pages | Default editing without assignment setup; strict eligibility when enabled; leases, autosave recovery, prerequisites, navigation, and access-loss states. | P2–P5 |
| Assessment Results, Discussion, Logs, evidence, and exports | Preserve scores/audit attribution after account deletion; enforce closed/removal access; remove individual ownership language. | P1–P5 |
| `/campaigns`, `/campaigns/new` | Organization-only creation, archive indicators, finalization/deadline state, organization-oriented summary labels. | P5 |
| `/campaigns/[id]` overview/organizations/settings | Add/remove/reinvite flows, fresh acceptance, retained-work explanation, closed-organization status, finalization and separate cleanup review. | P5 |
| Campaign Results and export | Match included organizations across every chart/count/export; preserve closed-organization results and separate legacy archived entries. | P5 |
| `/admin/users` | Safe delete impact/confirmation, last-admin account sweep, replacement campaign managers, direct Excel import and submitted-list approval queue. | P4, P6 |
| `/admin`, `/admin/assessments` | Update relevant counts, ownership columns, deleted creator presentation, and links to pending member-list review. | P1, P4, P6 |
| `/evaluate`, `/evaluate/[id]`, curator equivalents | Organization-owned identities, correct excluded/finalized/archive handling, preserved feedback, and independent evaluator permissions. | P1, P2, P5 |
| `/register`, `/login`, account settings and approval status | Fixed organization selection; model-browsing access during organization approval; clear revoked/pending states; newly registered reused emails follow normal setup. | P1, P4 |
| Shared navigation, tours, messages, API clients, assistant context | Remove personal/shared terminology and assignment-only instructions where obsolete; update badges, capabilities, help targets, and both English/Portuguese messages. | All |

Design review should cover desktop/mobile layouts, keyboard/focus behavior in dialogs, long organization/person names, empty states, row errors, loading/failure/retry, and unsaved content after access changes. Reuse existing components and visual conventions; a wider visual redesign is outside this change.

## Verification and release acceptance

| Area | Required checks |
| --- | --- |
| Ownership | Multiple named assessments of one model/version coexist. Direct names conflict case-insensitively on create/rename, including concurrent requests. Campaign names are exempt. Non-admin start requests fail. |
| Migration | IDs, answers, evidence files, lifecycle/status, versions, scores, feedback, and audit actors survive. No user or organization is inferred from a reused email. Separate legacy campaign results remain separate. |
| Default collaboration | Host members and accepted external collaborators can edit without assignment rows. Readers without accepted access cannot. Admin submission and evaluator authority remain separate from editing. |
| Strict assignments | Activation starts empty and closes old sessions; no assignees means no editing. Concurrent reassignment/revocation and stale saves cannot bypass restrictions. Disabling restores eligible editing without losing content. |
| Team history | Only saved respondent changes count; opening/heartbeating does not. Removed/deleted contributors remain attributable without acquiring current permissions. |
| Approval interval | Platform-approved, organization-pending users can browse models and manage accounts, but exact assessment IDs, evidence/downloads, collaboration acceptance/data, and writes remain blocked. |
| Deletion | Organization admins cannot delete accounts. Demoting/revoking the final active admin fails. Confirmed final-admin deletion closes the organization and deletes the reviewed account set, preserving organization work and included campaign results. |
| Account references | Campaign manager replacement, evidence uploader attribution, accepted invitations, historical recipients, model authorship, and session/token cleanup all survive the account deletion transaction correctly. |
| Email reuse | A new account with the same email gets a fresh ID and no old grants, assignments, tokens, invitation acceptance, or authorship. Ordinary registration rejection still reserves its email; explicit closure releases emails across every account state in the deletion set. |
| Campaign removal | Removed targets disappear from included counts/results/exports and cannot access retained assessment content through alternate routes or external grants. Included closed organizations still contribute their retained results. |
| Restoration/finalization | Readdition requires fresh acceptance and restores the original ID/state. Expired drafts stay frozen. Finalization blocks roster/writes and produces consistent final results. Cleanup is reviewed separately and preserves included/archived records. |
| Bulk approval | Organization-admin submission alone sends no emails. Platform approval accepts the full reviewed revision. New organization + initial roster + admin provision atomically. Platform-originated additions to existing organizations still require organization consent. |
| Bulk conflicts/retries | Invalid/cross-organization/duplicate identities block submission or approval as specified. Existing unchanged members are skips. Org-admin `is_admin=true` fails. Approval retries and email retries do not duplicate accounts, modify existing credentials, or bypass approvals. |
| Integrated frontend | Exercise admin/member/external collaborator/evaluator/platform-admin journeys, direct bookmarks, archived campaigns, access loss during editing, both import paths, English/Portuguese text, and narrow layouts. |

Extend the existing organization, shared-assessment, campaign, identity, migration, frontend unit, and browser suites with these behavioral checks. Use disposable PostgreSQL fixtures for migrations and concurrency. Run the existing frontend message checks, typecheck, unit tests, and relevant browser tests; run the corresponding backend unit/integration/migration suites. These are implementation acceptance requirements, not tests performed by preparing this plan.

## Current implementation dependencies

These existing behaviors determine the implementation order:

- [V61](../../backend/src/main/resources/db/migration/V61__organizations_and_membership.sql) already enforces required fixed affiliation. Preserve that invariant rather than introducing account transfers.
- [V62](../../backend/src/main/resources/db/migration/V62__shared_assessments.sql) already stores assessed-organization identity, but the shared flag and user ownership still select different behavior. Reuse its editing engine while removing ownership-based branches.
- [V43](../../backend/src/main/resources/db/migration/V43__campaign_user_accounts.sql) includes per-user draft uniqueness and campaign participant/user constraints that need replacement in a new migration. Its historical reset must not be replayed.
- [AssessmentAccess](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/AssessmentAccess.java) and [AssessmentFlow](../../frontend/src/app/assessment/AssessmentFlow.tsx) both gate shared edits on explicit assignments. P3 must change both; changing the Team display alone cannot enable default editing.
- [AdminController](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/controllers/AdminController.java) currently deletes a user's assessments and blocks deletion for campaign participants. P1 must remove creator ownership/deletion dependencies before P4 enables the new deletion flow.
- [CampaignService](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignService.java) currently aggregates campaign assessment/dimension rows without the new removal scope. P5 must update all query sources and exports, not just hide removed organizations in the table.
- [AccountProvisioningService](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java) currently issues credentials through the single-account flow. P6 must stage review separately and prevent that delivery path from running on an unapproved batch.
- [V66](../../backend/src/main/resources/db/migration/V66__retained_account_rejection.sql) prevents deletion of rejected accounts and detachment of known invitation recipients. New migrations must support the explicit all-account closure policy while retaining ordinary rejection behavior and preventing old invitations from becoming claimable by a new account.

The earlier [organization](organizations-and-membership.md), [shared assessment](shared-assessments.md), and [campaign](campaign-assignments-and-reporting.md) plans remain historical context. The product rules above replace their individual-assessment, mandatory-assignment, campaign-targeting, and final-admin-deletion rules where they differ.
