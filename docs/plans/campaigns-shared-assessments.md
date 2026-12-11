# Campaigns and shared assessments planning overview

> Superseded for active campaign product behavior by [organization platform plan 05](organization-platform-update/05-organization-campaigns.md), implemented in source with V72. Personal targeting, registration claims, old report scope and roster restrictions below are historical. The original implementation/test evidence remains unchanged.

> Current-rule note (11 December 2026): personal creation/ownership, draft reset/conversion and dual save behavior in this historical plan are superseded by [organization workflow plan 02](organization-platform-update/02-assessment-workflow.md). Its recorded historical migration/test evidence is unchanged. Remaining campaign policy work belongs to plan 05.

Status: the organization foundation, standalone shared assessments and campaign
assignments/reporting are implemented in source, including the V65 profile follow-up.
See the [organization execution record](organizations-and-membership-execution.md),
[shared execution record](shared-assessments-execution.md) and
[campaign execution record](campaign-assignments-and-reporting-execution.md).
The [consistency follow-up](major-update-consistency-review-handover.md) records
retained account rejection, token identity and documentation corrections. Source
completion does not establish application-database migration or deployment.

Organizations establish account affiliation and data access. Collaborative assessments coordinate module assignments and practice editing. Campaigns request fresh individual or organization assessments using a common model and deadline.

## Implementation plans

| Plan | Responsibility | Dependency |
| --- | --- | --- |
| [Organizations and membership](organizations-and-membership.md) | Fixed organization-bound accounts, registration, platform approval, organization access, administrator authority and existing-name migration. | Foundation for all organization data access. |
| [Shared assessments](shared-assessments.md) | Organization-admin creation/management, draft conversion, module assignments, practice locks, invitations, submission and review. | Organization authorization and identity. |
| [Campaign assignments and reporting](campaign-assignments-and-reporting.md) | Individual/shared modes, cross-organization invitations, fresh assignments, deadline rules, creator visibility and reporting. | Organization foundation; shared capability for organization mode. |

Each plan includes implementation stages, migration and acceptance criteria. Backend authorization must accompany its frontend experience; shared editing requires server locks and practice-scoped persistence before release.

## Confirmed dashboard destination and temporary UI removal

The usual Dashboard and standard assessment flow are the final destination for
personal, organization-readable and collaboration assessments. The organization
foundation's separate assessment listing/viewer was temporary and has been replaced. The
[shared-assessments plan](shared-assessments.md#required-dashboard-and-assessment-flow-integration)
delivered dashboard integration, permission-aware standard-flow access and removal
of the temporary list/viewer. The old viewer route redirects the exact assessment
ID into the standard flow.
The campaign plan reuses the same dashboard/flow with exact assignment context.
Organization administration remains on its organization page.

## Agreed account and organization rules

Every account has exactly one fixed organization from creation. Registration creates an organization, selects one and requests access, or accepts an invitation. A different organization requires a new account and a different globally unique email.

Platform administrators approve new users. Organization administrators grant data access; self-selection alone grants nothing. An accepted organization-admin invitation supplies organization approval. For a new organization, platform approval activates the founder's administrator privileges and data access.

Informative roles are free text. Members edit their own role; administrators may edit any member's role. Administrators have equal authority, including over the creator, may appoint others, and must retain at least one administrator.

Organization access revocation blocks all assessment/data access for that account, including external invitations, until restored. Fixed affiliation and contribution history remain.

## Agreed collaborative assessment rules

- One shared response/evidence set and lifecycle.
- Modules, including their practices/questions, are assigned to one or more people.
- Only module assignees edit its content; administrators must assign themselves too.
- One editor per practice and one practice per user at a time, with occupied-practice cues blocking a second editing view.
- Only administrators of the assessed organization start shared work, manage collaborators, assign modules and submit/resubmit. Non-admin management delegation is excluded.
- No module sign-off. Submission uses existing completeness/evidence checks.
- With active editors, warn the submitting administrator but allow submission of latest saved content; close sessions and reject delayed saves.
- Organization administrators may convert unsubmitted standalone individual drafts in place, preserving ID, answers and evidence. Campaign mode and submitted work cannot be converted.

Authorized members can read their organization's assessment content. External people may receive direct invitations. Inviting another organization requires its administrator's acceptance, then grants assessment-scoped reading to its authorized members. The assessed organization's administrators retain management and choose external module assignees.

## Agreed campaign rules

Campaigns may span organizations and select individual or shared organization mode at creation; no mixed mode. Individual mode retains one assessment per person. Shared mode requests exactly one assessment per participating organization.

All campaign assessments start fresh. Receiving organization administrator acceptance starts its shared assessment. Each organization's administrators manage their own work.

Campaign creators see progress and final results across participants. Campaign ownership alone grants no answers/evidence access or management rights in another organization's assessment.

At expiry, unsubmitted drafts become read-only and cannot first-submit until the creator extends the deadline. Authorized reading/downloads and evaluator work continue. Returned assessments may be corrected/resubmitted after expiry, including work returned after expiry.

## Agreed migration

Generate organizations from existing user organization names, preserving account IDs, assessments, evidence and history. All existing approved members become organization administrators with data access during migration. Pending users remain unapproved. This automatic promotion does not apply to future registrations.

Preserve current campaigns as individual-mode campaigns and their separate assessments. The detailed migration proposals address unresolved names, required references and compatibility.

## Proposed defaults and implementation readiness

The original plans retain their proposed defaults for access-status screens, invitation lifecycle, lease recovery, reporting denominators and discovery. Execution records document which defaults were accepted and the delivered endpoint/table names, lease timing and UI presentation. They distinguish implementation choices from interview-confirmed product rules.

The execution records document the delivered implementation, defaults and verification limits. Product-rule changes should update the owning plan and affected cross-plan contracts before implementation. No additional features such as mixed-mode campaigns, several department targets per organization, personal response reconciliation or real-time coediting within one practice are included.

## Continuing the interview

The user permits prompts during ongoing work. Ask one focused question when a material unresolved choice appears, record the answer in its owning plan and update affected contracts. Silence or an expired prompt is not a decision.
