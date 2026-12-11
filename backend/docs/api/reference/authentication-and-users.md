# Authentication and users

[API index](../README.md#endpoint-index) · [Access rules](../authentication.md)

Sources: [controllers](../../../src/main/java/com/master_thesis/maturity_assessment/auth/controllers/),
[DTOs](../../../src/main/java/com/master_thesis/maturity_assessment/auth/dto/),
[help-tour service](../../../src/main/java/com/master_thesis/maturity_assessment/auth/services/UserHelpTourService.java).

## POST /api/v1/auth/register

Submit an account registration for admin approval.

**Access:** Public. **Request:** JSON with required `email`, `password`, `name` and
exactly one of a new `organizationName`, existing `organizationId`, or membership
`invitationToken`. The role is assigned by the server. See [registration and
organization approvals](organizations.md#registration). Passwords require at least
12 characters and at most 72 UTF-8 bytes.

```json
{
  "email": "developer@example.com",
  "password": "replace-with-your-password",
  "name": "Example Developer",
  "organizationName": "Example Organization"
}
```

**Response:** `200`, with the body below. Creates a pending `USER`; no tokens.

```json
{
  "errorCode": "REGISTRATION_SUBMITTED",
  "message": "Your account request was submitted. Platform approval and organization access are required."
}
```

**Errors:** `400` for invalid/missing fields; `409 REQUEST_REJECTED` for duplicate
email/organization name or an invalid invitation state. An existing account cannot
be moved by registration or an invitation.
Do not interpret the success body's `errorCode` field as a failed HTTP request.

## POST /api/v1/auth/login

**Access:** Public. **Request:** JSON:

```json
{"email":"developer@example.com","password":"replace-with-your-password"}
```

**Response:** `200`:

```json
{"accessToken":"<access-token>","refreshToken":"<refresh-token>"}
```

**Errors:** `401 INVALID_CREDENTIALS`; `403 ACCOUNT_PENDING_APPROVAL` for a
pending/disabled account; `500 INTERNAL_SERVER_ERROR` if authenticated user
details cannot be loaded; `401 TEMPORARY_PASSWORD_EXPIRED` if a temporary
password has expired. After account creation by an admin or an admin reset, fetch
`/api/v1/user/me` and complete the required password change before accessing
application features.

## POST /api/v1/auth/refresh

**Access:** Public route; valid refresh token required. **Request:** JSON:

```json
{"refreshToken":"<refresh-token>"}
```

**Response:** `200`, the same token-pair shape as login. Revokes the old refresh
token and issues a replacement. Store both returned tokens.

**Errors:** `401` with plain text `Invalid or expired refresh token` for an
unknown, expired, or revoked token; `403 ACCOUNT_PENDING_APPROVAL` if the user
is not approved (also revokes that user's refresh tokens).

## GET /api/v1/user/me

Read the authenticated user's profile and help-tour preferences.

**Access:** Authenticated. **Request:** No body or parameters.
**Response:** `200` [UserDTO](#user-response).
**Errors:** Authentication failures; controller-level `404` with no body if the
profile cannot be found.

## PUT /api/v1/user/me/password

Change the authenticated user's password after confirming the current password.
Users can open this form from **User menu → Change password**.

**Access:** Authenticated; changes the current user only, for all roles.
**Request:** JSON:

```json
{
  "currentPassword": "your-current-password",
  "newPassword": "your-new-password",
  "confirmPassword": "your-new-password"
}
```

The new password must differ from the current password, match the confirmation,
contain at least 12 characters, and fit within 72 UTF-8 bytes (the BCrypt limit).
Passwords are used exactly as supplied, without trimming.

**Response:** `204`, no body. Invalidates all access and refresh tokens,
including the current session. Sign in again using the new password.
Clears `passwordChangeRequired` and any temporary-password expiry.

**Errors:** `400 INCORRECT_CURRENT_PASSWORD`, `INVALID_NEW_PASSWORD`,
`PASSWORD_CONFIRMATION_MISMATCH`, `PASSWORD_UNCHANGED`, or `BAD_REQUEST` for
body validation. Expired credentials cannot authenticate. No account identifier
from the request body is used to select the target user.

## PUT /api/v1/user/me/help-tour-preferences

Enable or disable guided-tour recommendations for the signed-in account. This is
the preference exposed in Settings under Guided tours.

**Access:** Authenticated; changes the current user only.
**Request:** JSON with a required, non-null Boolean `recommendationsEnabled`.

```json
{"recommendationsEnabled":false}
```

**Response:** `200` [UserDTO](#user-response). The saved value is returned in the
existing `helpBalloonsEnabled` field. Repeated updates with the same value are
idempotent. Tour completion and dismissal history is preserved, and manually
starting or completing a tour remains available when recommendations are disabled.
**Errors:** `400 BAD_REQUEST` for invalid body validation, `401` without
authentication, or `404` if the account cannot be found.

## PUT /api/v1/user/me/help-tours/{tourKey}/complete

Record completion of a supported help-tour version.

**Access:** Authenticated; changes the current user only.
**Request:** String `tourKey` path parameter; JSON `{"version":1}`.
Supported keys: `dashboard`, `dashboard-activity`, `my-assessments`, `organization`,
`organization-people`, `organization-history`, `organization-details`, `campaigns`,
`model-library`, `domains`, `assessment-dashboard`, `assessment-module`, and
`assessment-questions`. Each currently supports version `1`.

**Response:** `200` [UserDTO](#user-response). Repeated completion is idempotent;
completing a version clears an applicable dismissed prompt.
**Errors:** `400 UNKNOWN_HELP_TOUR`, `400 INVALID_HELP_TOUR_VERSION`, or
`400 BAD_REQUEST` for invalid body validation.

## PUT /api/v1/user/me/help-tours/{tourKey}/dismiss-prompt

Dismiss the invitation to start a help tour without marking it complete.

**Access:** Authenticated; current user only.
**Request:** Same `tourKey` and `{"version":1}` contract as completion.
**Response:** `200` [UserDTO](#user-response). Repeated dismissal is idempotent;
an already completed version is not added to dismissals.
**Errors:** Same tour-key/version validation as completion.

## User response

`UserDTO` is also returned by admin create/update/approve endpoints. It contains
no password or token fields. Profile names may be null for legacy accounts or
accounts registered without optional profile details.

```json
{
  "id": 7,
  "email": "developer@example.com",
  "name": "Example Developer",
  "organizationName": "Example Organization",
  "role": "USER",
  "approvalStatus": "APPROVED",
  "helpBalloonsEnabled": true,
  "completedHelpTours": {"dashboard": 1},
  "dismissedHelpTourPrompts": {},
  "passwordChangeRequired": false
}
```

`role` is `USER`, `CURATOR`, or `ADMIN`; `approvalStatus` is `PENDING`,
`APPROVED` or `REJECTED`. Tour maps associate string keys with integer versions.
`helpBalloonsEnabled` controls automatic guided-tour recommendations; it does not
disable manual replay or remove ordinary contextual help.

`passwordChangeRequired` is true after account creation by an admin or an admin
reset. The frontend displays the change-password form immediately after sign-in.
The backend restricts these
sessions to reading `/user/me`, changing `/user/me/password`, and authentication
login/refresh. Other bearer-authenticated requests return
`403 PASSWORD_CHANGE_REQUIRED` until the temporary password is replaced.

## PUT /api/v1/user/me/profile

Requires an approved authenticated user whose mandatory password change is complete. Body: `{"name":"Your name"}`. `name` is required, trimmed and limited to 255 characters. The optional compatibility field `organizationName` is limited to 255 characters; a nonblank value must match the account's derived organization display name after trimming, otherwise `409` is returned. This endpoint cannot change affiliation. Returns UserDTO with `profileCompletionRequired: false`. Until this flag is cleared, application requests return `403 PROFILE_COMPLETION_REQUIRED`.

Campaign requests reuse an existing account or remain email-only until the recipient registers with a fixed organization. They do not create accounts, supply credentials or approve access. Admin-created accounts and admin password resets use emailed temporary passwords with a 24-hour expiry; legacy pending accounts receive initial credentials on approval only when `initialCredentialsPending` is set. Approval rolls back if required credential email fails.

Rejecting a pending account retains its ID, email and audit relationships with `approvalStatus: "REJECTED"`. Its email remains reserved; duplicate registration cannot replace or reactivate it. Pending personal campaign/collaboration/membership invitations close permanently. Campaign reports retain assignment/person counts and show an unidentified rejected recipient. No automatic reconsideration or invitation reopening is available. See [account administration](administration.md#patch-apiv1adminusersidreject).

Organization profile fields in UserDTO are `organizationId`, derived `organizationName`,
`organizationAccess` (`REQUESTED`, `ACTIVE`, `DENIED`, `REVOKED`),
`organizationAdministrator`, and `informativeRole`. Informative role has no permission
effect; organization administrator privileges are independent of platform `role`.

### Organization approval browsing boundary

After platform approval and required password/profile setup, organization access `REQUESTED`, `DENIED` or `REVOKED` permits only existing catalog/detail/version/domain reads and own profile/password/help/preferences, access status and membership invitation operations. Model editor/export, assessments/evidence/logs, member directories and assistant routes return `403 ORGANIZATION_ACCESS_REQUIRED`. This is an exact method/path allowlist, not permission for arbitrary GET routes. Closed organizations and deleted accounts invalidate access/refresh sessions.

`DELETE /api/v1/admin/users/{id}` returns `409 DELETION_PREVIEW_REQUIRED` for every approval state. Platform administrators use the [reviewed deletion/closure operation](account-deletion.md). Ordinary rejection keeps identity/email reserved; actual committed deletion releases the email for a fresh account ID and normal approvals without historical permissions.
