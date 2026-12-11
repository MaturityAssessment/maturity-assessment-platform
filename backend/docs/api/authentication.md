# Authentication and access

[API documentation](README.md)

## Account lifecycle

Public registration creates a `USER` with `approvalStatus: "PENDING"`. It returns
a submission message, not tokens. An admin approves the account through
`PATCH /api/v1/admin/users/{id}/approve`. Rejecting a pending registration retains
the account with `REJECTED` status, immutable identity and a reserved email. Only
explicit [reviewed permanent deletion](reference/account-deletion.md) releases that email; a subsequent registration gets a fresh account ID and normal approvals. Admin-created users are
immediately platform-`APPROVED`; joining an existing organization still requires
its administrator to grant organization data access. Every account has one fixed
organization. See [organization membership](reference/organizations.md).

Login returns `403 ACCOUNT_PENDING_APPROVAL` for a disabled pending account and
`401 INVALID_CREDENTIALS` for invalid credentials. See the
[authentication endpoints](reference/authentication-and-users.md).

## Bearer tokens

Send the access token on authenticated requests:

```http
Authorization: Bearer <access-token>
```

The backend uses stateless JWT authentication. The configured default access-token
lifetime is 30 minutes; refresh tokens last 30 days. Deployments can override
`jwt.access-token.expiration` and `jwt.refresh-token.expiration` (milliseconds).
Refresh tokens are opaque values; do not assume they are JWTs.

`POST /api/v1/auth/refresh` accepts `{"refreshToken":"<refresh-token>"}` and returns
a new pair. The old refresh token is revoked. Coordinate refresh requests in
your client and replace both values after a successful refresh. There is no
logout/revoke endpoint in the current controller API.

## Permissions

Password changes immediately invalidate every access/refresh token for the
account. Access tokens include a password version checked against the stored
user on each request; refresh tokens also record that version. Existing tokens
without the claim are accepted as version zero until the first password change.

Admins can [reset a user's password](reference/administration.md#post-apiv1adminusersidreset-password).
The system emails a temporary password valid for 24 hours. Sessions created
with it are restricted to profile/password and login/refresh endpoints until the
user [chooses a new password](reference/authentication-and-users.md#put-apiv1usermepassword).
Other requests return `403 PASSWORD_CHANGE_REQUIRED`. Expired temporary
credentials cannot log in, refresh, or use an existing access token.

| Access label | Meaning in the reference |
|---|---|
| Public | No bearer token required |
| Authenticated | Signed-in user; roles are `USER`, `CURATOR`, and `ADMIN` |
| Curator/admin | Requires `CURATOR` or `ADMIN` |
| Admin | Requires `ADMIN` |
| Owner | Requires the relevant user/resource ownership check as well as authentication |
| Campaign respondent | Approved, fully set up user with membership in the requested campaign |

Roles do not override every ownership restriction. Campaign management is scoped
to the creator, including for admins. Exact-draft writes require the respondent
owner. Curators/admins can review submitted assessments, but cannot use evidence
reads to inspect another user's draft.

Domain reads and most model reads are public. The model editor read endpoint
`GET /api/v1/maturity-model/{id}/editor` additionally requires curator/admin access.
Read each endpoint's permission rule; a public path prefix does not imply that
every operation under it is public.

## Campaign invitations

Campaign respondents use normal bearer authentication and active access in their
own organization. Email-only invitations do not create accounts. New recipients
register with their invited email and create/select an organization; platform and
organization authorization then apply. Existing accounts retain identity,
credentials, approval and affiliation. Registration binds outstanding invitations to the account; opening can claim a retained legacy unbound invitation only when it is still pending. Campaign links identify the campaign and never
authorize anonymous access. See [campaign responses](reference/campaign-responses.md).


## Handling access failures

The current security layer returns `401` for both unauthenticated requests and
role denials, with different codes (`UNAUTHORIZED` and `INSUFFICIENT_PERMISSIONS`).
Service-level ownership checks can return `403`. `403 ORGANIZATION_ACCESS_REQUIRED`
means the account is approved but lacks active organization data access; show the
restricted account-status flow instead of retrying token refresh. Do not implement an endless
refresh/retry loop for every `401`; inspect the error code.

Implementation sources: [SecurityConfig](../../src/main/java/com/master_thesis/maturity_assessment/config/SecurityConfig.java),
[JwtAuthFilter](../../src/main/java/com/master_thesis/maturity_assessment/config/JwtAuthFilter.java),
[RefreshTokenService](../../src/main/java/com/master_thesis/maturity_assessment/auth/services/RefreshTokenService.java).

## Shared assessment authority

All shared operations apply current platform approval and active own-organization
access. Accepted external grants cannot bypass revocation. Host organization
administrators manage/submit; contributors need current open/strict module eligibility and a valid exclusive practice session. Strict mode requires explicit assignments, including for administrators; open mode permits eligible respondents throughout the assessment. The server locks and refreshes the actor against membership
changes before shared writes. Revocation closes that user's sessions; restoration
requires new tokens. Reviewer permissions stay separate. See
[shared contracts](reference/shared-assessments.md).


## Account identity and retained rejection

Access tokens include the immutable `userId` and credential version. Validation
requires both to match the loaded account; matching email alone is insufficient.
Legacy access tokens without `userId` return `401`. Clients can use their existing
valid, persisted refresh token to obtain an ID-bound access token; otherwise they
must sign in again. Refresh tokens remain bound to the original account ID and
cannot be transferred by email reuse.

Rejected registrations retain their account ID and unique normalized email with
`approvalStatus: "REJECTED"`. Rejection revokes sessions and permanently closes
pending personal invitations. Login/refresh do not grant access; password reset
requires an approved account. There is no automatic reactivation or email release.


Personal invitation recipient identity is fixed once known. V66 adds nullable
`recipient_user_id` to collaboration and organization invitations, separately from
the account that accepted a grant. Known recipients bind at issuance; registration
binds outstanding email-only personal requests atomically before other invitation
writers resume. First binding is allowed; database triggers reject detachment or
replacement. Accepted grants retain their existing acceptance identity.

Registration uses the exclusive identity barrier so it cannot miss concurrently
issued email-only requests. An email edit/removal closes legacy unbound pending
invitations addressed to the old email; a replacement account cannot rediscover
those closed invitations by email. No historical owner is inferred by migration
from an email alone. Invitations to genuinely unknown recipients remain supported.

## Unified workflow authority (plan 02)

An active organization administrator creates named direct assessments and manages/submits their organization's work. Accepted organization members and external collaborators use current module permissions plus a practice lease; a creator snapshot supplies no independent rights. All personal save/reset/convert/ensure/delete mappings return 410. Legacy individual campaign content is read-only, including evaluator writes; exact reads still obey the common availability policy. See [canonical commands](reference/assessments.md).
