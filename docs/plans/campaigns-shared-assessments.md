# Campaigns and shared assessments planning overview

Status: product specifications developed through the interview of 22 November
2026. The organization foundation and accepted standalone shared-assessment scope
are implemented; new campaign capabilities remain a specification draft. See the
[shared execution contract](shared-assessments-execution.md) for requirements,
definition of done, verification and the accepted campaign dependency boundary.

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
foundation's separate assessment listing/viewer is temporary. The
[shared-assessments plan](shared-assessments.md#required-dashboard-and-assessment-flow-integration)
owns dashboard integration, permission-aware standard-flow access, removal of the
temporary list/viewer and redirects preserving existing assessment links. This is
required for that plan's completion; it does not wait for all campaign reporting.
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

Each plan contains a short implementation-default table covering routine decisions such as access-status screens, invitation lifecycle, lease recovery, reporting denominators and discovery. These are proposals, not interview confirmations. Exact endpoint/table names, lease timing and UI presentation are finalized during implementation design without changing the agreed permissions.

The work is ready for detailed task breakdown against these drafts. Product-rule changes should update the owning plan and affected cross-plan contracts before implementation. No additional features such as mixed-mode campaigns, several department targets per organization, personal response reconciliation or real-time coediting within one practice are included.

## Continuing the interview

The user permits prompts during ongoing work. Ask one focused question when a material unresolved choice appears, record the answer in its owning plan and update affected contracts. Silence or an expired prompt is not a decision.
