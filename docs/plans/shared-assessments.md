# Shared assessments plan

> Current-rule note (11 December 2026): personal creation/ownership, draft reset/conversion and dual save behavior in this historical plan are superseded by [organization workflow plan 02](organization-platform-update/02-assessment-workflow.md). Its recorded historical migration/test evidence is unchanged. Remaining campaign policy work belongs to plan 05.

Status: standalone scope implemented under the accepted
[execution contract](shared-assessments-execution.md). Product rules below were
agreed through the interview of 22 November 2026. The 25 November standalone scope
deferred new campaign capabilities to their owning plan; those capabilities were
subsequently delivered in the [campaign execution record](campaign-assignments-and-reporting-execution.md).
Both modes now use the shared Dashboard/standard assessment flow. Deployment and
application-database migration are separate release activities.

A collaborative assessment has one shared response set, with modules assigned to contributors and exclusive editing within each practice. Organization administrators manage and submit it. Both a directly created assessment and an organization campaign use this collaboration capability. [Organizations and membership](organizations-and-membership.md) supplies account authorization; [campaign assignments and reporting](campaign-assignments-and-reporting.md) supplies assignment, visibility and deadline policy.

## Agreed collaboration model

- One assessment has one response/evidence set and one lifecycle, rather than personal responses later reconciled.
- The assignment unit is a module, including its practices, questions and practice evidence.
- A module can have several assignees. Only its assignees may edit its content.
- Organization administrators must also be assignees before editing a module. They may assign themselves.
- Each user edits one practice at a time. A practice has one active editor; a second assignee receives a visual occupied-practice cue and is prevented from opening its editing view.
- Different assignees can edit different practices in the same module concurrently.
- Only administrators of the assessed organization may start collaborative work, manage collaborators, assign modules and submit/resubmit. A non-admin cannot receive delegated assessment management.
- Final submission covers the whole assessment and uses existing model completeness/evidence checks. No module sign-off is required.

Organization-wide read access and explicit external invitations are independent of module editing authority. All account approvals and organization data-access gates apply before these permissions.

## Agreed permissions

| Action | Assessed organization administrator | Module assignee | Other authorized reader |
| --- | --- | --- | --- |
| Read answers, evidence and results | Yes | Yes | Yes |
| Start collaborative work | Yes | Only if also an organization administrator | No |
| Manage invitations and module assignments | Yes | Only if also an organization administrator | No |
| Edit module answers and practice evidence | Only when assigned to the module and holding the practice edit session | Only when holding the practice edit session | No |
| Submit or resubmit the whole assessment | Yes | Only if also an organization administrator | No |

An external organization administrator is not an administrator of the assessed organization. Campaign ownership is also not assessment management. Platform reviewer permissions remain separate.

## Agreed initiation paths

### Create collaborative work directly

An authorized organization administrator starts an assessment for their organization using an exact model version, invites collaborators and assigns modules. They can invite individuals or another organization. Several collaborators may receive the same module.

**Conversion is supported:** an organization administrator may convert an existing unsubmitted standalone individual draft from their organization into collaborative work, retaining its ID, answers and evidence. Module assignments are then established. Campaign assessments retain their campaign's fixed mode, and submitted assessments are not eligible for this conversion.

### Start through a campaign

An administrator of an invited organization accepts its campaign invitation, initiating that organization's fresh shared assessment. The campaign creator does not administer another organization's assessment. The organization administrators then manage collaborators and modules using the same permissions and editing experience as direct creation.

Campaign mode, organization identity and assignment ID must locate the exact assessment; opening it must not select some other draft merely because its user/model match.

## Agreed read access and invitations

Authorized members can read their organization's assessments, answers, evidence and results. Authorization requires platform approval and active organization data access.

For an assessment of Organization A, inviting Organization B requires one of B's administrators to accept. Acceptance grants assessment-scoped read access to all authorized members of B. A's administrators select external module assignees and retain management. B's members receive no access to A's other assessments through this invitation.

Direct individual external invitations also provide assessment-scoped access. An account's affiliation remains fixed. Revoking its own organization data access blocks all assessment/data access, including external invitations, until restored.

Campaign ownership grants progress and final results across participating organizations, without answers or evidence. Any broader access requires a separate valid grant.

## Required dashboard and assessment flow integration

Confirmed by the user after testing the organization foundation: authorized members
must discover and open organization assessments through the usual **Dashboard** and
standard assessment flow. The separate organization assessment list/viewer is a
temporary implementation, not the intended final experience.

- Extend the existing dashboard to include personal work and assessments readable
  through organization membership or accepted collaboration grants. Show each exact
  assessment once when several grants overlap, with organization/campaign context
  and the user's available actions. Preserve existing personal assessment discovery.
- Open the exact assessment in the standard `/assessment` flow, retaining its ID,
  model version and campaign/assignment context. Never resolve another person's work
  through a current-user/model draft lookup, create a replacement draft on read, or
  implicitly convert an individual assessment into shared work.
- The same flow supports readers, module assignees and host organization
  administrators. Readers can inspect answers, evidence, results and activity;
  editing still requires assignment and an exclusive practice lease on shared work.
  Administrator management/submission authority remains separate from module editing.
  Legacy individual assessments retain their existing owner-only write authority.
- Remove the temporary assessment listing from `/organization` and retire
  `/organization/assessments/[id]` as a separate viewer once this integration ships.
  Keep `/organization` for organization/member/invitation administration. Redirect
  existing viewer bookmarks to the same assessment in the standard flow, preserving
  authorization and identity; unauthorized links must still be denied.
- This replacement is required for completion of this shared-assessments plan. Do
  not postpone the cleanup until all campaign reporting work is finished. Campaign
  integration must reuse this dashboard and flow as its dependencies become ready.

## Agreed practice editing experience

Opening a practice for editing must acquire its exclusive editing session before enabling answer or evidence changes. Show occupied practices and identify the current editor. Other assignees cannot enter the same practice's editing view; authorized read access remains separate.

A user leaves and saves the current practice before editing another. Module assignment changes, account revocation, lifecycle changes and deadline expiry must invalidate any editing authority they remove. Organization administrator privileges cannot bypass a practice lock.

The server must preserve concurrent work in different practices, including shared practice evidence. Full-assessment save snapshots cannot be allowed to remove or replace another practice's content.

## Agreed submission and review behavior

Only organization administrators submit or resubmit the whole assessment, with existing completeness and evidence checks and no module sign-off. Submission operates on the latest saved content; it cannot use its payload to edit modules the administrator is not assigned to.

If someone is still editing, warn the submitting administrator but allow submission of the latest saved content. Submission closes active editing sessions and rejects delayed saves. Editors must be told that unsaved work was not included; the application must not mark it saved.

Reuse the existing `DRAFT`, `PENDING_REVIEW`, `CHANGES_REQUESTED` and `COMPLETED` workflow. Automatic models complete on submission; manual models enter review. Returned work uses the same assessment, existing correction restrictions and module editing permissions.

Campaign expiry makes unsubmitted drafts read-only and blocks initial submission until the creator extends the deadline. Authorized reading/downloads and evaluator work continue. Returned assessments may be corrected and resubmitted after expiry.

## Proposed implementation defaults

| Area | Proposed behavior |
| --- | --- |
| Assessed subject | A shared assessment has a stable assessed-organization reference, distinct from creator and collaborators. Direct creation uses the administrator's own organization. |
| Module setup | New collaborative work starts with explicit module assignments. Unassigned modules remain readable but not editable; administrators can assign themselves or other eligible users. |
| Global context and profiling | Organization administrators manage assessment name and context, plus profiling for standalone shared work. Campaign profiles are managed by the campaign creator and inherited. Apply revision protection and existing first-submission profiling locks; global metadata permissions do not authorize module edits. |
| Editing session implementation | Use server-managed practice leases with atomic acquisition, session tokens, heartbeat, release and expiry. Enforce one active practice editor and one active practice editing session per user. |
| Lease recovery | Use a short configurable timeout after missed heartbeats. Navigating away releases after saving; a closed/disconnected browser eventually expires. No takeover of a valid active lease in the initial scope. |
| Stale sessions | Check lease ownership and content revision on writes. Expired/revoked sessions cannot save. Keep unsaved client content available for recovery after the user reacquires access. |
| Persistence scope | Save practice-scoped answer/evidence changes; never treat omission from one practice request as deletion elsewhere. Scope branching refreshes without giving edit rights to affected unassigned content. |
| Atomic submission | Validate/freeze current persisted content and invalidate practice sessions in one transaction. Warn when editors are active and notify them after the transition. |
| Invitation withdrawal | Revoking a specific assessment grant removes that grant. Other independent valid read grants remain; module assignment alone is not an alternative read grant. Own-organization revocation still blocks everything. |
| Direct invitation acceptance | Require individual invitee acceptance before activating an external personal read grant. Existing organization-derived reading is unchanged; module editing still requires explicit assignment. |
| Discovery | Integrate organization/collaboration work into the usual dashboard and standard assessment flow, with exact identity, organization/campaign context and permitted actions. Deduplicate overlapping grants, preserve setup links, and remove the temporary organization assessment list/viewer as specified above. |
| Audit | Preserve actual actor IDs, organization/campaign context and module/practice targets. Audit invitation, reassignment, access and submission events; do not record heartbeat noise. |
| Reset and deletion | Retain existing individual behavior. Whole-assessment destructive actions on shared work need a separate contract and must not bypass module editing permissions; exclude them from the initial shared flow. |
| Notifications | Use existing invitation delivery and add clear in-app assignment, occupied-practice, submission and returned-work status. Reminder schedules and contribution analytics are outside initial scope. |

Exact lease timing, endpoint names and presentation details are implementation choices to finalize against the repository. These proposals do not change the agreed permission boundaries.

## Implementation stages

| Stage | Concrete work | Exit condition |
| --- | --- | --- |
| 1. Domain and access | Separate assessed organization, creator, read grants and module assignees. Apply organization gates to assessment, evidence, history and alternate routes. | Read and management permissions cannot be confused with module editing rights. |
| 2. Practice editing | Add atomic leases, stale-session protection, practice-scoped persistence, occupied-practice cues and save/release behavior. | Different practices save independently; one practice cannot have two editors. |
| 3. Creation and conversion | Implement organization-admin creation, standalone draft conversion, individual/organization invitations and module assignment UI. | Existing content survives conversion and organizations accept before scoped access activates. |
| 4. Lifecycle and discovery | Integrate atomic submission, active-editor warning, corrections, the usual dashboard and standard assessment flow; remove the temporary organization assessment list/viewer and redirect old viewer links. Apply campaign policy where available. | Organization readers, contributors and administrators open the exact assessment through the usual dashboard/flow with correct permissions; no separate organization viewer remains. |
| 5. Migration and verification | Backfill current owners/subjects under the organization migration, preserve IDs/history and update API documentation. | Existing individual and campaign work remains usable without bypassing new grants. |

Shared editing must not ship before server practice leases, write scoping and authorization are in place. Campaign integration depends on this foundation.

## Acceptance criteria

1. A module may have several assignees; users outside that assignment cannot edit it through any endpoint.
2. An organization administrator cannot edit an unassigned module, but may assign themselves.
3. Only host organization administrators create, manage and submit collaborative work.
4. A practice has one editor and each user edits one practice at a time; second access shows the editor and blocks the editing view.
5. Two users editing different practices preserve each other's answers/evidence, including when stale clients retry.
6. Lost, expired or revoked leases cannot save; unsaved work is not falsely reported as saved.
7. An administrator can convert an unsubmitted standalone draft in place without losing content; campaign mode and submitted assessments cannot be converted.
8. Organization collaboration invitations require receiving-admin acceptance and reveal only the invited assessment; host administrators alone assign modules.
9. Submission with active editors warns the administrator, freezes latest saved content, closes sessions and rejects late saves. No module sign-off is needed.
10. Returned work preserves assignments, accepted responses, reviewer feedback and the existing assessment ID; campaign corrections remain possible after expiry.
11. Organization access revocation blocks every assessment/data route, including external grants and evidence downloads, without erasing contributions.
12. A user can deliberately open several assessments of the same model without being redirected to the wrong draft.
13. The usual dashboard lists readable organization and collaboration assessments alongside personal work, once per exact assessment even when grants overlap. Opening one uses the standard assessment flow without creating, converting or selecting a different assessment.
14. That flow permits authorized reading of answers/evidence/results/activity while enforcing individual ownership or shared assignment/lease rules for writes. Read-only access never acquires editing or submission authority.
15. The temporary assessment list on `/organization` and separate `/organization/assessments/[id]` viewer are removed. Old viewer links redirect to the same assessment in the standard flow; organization management remains available.

Verification should exercise competing lease acquisitions, different-practice saves, stale sessions, reassignment/revocation races, submission/save races and retained practice evidence. UI checks must cover occupied practices and loss of an editing session. Also verify dashboard discovery and standard-flow opening as an owner, same-organization reader, external reader, assignee and administrator; overlapping grants, multiple same-model instances, legacy individual/campaign work, redirected bookmarks and revoked access must retain correct identity and permissions.

## Current source references

[Assessment model](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/models/Assessment.java), [assessment workflow and full-snapshot contract](../../backend/docs/api/workflows/assessments.md), [assessment service](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentService.java), [assessment editor](../../frontend/src/app/assessment/AssessmentFlow.tsx), [autosave](../../frontend/src/app/assessment/useAssessmentAutosave.ts), [audit model](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/models/AssessmentLog.java).


Campaign profile follow-up (25 November 2026): all shared submissions permit a missing profile after explicit confirmation. The server requires `acknowledgeMissingProfile`; the result retains normal maturity scoring and omits target-profile evaluation. Shared campaign profiling is inherited from the creator's campaign configuration, rather than selected by the host administrator. See [campaign profile rules](campaign-assignments-and-reporting.md#confirmed-campaign-profiles-and-optional-profiling).
