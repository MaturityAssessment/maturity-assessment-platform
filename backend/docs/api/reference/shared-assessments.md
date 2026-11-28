# Shared assessments

[API index](../README.md) · [Assessment workflow](../workflows/assessments.md)

Sources: [controller](../../../src/main/java/com/master_thesis/maturity_assessment/assessments/controllers/SharedAssessmentController.java),
[contracts](../../../src/main/java/com/master_thesis/maturity_assessment/assessments/shared/SharedContracts.java),
[service](../../../src/main/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentService.java).

All endpoints require bearer authentication, platform approval, completed account
setup and active data access in the caller's own fixed organization. Responses are
`200`, JSON and `Cache-Control: no-store`; release returns an empty body. Existing
assessment, evidence/download, open-answer and history reads also honor accepted
assessment-scoped grants. Grant IDs and assessment IDs are identifiers, not access
credentials. Organization membership and campaign ownership confer no external
assessment-management authority.

Only assessed-organization administrators manage shared work or submit it. Every
editor, including administrators, additionally needs a module assignment, a valid
practice lease and the current practice revision. Organization readers and accepted
external collaborators can read the whole assessment without acquiring write rights.
Platform evaluator permissions remain separate.

## Shared contracts

`AssessmentResponse` retains its [existing fields](assessments.md#assessment-response)
and adds `shared`, stable `assessedOrganizationId`/`assessedOrganizationName`, optional
`name`/`context`, `metadataRevision`, and viewer-specific `permissions`:

```json
{
  "canManage": true,
  "canSubmit": true,
  "canEditResponses": false,
  "canDelete": false,
  "assignedModuleIds": []
}
```

Permissions returned on exact-ID detail and visible discovery describe current
authority. `canEditResponses` on shared work describes module eligibility, not an
acquired practice lease. It never authorizes an unassigned module. Individual work
retains owner-only writes. `userId` identifies the retained creator/respondent;
`campaignId`, `campaignName` and `campaignParticipantId` preserve existing campaign
context. The public model's modules now include their numeric database `id` for
assignment operations; response keys continue to use module codes.

A collaboration `State` contains `assignments` (`moduleId`, `people`), `practices`
(active `practiceId`, `editorId`, `editorName`, `expiresAt`, `revision`), and, for host
administrators only, `eligiblePeople` and `invitations`. People expose `id`, `name`,
`email`, `organizationName`. State never exposes another editor's token. A `Lease`
contains `practiceId`, secret `token`, `expiresAt` and persistent `revision`.

An `Invitation` contains `id`, `assessmentId`, `assessmentName`, either `email` or
`organizationId`/`organizationName`, `status` and `expiresAt`. Pending requests expire
after seven days. Accepted grants remain active until revoked, independent of the
pending invitation expiry. Status is `PENDING`, `ACCEPTED`, `DECLINED`, `REVOKED` or
`EXPIRED`. Own-organization access revocation blocks all grants without removing
contributions. Restoring it does not revive old practice tokens.

Malformed or out-of-practice writes return `400`; unauthorized actions return
`403`; occupied practices, missing/expired/stale sessions, metadata revision
conflicts and lifecycle conflicts return `409`. Existing validation error codes
for required answers, evidence, profiling, prerequisites and accepted corrections
also apply. Mutations roll back together on validation failure.

## GET /api/v1/assessments/visible

Dashboard discovery. No body. Returns readable personal/organization work and
accepted personal or organization collaboration grants, once per exact assessment
ID, most recently created first. Includes existing individual campaign assessments
readable through the caller's organization. Reviewer-wide discovery remains on
the evaluator endpoints. Reading never creates, converts or substitutes a draft.

## POST /api/v1/assessments/shared

Host organization administrator only. JSON: required positive `maturityModelId`
(exact active version), optional `name` (255 characters), `context` (10,000).
Creates a fresh shared `DRAFT` for the caller's organization and returns
`AssessmentResponse`. Starts with no module assignments. Multiple shared
assessments of the same model are allowed.

## POST /api/v1/assessments/{id}/convert-to-shared

No body. Assessed-organization administrator only. Converts an unsubmitted
standalone individual `DRAFT` in place, preserving creator, ID, answers, evidence
and history. Does not auto-assign modules. Campaign or submitted individual work
returns `409`; already-shared requests are idempotent. Returns `AssessmentResponse`.

## GET /api/v1/assessments/{id}/collaboration

Any authorized reader. No body. Returns collaboration `State` for a shared
assessment, including occupied-practice cues. Other readers receive empty
`eligiblePeople`/`invitations`; module assignment does not independently grant reading.

## PUT /api/v1/assessments/{id}/shared-details

Host administrator, `DRAFT` or `CHANGES_REQUESTED`. JSON: current `revision`,
`name`, `context`, `referenceDate` and optional `profilingAnswers`. Names/context
form the desired metadata; omitted profiling answers preserve existing profiling.
Reference dates cannot be in the future. Existing first-submission profiling
locks apply. Updates increment the independent metadata revision and return
`AssessmentResponse`. No answer/evidence payload is accepted through this operation.

## PUT /api/v1/assessments/{id}/modules/{moduleId}/assignees

Host administrator, editable shared work. JSON: `{"userIds":[12,13]}` is the complete
desired assignee set for this module; `[]` clears it. All assignees need current
reading access and approved active accounts. Several may share a module. Removing
an assignment closes its affected practice sessions while retaining content.
Returns updated `State`. Administrators may explicitly assign themselves.

## POST /api/v1/assessments/{id}/collaboration-invitations

Host administrator. JSON: exactly one of `email` or `organizationId`. Direct email
invitations also support recipients who register later with that email. An
organization invitation addresses its administrators. Existing asynchronous mail
delivery runs after commit; pending invitations remain discoverable on Dashboard
when delivery is disabled/unavailable. Returns `Invitation`. Invitations grant no
access before acceptance. Each issuance is a distinct grant.

## GET /api/v1/assessments/collaboration-invitations

No body. Returns pending personal invitations addressed to the authenticated email
and, for organization administrators, pending invitations addressed to their
organization. Expired pending records display `EXPIRED` and cannot activate.

## POST /api/v1/assessments/collaboration-invitations/{grantId}/accept

No body. Only the addressed person or an administrator of the addressed organization
can accept. Personal acceptance grants that person assessment-scoped reading;
organization acceptance grants it to all authorized members of that organization.
Host administrators still choose module assignees. Returns `Invitation`.
Repeated acceptance is idempotent and never revives a revoked grant. Accepted
personal access binds to the accepting account ID; later email reuse cannot
transfer that access to a different account.

## POST /api/v1/assessments/collaboration-invitations/{grantId}/decline

No body. Same recipient authorization. Declines a pending invitation; repeated
decline is idempotent. Returns `Invitation`.

## POST /api/v1/assessments/{id}/collaboration-invitations/{grantId}/revoke

Host administrator; no body. Revokes this assessment's grant in any lifecycle state.
Other independently valid read grants remain. Sessions whose editor loses reading
access close immediately. Returns `Invitation`; repeated revocation remains revoked.

## POST /api/v1/assessments/{id}/practices/{practiceId}/lease

No body. Editable shared assessment, assigned module, valid read grant and satisfied
module prerequisites required. Atomically acquires a practice, returning `Lease`.
A practice has one editor; a user has one active practice across all assessments,
including other browser tabs. A competing request returns `409` naming the editor
or instructing the user to leave their current practice. There is no takeover.
Timeout is `app.shared-assessments.lease-seconds` (default 90, minimum 30); the UI
heartbeats every 25 seconds. Expired tokens are permanently fenced by fresh tokens.

## PUT /api/v1/assessments/{id}/practices/{practiceId}/lease

JSON: `{"token":"the-acquired-token"}`. Rechecks reading, assignment, account and
lifecycle authority, then renews a valid lease. Returns `Lease`. No heartbeat audit
events are written. Heartbeats never reset the persistent content revision.

## POST /api/v1/assessments/{id}/practices/{practiceId}/lease/release

JSON: `{"token":"the-acquired-token"}`. Save first. Releases only the caller's
matching session; already-closed sessions are idempotent. Returns an empty `200`.
Client disconnection eventually expires a lease. Unsaved local content must be kept
for recovery after loss, rather than reported saved.

## PUT /api/v1/assessments/{id}/practices/{practiceId}

Multipart: required `practice` JSON text, required `evidenceMetadata` JSON array,
optional paired `evidenceFile`/`evidenceFileKey` parts.

```json
{
  "token": "the-acquired-token",
  "revision": 0,
  "questionResponses": {
    "engineering_delivery_12_42": {"questionId":42,"response":1}
  },
  "respondentUpdatedResponseKeys": []
}
```

The answer map and evidence metadata are complete snapshots **of this practice
only**. Omission may remove content within that practice. Every key, question,
evidence item/reference and update marker must be within it. Other practices are
merged from current persisted content, never a client snapshot. Existing
[evidence metadata](evidence.md#upload-and-retain-evidence), file/date/requirement
validation and accepted-answer restrictions apply. Server validation, answer save,
evidence save and revision increment are atomic. Returns
`{"assessment":AssessmentResponse,"lease":Lease}` with updated revision and
client keys for new evidence. Serialize saves and use that new revision. Rejecting
a stale lease/revision never partially changes another contributor's content.

## POST /api/v1/assessments/{id}/shared-submit

Host administrator, editable shared work. JSON:
`{"acknowledgeActiveEditors":false,"acknowledgeMissingProfile":false}`. No answers or evidence are read from this
payload. Validates and freezes latest persisted content using existing completeness,
evidence, prerequisite and correction checks. If no actual profile applies, ask the
submitting administrator to confirm and send `acknowledgeMissingProfile: true`,
including on resubmission. Otherwise `400 PROFILE_CONFIRMATION_REQUIRED` leaves
work editable. Cancelling confirmation must not submit. This is independent of
active-editor acknowledgement. See [the profile contract](assessments.md#optional-target-profiles-and-submission-confirmation). If editors are active,
`false` returns `409` without closing their sessions; warn the administrator before
retrying with `true`. Successful submission closes all sessions, increments metadata
revision and returns `AssessmentResponse`: automatic models `COMPLETED`, manual
models `PENDING_REVIEW`. Late saves fail. Returned work retains its ID, assignments,
evidence, accepted responses and reviewer feedback; only assignees with fresh
leases correct it, and only host administrators resubmit it.

Individual full-snapshot/reset/deletion and direct evidence-mutation endpoints
reject shared work with `403`. Whole-assessment destructive shared actions are
excluded. Organization-mode campaigns reuse these operations; assignment identity, deadline
policy and creator reporting are defined in the [campaign API](campaigns.md).


V65: shared submission also accepts `acknowledgeMissingProfile`. An administrator must explicitly confirm missing-profile submission; otherwise `PROFILE_CONFIRMATION_REQUIRED` is returned. This is independent of active-editor acknowledgement. Campaign profiling is inherited and managed by the campaign creator; standalone shared profiling remains host-administrator controlled. Confirmed missing profiles yield ordinary maturity results without profiling evaluation.


Personal collaboration invitations retain a recipient account ID once known,
separate from `acceptedBy`. Known recipients bind at issuance; registration binds
email-only invitations. Discovery/acceptance follows that ID even after an email
change. A replacement account using the old address cannot inherit the grant.
Pending invitations for rejected registrations close as `ACCOUNT_REJECTED`.
