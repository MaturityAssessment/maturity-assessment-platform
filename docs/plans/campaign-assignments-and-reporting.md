# Campaign assignments and reporting plan

> Superseded for active campaign product behavior by [organization platform plan 05](organization-platform-update/05-organization-campaigns.md), implemented in source with V72. Personal targeting, registration claims, old report scope and roster restrictions below are historical. The original implementation/test evidence remains unchanged.

Status: implemented under the accepted [execution contract](campaign-assignments-and-reporting-execution.md). Product rules below are agreed through the interview of 22 November 2026. The user accepted the reporting contract, implementation defaults and reuse of the existing organization/shared foundations on 25 November 2026; see the execution contract for requirements, definition of done and verification limits.

Campaigns coordinate fresh assessments against a common model version and deadline. They may span organizations and use either individual or shared organization mode. [Organizations and membership](organizations-and-membership.md) defines account approval and access; [shared assessments](shared-assessments.md) defines organization-admin management, module assignments and practice editing.

## Agreed campaign modes and identity

| Mode | Assignment target | Assessment | Respondent authority |
| --- | --- | --- | --- |
| Individual | One invited person. | One fresh assessment per person. | Retain the existing individual respondent workflow. |
| Shared organization | One participating organization. | Exactly one fresh shared assessment per organization in that campaign. | That organization's administrators manage collaborators, modules and submission. |

Choose the mode at campaign creation. A campaign cannot mix individual/shared assignments. Departments cannot receive separate shared assignments for the same organization within one campaign.

Every campaign assessment starts fresh using the campaign's exact model version. Existing drafts and completed assessments cannot be attached or reused across campaigns. Reopening the assignment resumes its assessment; it must not create a duplicate.

Account affiliation remains fixed. External collaboration does not change it, and one email still identifies one account.

## Agreed organization participation

A campaign may invite several organizations. An administrator of each receiving organization must accept before its shared assessment is initiated. The creator requests participation rather than creating another organization's collaborative work on its behalf.

After acceptance, that organization's administrators choose contributors, manage invitations, assign modules and submit/resubmit. No delegated non-admin assessment-manager role is supported. Administrators must be module assignees before editing.

A module may have several assignees. Each user edits one practice at a time, and a practice has one editor with visible occupied-practice cues. Campaigns reuse the same locks, practice-scoped persistence and active-editor submission warning as directly created collaborative work.

Campaign ownership grants no management authority over another organization's assessment. Organization-level collaboration invitations to help with an assessment remain distinct from campaign invitations to complete an organization's own assessment.

## Agreed visibility

Campaign creators can see participant progress and final results across participating organizations. Campaign ownership alone grants no access to another organization's answers or evidence and no assessment editing rights.

Authorized organization members can read their own organization's assessment content. Explicit individual or accepted organization collaboration invitations may supply additional assessment-scoped access. Any broader campaign-creator access must come from such an independent grant, not campaign ownership.

All data access requires platform approval and active access in the account's own organization. Revoking that organization access blocks campaign data and external assessments too. Campaign membership cannot bypass it.

## Agreed deadline and lifecycle behavior

| Assessment state or action | After campaign expiry |
| --- | --- |
| Unsubmitted draft | Read-only; initial submission is blocked. |
| Authorized reading and evidence download | Continue. |
| Evaluator review | Continues. |
| Returned work in `CHANGES_REQUESTED` | Corrections and resubmission remain permitted. |
| Deadline extension by campaign creator | Reopens the same unsubmitted drafts for editing and first submission. |

Returned work can be corrected even when an evaluator returns it after the deadline. No separate late-correction cutoff has been agreed. Existing answer completeness, evidence and correction rules still apply. Missing profiles require confirmation and never prevent a confirmed submission.

At expiry, close practice edit sessions on unsubmitted drafts and reject late saves. After an extension, users acquire new editing sessions; do not reactivate stale leases. Returned work follows its editable-state exception.

For shared work, only organization administrators submit/resubmit, with no module sign-off. If editors are active, warn the submitting administrator and permit submission of latest saved content, closing editing sessions and rejecting delayed saves.

Use operation- and lifecycle-aware authorization across campaign and standalone routes. The current blanket expired-campaign denial must not block permitted reading/review/correction or allow expiry restrictions to be bypassed through another endpoint.

## User journeys

### Campaign creator

Select the exact model version, deadline and mode. Select individual invitees or organizations and preview the assignments before invitations. Track responses, progress and final results. Extend the deadline when appropriate. Other organizations retain control of their shared assessment staffing and content.

### Organization administrator

Receive and accept the organization campaign invitation, creating the organization's fresh assessment. Complete shared context, select collaborators, assign modules and coordinate work. The campaign creator selects or creates the campaign target profile; all assignments inherit it. Submit after existing completeness/evidence checks. Handle any returned corrections on the same assessment.

### Contributor

Discover the exact assignment, open assigned modules and acquire a practice editing session. Save and leave one practice before editing another. See shared lifecycle state and reviewer feedback under the assessment's read permissions.

An email-only invitation cannot provision an organization-free account. Registration must associate the recipient with an organization; an organization-admin invitation and platform approval/data gates apply according to the organization plan. A campaign invitation is not automatically an organization membership invitation.

## Reporting contract

Each assessment contributes once, irrespective of how many people collaborate. Shared mode therefore gives one assessment result per organization. Individual mode retains one result per assessment/person. Do not weight a shared result by employee count.

| Measure | Definition |
| --- | --- |
| Requested assignments | Issued individual targets or organization targets, including pending, declined, account-rejected and unstarted targets. |
| Participating organizations | Organization targets with accepted invitations in shared mode. |
| Invited people and active collaborators | Separate unique-person counts; do not substitute them for assignment totals. |
| Submitted assessments | Unique assessments currently in `PENDING_REVIEW` or `COMPLETED`. |
| Returned assessments | Separate `CHANGES_REQUESTED` count; not counted as currently submitted. |
| Completed assessments | Unique assessments in `COMPLETED`. |
| Completion rate | Completed assignments divided by requested assignments, with the denominator displayed. |
| Campaign result summary | Aggregate usable final assessment results once each; expose the included-result count and preserve unavailable/withheld states rather than substituting zero. |

Progress and final-result DTOs/exports must not include raw answers, justifications, profiling answers, evidence or response-bearing audit records for a campaign creator relying only on ownership. Do not return full assessment payloads and hide fields only in the UI.

Organization rollups of individual-mode results, weighted organization comparisons and person-level contribution analytics are outside the initial reporting scope. Assignment withdrawal/denominator changes require an explicit policy before adding that feature.

## Implementation defaults

| Area | Behavior |
| --- | --- |
| Campaign management | Preserve creator-only campaign management for approved users with active organization access. Campaign coordination itself does not confer organization administrator powers. |
| Fixed configuration | Model version and mode are fixed once the campaign is created. Support deadline extension; defer shortening a running deadline and mode conversion. |
| New targets | Allow new requests before expiry. Do not create fresh assignments after expiry without an extension. |
| Staffing changes | Host organization administrators may update collaborators/module assignments while work is editable, including returned corrections after expiry. Revoke obsolete edit sessions and preserve content. |
| External overlap | Permit a person to contribute to another organization's assessment through a valid invitation and module assignment. Preserve one shared target per assessed organization. |
| Invitation states | Track pending, accepted, declined and revoked/expired requests independently of assessment lifecycle. Organization acceptance and assessment creation must be idempotent. |
| Identity constraints | Enforce unique campaign/user assignment in individual mode, unique campaign/organization assignment in shared mode, and one assessment per assignment. |
| Discovery | Surface assessment assignments in the usual Dashboard and open them through the standard assessment flow established by the shared-assessments plan. Preserve exact assessment/assignment/campaign identity through registration/setup, deduplicate overlapping grants, and show organization administrators requests awaiting acceptance. Do not retain or recreate the temporary organization assessment viewer. |
| Notifications | Retain invitation emails and show acceptance, deadline extension, submitted/returned and completed state in the UI. Automated reminders are outside initial scope. |
| Destructive actions | Retain existing restrictions on deleting campaigns with assessments. Do not add post-start assignment withdrawal or assessment reassignment in the initial flow. |
| Evaluators | Preserve the existing platform curator/admin review workflow; campaign ownership or organization administration does not confer evaluator authority. |

The user accepted these implementation defaults on 25 November 2026. They preserve the agreed access boundaries and deadline behavior.

## Implementation stages

| Stage | Concrete work | Exit condition |
| --- | --- | --- |
| 1. Assignment model | Separate people from requested assessments; add campaign mode, organization targets and uniqueness constraints. | Mode determines target identity and duplicate opens cannot create extra assessments. |
| 2. Invitation and launch | Build mode-specific creation/preview, organization acceptance and fresh-assessment initiation; preserve account setup destinations. | Organization administrators initiate and manage their own work without account/data gate bypasses. |
| 3. Shared integration | Reuse module assignments, practice leases, external collaboration and administrator submission. | Campaign grouping does not create a second collaboration engine. |
| 4. Deadlines and visibility | Apply state-aware expiry, extension, corrections and creator-only summary permissions across APIs/downloads. | Expired drafts freeze while valid reading and returned work remain usable. |
| 5. Reporting and migration | Update progress/results/export contracts, migrate existing campaigns to individual mode and document compatibility. | Counts use assessment/assignment identity and preserve current records and links. |

Implement the organization authorization and shared assessment foundations before enabling shared campaign participation.

## Migration

Preserve existing campaign, participant, assessment and evidence IDs/history. Migrate current campaigns to individual mode, representing each existing membership as an individual assignment, including unstarted memberships. Do not merge assessments because their users share an organization.

Apply the organization migration: create organizations from stored names, link accounts, and give existing approved members organization administrator privileges and data access. Pending users remain unapproved. Reconcile missing organization information before enforcing required references.

Preserve invitation destinations or provide compatible redirects to exact assignments. Existing email matching must not move an account to another organization. Update participant-based DTOs, dashboards, results and exports together.

## Acceptance criteria

1. Campaign creation chooses individual or shared organization mode; mixed-mode assignments are rejected.
2. Shared mode requests exactly one fresh assessment per organization; individual mode retains one per person.
3. Organization acceptance is administrator-only and atomically initiates one assessment; pending/declined invitations create no access grant.
4. Existing drafts/completed work cannot be attached, and retries/open/resume never duplicate an assessment.
5. The campaign creator sees progress/final results without gaining another organization's answers/evidence or management rights.
6. Shared work enforces module assignments, practice editing locks and organization-admin-only management/submission.
7. At expiry, unsubmitted drafts become read-only and cannot first-submit; extension reopens the same drafts.
8. Reading/downloads and review continue after expiry; returned work can be corrected/resubmitted, including when returned after expiry.
9. Revoked organization access blocks all campaign/assessment data through every route without erasing history.
10. Six contributors in two organization assignments count as six people and two assessments, with at most two final result contributions.
11. Progress, final results and exports use consistent counts and do not expose raw responses/evidence through summary grants.
12. Existing individual campaigns and account setup links survive migration without combining or discarding work.
13. Individual and organization campaign assignments integrate with the usual dashboard and standard assessment flow. Opening preserves the exact assignment/assessment and permission context; campaign summary visibility alone never exposes answers/evidence. Campaign work does not introduce a separate organization assessment viewer.

Verification should cover both modes, concurrent organization acceptance, creator-versus-collaborator access, expiry/extension across lifecycle states, late corrections and representative existing campaigns.

## Current source references

[Campaign workflow](../../backend/docs/api/workflows/campaigns.md), [campaign entity](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/models/Campaign.java), [participant entity](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/models/CampaignParticipant.java), [respondent service](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/services/CampaignRespondentService.java), [results contract](../../backend/src/main/java/com/master_thesis/maturity_assessment/campaigns/dto/CampaignResultsResponse.java), [campaign UI](../../frontend/src/app/curator/campaigns/CampaignsPanel.tsx).


## Confirmed campaign profiles and optional profiling

Confirmed on 25 November 2026: the campaign creator may select a profile from the pinned model version or create a campaign-specific profile with dimension/module targets and an optional expected maturity level. The selected definition belongs to the campaign and is copied to every existing draft and new assignment in both modes. Respondents do not answer campaign profiling questions or override the inherited profile. Campaign-specific definitions do not modify the model version.

Implementation default: the creator may change or clear the profile until the first campaign assessment submission; subsequent edits are blocked to preserve submitted results. Profile changes use revision protection and serialize against launch/submission. Completed results and historical IDs remain intact.

For every assessment type, a missing profile—including unfinished profiling or an explicit no-profile outcome—requires an explicit submission confirmation. Confirmed submission produces its normal maturity result without profile evaluation. Required answers, evidence, deadline and correction rules remain enforced. Existing standalone profile selection remains editable only before first submission.

See the [execution follow-up](campaign-assignments-and-reporting-execution.md#campaign-profile-follow-up) for requirements and verification.


## Retained rejection and recipient identity

Platform administrators may reject pending registrations regardless of issued
campaign requests. Retained rejected accounts reserve their email and account ID;
requests remain in the reporting denominator, with a concealed **Rejected account**
target and permanently closed personal invitation. Organization targets remain
available to other administrators. Re-registration, invitation reissue and deadline
extension cannot transfer or reopen the rejected person's historical requests.
See the [validated consistency follow-up](major-update-consistency-review-handover.md).
