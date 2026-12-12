# Organizations and membership

[API index](../README.md) · [Authentication](../authentication.md) · [Release procedure](../../operations/organizations-release.md)

Every account belongs to one fixed organization. Platform roles (`USER`, `CURATOR`,
`ADMIN`), organization administrator privileges, organization access, and informative
job roles are separate. Emails and organization names are unique after trimming
and case folding. Organization selection is a claim of affiliation, not a grant.

Organization access is `REQUESTED`, `ACTIVE`, `DENIED`, or `REVOKED`. Protected data
requires both platform approval and `ACTIVE` organization access. Bearer requests
load current account state; revoking access also blocks previously issued tokens
from assessment, campaign, evidence/download, and other application-data routes.
Tokens can still authenticate restricted account/status operations. Revocation
preserves affiliation, assessment instances, evidence and contribution attribution.

## Registration

`POST /api/v1/auth/register` requires `email`, `name`, and `password` (at least 12
characters, at most 72 UTF-8 bytes). Supply exactly one affiliation path:

| Path | Additional JSON | Organization authorization |
| --- | --- | --- |
| Create | `{"organizationName":"Example Org"}` | Platform approval activates the founder's access and administrator privileges. |
| Join | `{"organizationId":42}` | Records `REQUESTED`; an organization administrator must grant access. |
| Invitation | `{"invitationToken":"<token>"}` | Records accepted invitation and `ACTIVE` organization access; platform approval is still required. |

All paths create a pending `USER` and return `200 REGISTRATION_SUBMITTED`, without
tokens. `informativeRole` is optional free text, maximum 255 characters. Name/email
length limits are 255 characters. Duplicate emails/names return `409
REQUEST_REJECTED`; duplicate names direct registration to the existing join path.
An invitation never changes an existing account's affiliation.

`POST /api/v1/admin/users` accepts either `organizationId` or a new
`organizationName`, in addition to its existing name/email/optional platform role.
It supplies platform approval only when joining an existing organization. Creating
an organization activates that approved account as its first administrator.
Temporary password generation and transactional email failure behavior are retained.

## Discovery and restricted account operations

Platform admins can use `GET /api/v1/admin/organizations` to list all organization
records, including organizations without accounts and closed organizations retained
for history. Each entry contains `id`, `name`, and `closed`; results are sorted by
name and ID, without the public picker's 50-result limit. Responses use
`Cache-Control: no-store`. `GET /api/v1/admin/organizations/count` provides the same
admin-only inventory total as `{total}` without loading directory records.

| Method | Route | Access / response |
| --- | --- | --- |
| GET | `/api/v1/auth/organizations?query=example` | Public name/ID directory, up to 50 matches; no membership or assessment data. |
| GET | `/api/v1/user/me` | Authenticated profile, including organization ID/name, `organizationAccess`, `organizationAdministrator`, and `informativeRole`. |
| GET | `/api/v1/organizations/me` | Authenticated own organization summary, access, administrator flag and informative role; also available when access is requested/denied/revoked. |
| PUT | `/api/v1/organizations/me/role` | Own informative role only: `{"informativeRole":"Engineer"}`. Maximum 255 characters; empty string clears it. |
| PUT | `/api/v1/user/me/profile` | Own name; the optional legacy `organizationName` must match the derived display name. A different organization returns `409`. |

Password/setup restrictions still apply first. Once platform-approved, users
without active organization access see a restricted status screen with refresh,
sign-out and invitation acceptance. Other data requests return `403
ORGANIZATION_ACCESS_REQUIRED`. Organization administration cannot grant platform
reviewer privileges, and informative roles grant no permissions.

## Organization administration

All routes below require an approved, active administrator of the authenticated
account's organization. Another organization's ID/member/invitation cannot be used
to cross the affiliation boundary. Responses are private (`Cache-Control: no-store`).

| Method | Route | Contract |
| --- | --- | --- |
| PUT | `/api/v1/organizations/me` | `{"name":"Updated name"}`; trimmed, nonblank, at most 255 characters, normalized uniqueness enforced. ID is stable. |
| GET | `/api/v1/organizations/me/members` | Members and access requests: ID, name/email, platform approval, access, administrator flag, informative role. |
| PATCH | `/api/v1/organizations/me/members/{id}` | Optional `access`, `administrator`, `informativeRole`; explicit saves, without changing affiliation or platform role/approval. |
| POST | `/api/v1/organizations/me/invitations` | `{"email":"person@example.com"}`; returns `201` invitation with one-time `registrationUrl`. Reissue revokes older pending links. |
| GET | `/api/v1/organizations/me/invitations` | Historical invitation records, newest first; no token/hash or reusable URL is exposed. |
| POST | `/api/v1/organizations/me/invitations/{id}/revoke` | Revokes a pending invitation; repeated revocation is idempotent. Accepted membership access is managed through the member endpoint. |

Administrators are peers, including the original founder. Mutations serialize on
the organization row, lock affected user rows and refresh current authority.
Unrelated profile/password writes preserve current access decisions; membership
updates also preserve concurrent credential changes. Demoting/revoking/removing the
last approved administrator with active access returns `409`. Platform account
removal uses the same safeguard. Access denial/revocation also revokes that member's
pending membership invitations, preventing an old link from undoing the decision.
Restoring access does not reissue separately revoked or expired invitations.

## Membership invitation lifecycle

Invitations have `PENDING`, `ACCEPTED`, `DECLINED`, `REVOKED`, and `EXPIRED` states.
The token contains 32 random bytes and only its SHA-256 hash is stored. Expiry is
seven days by default, configurable with `ORGANIZATION_INVITATION_DAYS`. Pending
expired invitations are never accepted; status is persisted on listing/preview.

| Method | Route | Contract |
| --- | --- | --- |
| GET | `/api/v1/auth/organization-invitations/{token}` | Public token-holder preview: organization ID/name, invited email, state and expiry. No data access. |
| POST | `/api/v1/auth/organization-invitations/{token}/decline` | Token-holder decline; repeating a decline is idempotent. |
| POST | `/api/v1/organizations/invitations/{token}/accept` | Signed-in invited email, already affiliated with that organization. Accepted replay is idempotent and does not restore subsequently revoked access. |

New invitees accept during registration. Existing account holders sign in; the
invitation cannot move an account to another organization. The administrator can
copy/share the returned link. Email delivery is attempted after commit when the
existing mail settings are enabled; delivery failure retains the invitation so a
new link can be issued. Tokens and email bodies are not logged by this service.

## Organization assessment reading

`GET /api/v1/assessments/organization` lists work owned by the assessed organization plus accepted external grants, deduplicated by ID. Creator affiliation is attribution, not an ownership selector. Current members and accepted collaborators can read exact assessments/logs/evidence subject to availability.

Only active host organization administrators create named direct assessments, manage metadata and submit. Eligible respondents save through the same leased practice engine in open/strict mode. Personal snapshot/reset/convert/delete writes are retired. Legacy individual campaign assessments retain separate exact IDs as read-only content. See the [organization assessment contract](assessments.md).

The Organization page provides member administration, named assessment creation and retained history. Dashboard, model shortcuts and old `/organization/assessments/{id}` bookmarks open the same standard assessment flow without substituting a creator's/latest draft. Plan 03 owns contributor and assignment-mode controls; plan 05 owns the remaining organization-only campaign/archive cutover.

## Platform reconciliation

`POST /api/v1/admin/organizations/{organizationId}/members/{memberId}/activate-administrator`
requires platform `ADMIN`. It only works if that organization has zero active
approved administrators and the target is an already approved member of it. This
is an explicit succession repair, not an account reassignment or platform approval.
Legacy migration reconciliation happens before applying V61; see the release guide.


Personal membership invitations bind a known recipient account ID at issuance,
and unclaimed invitations bind during registration. Another account cannot accept
that invitation by reusing the recipient's former email. Rejection closes pending
personal invitations with `ACCOUNT_REJECTED` and retains the rejected account and
reserved email. Existing accepted decisions do not restore access on replay.

### Retained closure foundation

V68 adds closure metadata while preserving organization IDs and normalized-name uniqueness. Closed rows are excluded from directory/registration/administration and ordinary assessment content. Account affiliation remains required and immutable. The platform-admin [reviewed account deletion](account-deletion.md) closes an organization only when deleting its final active administrator, with explicit confirmation and a sweep of every remaining account state. Ordinary last-admin demotion/revocation remains blocked. Account access-status and permitted model/account browsing remain available while membership approval is pending or access was denied/revoked.


## Organization campaign availability (V72)

Campaign inclusion and current-round acceptance are independent of assessment lifecycle and organization closure. Removed/reacceptance-pending work denies content through every authority (`CAMPAIGN_PARTICIPATION_INACTIVE`); finalized/archive work is read-only. Closed hosts deny ordinary content while accepted included campaign results remain reportable. See the [organization campaign API](campaigns.md) for same-ID restoration, frozen summaries and separate reviewed cleanup. Account creation never claims unbound legacy campaign emails.


Reviewed member imports are available from Organization People and Admin Users. Member responses add `importBatchId` and `administratorRequested`; these are provenance, never access grants. A receiving admin can approve imported access alone or explicitly approve access with the requested administrator role using normal member management. See the [complete member-import API](member-imports.md).
