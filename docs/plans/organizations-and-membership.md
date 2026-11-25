# Organizations and membership plan

Status: foundation implemented under the scope and defaults accepted on 25 November 2026. Product rules below were agreed through the interview of 22 November 2026.

The accepted delivery covers the organization foundation and compatibility with existing individual campaign onboarding. Assessment-scoped collaboration invitations (acceptance criterion 8), shared editing, and organization-mode campaigns remain with their dependent plans. See the [execution contract and verification record](organizations-and-membership-execution.md).

Every account belongs to one fixed organization. Platform administrators approve accounts; organization administrators control organization data access. This plan establishes those identities, permissions and registration paths. [Shared assessments](shared-assessments.md) defines collaboration; [campaign assignments and reporting](campaign-assignments-and-reporting.md) coordinates participation across organizations.

## Temporary assessment access UI and required replacement

The foundation currently provides an organization assessment list and a separate
read-only viewer at `/organization/assessments/[id]`. The user confirmed that the
final experience must expose these assessments through the usual Dashboard and
standard assessment flow. The [shared-assessments plan](shared-assessments.md#required-dashboard-and-assessment-flow-integration)
owns this integration and mandatory removal of the temporary list/viewer, including
compatible redirects for existing assessment links. `/organization` remains for
organization management. Reading remains subject to organization gates; shared
editing requires its separate assignments/leases and individual work keeps its
existing ownership rules. This is tracked follow-up work, not a delivered dashboard
capability of the foundation.

## Agreed account and organization rules

- An account must be associated with exactly one organization at creation. Registration either creates an organization or joins an existing one.
- The association is fixed. A different organization requires a new account with a different email address. Email remains globally unique.
- Registering against an existing organization may use an administrator invitation or self-selection followed by an access request.
- Platform administrators remain responsible for approving new users.
- Organization administrators separately grant access to organization data. Selecting an organization or receiving platform approval alone does not grant that access.
- Informative organization roles are free text and grant no permissions. Members edit their own role; organization administrators may edit any member's role.
- The creator of a new organization becomes its administrator. Platform approval of that creator activates administrator privileges and organization data access; no separate organization activation approval is required.
- Administrators may grant administrator privileges to other members. All administrators have equal authority, including over the creator. They may edit organization details, manage members and grant/revoke administrator privileges, provided at least one administrator remains.
- Revoking a member's organization access blocks all assessment/data access for that account, including external invitations, until access is restored. Its organization association and contributions remain intact.

An organization administrator is a permission within an organization, separate from an informative job role and from platform roles such as `USER`, `CURATOR` and `ADMIN`.

## Agreed registration and access paths

| Registration path | Organization association | Platform approval | Organization authorization |
| --- | --- | --- | --- |
| Create an organization | Create the organization and its initial account together. | Required. | Platform approval activates the founder's administrator privileges and data access. |
| Accept an organization administrator invitation | Link the account to the inviting organization. | Required. | The accepted invitation supplies organization approval; no second organization approval. |
| Select an existing organization | Link the account to the selected organization and record an access request. | Required. | An organization administrator must explicitly grant data access. |

These are separate decisions even when one action supplies both founder activation and platform approval. Pending, denied or revoked access must not expose assessments or evidence.

Every account creation path must enforce the organization association, including public registration, organization invitations, platform-admin-created accounts and campaign provisioning. An email-only campaign invitation must not create an organization-free account. Deferring account creation until the recipient chooses an organization is a proposed implementation.

## Agreed assessment authority

Authorized members can read their organization's assessments, including answers, evidence and results. Authorization requires platform approval and organization data access.

Only administrators of the assessed organization may start collaborative assessments, manage invitations, assign modules and submit/resubmit shared work. They cannot delegate these powers to an ordinary member through an assessment-manager role. Administrators must also be module assignees to edit module answers or evidence; they may assign themselves.

Campaigns may span organizations. Each organization's administrators retain management of its own collaborative assessment. Campaign ownership grants progress and final results across participants, not another organization's assessment administration or answers/evidence access.

## Agreed organization collaboration invitations

Organization-level invitations require acceptance by an administrator of the receiving organization.

| Invitation | Effect after acceptance | Management authority |
| --- | --- | --- |
| Join a campaign | Start that organization's fresh shared assessment for the campaign. | Administrators of that organization manage it. |
| Help with another organization's assessment | All authorized members of the invited organization can read that assessment. | The assessed organization's administrators retain management and choose individual external module assignees. |

A collaboration invitation is scoped to one assessment. It does not reveal the host organization's other data, change account affiliation or make the invited organization's administrators managers of the host assessment. Each external reader still needs approval and active access in their own organization.

Direct invitations to individual external collaborators remain supported. Joining an organization and gaining assessment collaboration access are different operations.

## Agreed migration rules

Create organizations from the names already stored on user accounts and link the accounts accordingly. Preserve user IDs, emails, assessments, evidence, lifecycle state and audit attribution. Do not combine assessment instances when grouping users under an organization.

**All existing approved members become administrators of their generated organization, with organization data access.** This is a one-time migration rule. Pending accounts remain unapproved; future registrations use the registration rules above.

Current source stores a profile string, not an organization identity. Migration must establish the required organization reference before enforcing that invariant.

## Accepted implementation defaults

These close routine design gaps without representing additional interview decisions.

| Area | Proposed behavior |
| --- | --- |
| Initial organization details | Require a display name and stable ID. Defer department hierarchies, domain verification and organization merging. |
| Existing-name matching | Trim names and compare case-insensitively; preserve a display name. Report spelling variants rather than merge them through fuzzy matching. |
| Unresolved migration records | Report missing names and organizations with no approved member for platform-admin reconciliation before activation. Do not invent organizations to satisfy a required field. |
| Approval order | Allow platform and organization decisions in either order; require both before data access. An accepted invitation records its organization grant independently of platform approval. |
| Profile organization field | Make the legacy organization name a derived display value; profile edits cannot reassign the account. |
| Waiting or revoked users | Once platform-approved, provide a restricted account/access-status screen. No assessment lists, evidence or other organization data are exposed. |
| Administrator safeguards | Organization operations cannot demote, revoke or remove the last active administrator. Resolve succession before departure. Preserve fixed affiliation when access ends. |
| Access restoration | Keep historical memberships and invitations recorded. Restoring organization access removes the account-wide block, but separately revoked/expired grants remain invalid. |
| Invitation lifecycle | Support pending, accepted, declined, revoked and expired states; duplicate actions are idempotent. Exact expiry and reissue settings follow the application's invitation conventions. |
| Organization selection | Show name and stable identity for registration selection, without exposing members or assessments. Proposed initial rule: names are unique after trimming/case folding; duplicate creation directs the registrant to the existing organization's join path. |
| Platform oversight | Retain existing platform account approval and curator/admin review responsibilities. Organization administration alone does not grant a platform reviewer role. |

New registration self-selection is a claim of affiliation, not authorization. A known email must never be reassigned to a different organization by an invitation.

## Implementation stages

| Stage | Concrete work | Exit condition |
| --- | --- | --- |
| 1. Identity and authorization | Add organization identity, required fixed account association, informative role, administrator privileges and organization access state. Centralize account/data gates. | Every creation path supplies an organization and existing accounts cannot be reassigned. |
| 2. Registration and approval | Build create/join registration, administrator invitations, access requests, founder activation and independent approval decisions. | All three registration paths work without an account or data-access approval bypass. |
| 3. Organization management | Add organization details, member access/role administration, administrator promotion/demotion and access-status UX. | Administrators can manage their organization while preserving the final-administrator rule. |
| 4. Assessment contracts | Expose authorized membership, organization collaboration invitations and revocation signals to assessment/campaign services. | Those services enforce organization gates consistently and retain historical attribution. |
| 5. Migration and release | Inventory names, generate organizations, backfill associations and apply the agreed one-time grants. Update profile APIs and documentation. | Existing IDs/history are preserved and required constraints hold after reconciliation. |

Use migrations that preserve existing data. Deliver backend authorization with its frontend flow; the UI alone must not enforce organization access.

## Acceptance criteria

1. No newly created account lacks an organization; another organization requires another account and email.
2. A self-selected organization grants no data access before the required approvals.
3. An accepted organization invitation supplies organization approval but never bypasses platform approval.
4. Platform approval activates a new founder without requiring another organization administrator.
5. Informative role edits do not change permissions. Ordinary members cannot edit another member's role.
6. Administrators have equal powers, including over the creator, while retaining at least one administrator.
7. Revocation blocks all assessment/data access, including external invitations, through every route and download endpoint; history and fixed affiliation remain.
8. Accepted organization collaboration invitations reveal only the invited assessment; host administrators control module assignments.
9. Migration groups accounts by stored organization names, makes existing approved members administrators with data access, preserves pending status and retains IDs/history.
10. Registration, invitations and migration cannot silently reassign an existing email/account to another organization.

Verification should include real approval/access combinations, last-administrator races and representative migration fixtures with approved/pending accounts and missing/variant names.

## Current source references

[User model](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/models/User.java), [account provisioning](../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java), [campaign onboarding](../../backend/docs/api/workflows/campaigns.md), [identity map](../campaign-identity-map.md).
