# Reviewed account deletion and organization closure

All routes require a currently approved platform `ADMIN`, completed setup, and active access in an open organization. Organization administrators retain access removal/restoration; their organization role alone cannot delete accounts. Private responses use `Cache-Control: no-store`.

## POST /api/v1/admin/users/{id}/deletion-preview

No body. Returns a persisted review valid for ten minutes and bound to the acting account and target:

```json
{
  "previewId": "00000000-0000-0000-0000-000000000001",
  "expiresAt": "2026-12-11T12:10:00Z",
  "impactDigest": "<64 lowercase hex characters>",
  "target": {"userId": 11, "name": "Account holder", "email": "person@example.test", "approval": "APPROVED"},
  "closesOrganization": true,
  "organization": {"id": 4, "name": "Example organization"},
  "accountsToDelete": [{"userId": 11, "name": "Account holder", "email": "person@example.test", "approval": "APPROVED"}],
  "retained": {"assessments": 5, "evidence": 9, "campaignResults": 2},
  "campaignsRequiringReplacement": [{"campaignId": 22, "name": "Campaign", "currentManagerId": 11}],
  "blockers": []
}
```

An active organization administrator is an approved account with active organization access and administrator privilege. Deleting its last active administrator closes the organization and deletes **all** remaining accounts, including pending and rejected registrations. A closure containing the acting account has `DELETION_SELF_FORBIDDEN`; another platform administrator outside that set must execute it. There is no self-deletion override.

Retained counts cover the organization's assessments plus other assessments affected by the deleted accounts' creator, uploader, assignment, session or collaboration references. `campaignResults` counts completed campaign assessments in that scope; it is not a new campaign reporting denominator. Included campaign scores/results and all evidence files remain retained.

## GET /api/v1/admin/users/{id}/deletion-candidates?search=...

Returns up to 50 eligible managers in ID order, excluding the full deletion set. `search` is a literal case-insensitive substring of name/email/organization, up to 255 characters. Response: `[{"userId":30,"name":"New manager","email":"manager@example.test","organizationName":"Other organization"}]`.

Managers must be approved, have completed setup, have unexpired credentials and active access in an open organization. Existing management eligibility does not require organization-administrator or curator privilege. Execution rechecks eligibility. Management transfer does not create an assessment grant.

## POST /api/v1/admin/users/{id}/delete

```json
{
  "previewId": "00000000-0000-0000-0000-000000000001",
  "impactDigest": "<digest from the review>",
  "confirmOrganizationClosure": true,
  "replacements": [{"campaignId":22,"managerUserId":30}],
  "operationKey": "00000000-0000-0000-0000-000000000002"
}
```

Supply exactly one replacement for every reviewed campaign, including legacy/expired campaigns. Supply an empty list when no replacement is needed. Closure requires explicit consent. Returns `200` with `{operationId,deletedAccountCount,organizationClosed}`. All changes commit together: manager audit/transfer, invitation and grant revocation, lease fencing, token/assignment removal, live attribution detachment, optional closure/cancellation hooks, actual user deletion and immutable outcome.

Retry the **same body and operation key** after an uncertain network outcome. The original actor receives the committed result even after the target disappears. Changing the body or target while reusing that key returns `409 OPERATION_KEY_CONFLICT`. A consumed preview cannot authorize another operation. Current platform authority remains required for replay.

`409 DELETION_PREVIEW_STALE` covers expired/consumed/mismatched previews and changed reviewed account/admin/campaign/retained-work state. Refresh and explicitly review again; do not auto-execute. `409 DELETION_REPLACEMENT_INVALID` includes `campaignIds` identifying selections to repair. Other conflicts are `DELETION_SELF_FORBIDDEN` and `ORGANIZATION_CLOSURE_CONFIRMATION_REQUIRED`. Missing targets return `404 USER_NOT_FOUND`; malformed bodies return `400 BAD_REQUEST`.

## Identity and compatibility

`DELETE /api/v1/admin/users/{id}` always returns `409 DELETION_PREVIEW_REQUIRED` and changes nothing, for every approval state. Use `PATCH .../reject` for retained registration rejection; rejection continues reserving the email. Only actual committed deletion frees it.

Known invitation recipient/acceptor IDs, creator/uploader snapshots, audit actors and contribution identities are retained without rebinding. Pending membership/personal invitations close; personal collaboration grants revoke. Accepted organization grants retain their historical acceptor and continue serving eligible organization members unless closure revokes the organization or host grant. Accepted campaign participation remains included; deleting an acceptor alone does not remove a result. A reused email gets a fresh account ID and normal approvals, with no inherited invitations, assignments or tokens.

Closed organizations leave ordinary selection/navigation and assessment content access. Authorized campaign summaries retain their identity and included results, with `organizationClosed: true` on result rows. No assessment, evidence file, score, feedback or audit cleanup runs during account deletion.
