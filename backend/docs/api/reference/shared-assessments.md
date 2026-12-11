# Organization practice editing and collaboration

[API index](../README.md) · [Canonical creation, metadata and submission](assessments.md) · [Workflow](../workflows/assessments.md)

Every live assessment uses this engine. Respondents require current organization/grant access, editable availability/lifecycle, module eligibility and a valid practice lease. In open mode `canEditAllModules=true`; strict mode requires an explicit assignment, including for administrators. Creator/evaluator authority alone never grants respondent writes. Only host organization administrators manage metadata and submit.

Canonical responses include organization ownership, immutable creator attribution, metadata/collaboration revisions, availability, explicit assignment mode and viewer permissions. New organization work starts open. V70 preserves strict mode for existing shared work with explicit assignments and opens other work. Each activation starts empty and fences previous editing sessions. Deployment and application-database migration remain separate release steps.

`POST /assessments/organization` requires `{maturityModelId,name,context?,operationKey}`; `/shared` is an identical alias. `/convert-to-shared` is retired with `410 INDIVIDUAL_ASSESSMENTS_REMOVED`. Visible discovery uses organization/grants and deduplicates overlapping access. Every private response uses `Cache-Control: no-store`.

## GET /api/v1/assessments/{id}/collaboration

Any authorized reader. No body. Returns collaboration `State` for an organization
assessment, including `moduleAssignmentsEnabled`, `collaborationRevision`, `contributors`,
`assignments`, and occupied `practices`. Other readers receive empty
`eligiblePeople`/`invitations` and no assignee email; module assignment does not independently grant reading.

`contributors` groups historical saved work by `moduleId`. Each group contains
`people` (`userId`, `name`, `organizationName`, `accountDeleted`, `firstContributedAt`,
`lastContributedAt`) and `historicalAttributionIncomplete`. Contributor email is
never returned. Live names reflect renames; deleted accounts use retained display
snapshots. Contributions survive grant/access removal and deletion, confer no
permissions, and include committed answer, justification and evidence changes,
including removals. No-op snapshots, viewing, leases/heartbeats, metadata and evaluator
changes do not count. V70 backfills original and consumed audit events; modules
with unreliable historical attribution carry the incomplete marker. Reading Team
uses the indexed projection, not full audit history. When mode is off, assignments
are returned as an empty list regardless of historical work.

## PUT /api/v1/assessments/{id}/module-assignment-mode

Host administrator in editable lifecycle. JSON: `{"enabled":true,"revision":0}`.
Returns `{"assessment":AssessmentResponse,"collaboration":State}`. A transition
closes respondent sessions, clears active assignment rows, changes mode, increments
collaboration revision and records before/after audit in one transaction.
Activation always starts empty; nobody, including admins, can edit until assigned.
Disabling restores editing for current authorized collaborators. Repeating the
current desired mode with the current revision preserves existing assignments and
revision. Missing revision/enabled is `400 ASSESSMENT_RESPONSE_INVALID`; a stale
revision is `409 COLLABORATION_STALE`, with no writes. Old practice tokens stay fenced
after disabling and re-enabling. Review the refreshed state before retrying.

## PUT /api/v1/assessments/{id}/details

See [canonical metadata](assessments.md#put-apiv1assessmentsiddetails). The old `/shared-details` spelling delegates identically.

## PUT /api/v1/assessments/{id}/modules/{moduleId}/assignees

Host administrator, editable organization work. JSON: `{"userIds":[12,13],"revision":1}` is the complete
desired assignee set for this module; `[]` clears it. All assignees need current
reading access and approved active accounts. Several may share a module. Removing
an assignment closes its affected practice sessions while retaining content.
Returns updated `State`. Administrators may explicitly assign themselves.
Enabled mode is required (`409 MODULE_ASSIGNMENTS_DISABLED`). Hidden or out-of-model
modules and ineligible people are rejected. Stale revision returns `409 COLLABORATION_STALE`;
an unchanged complete set with the current revision is a no-op. Changes increment
the revision and audit previous/next IDs. Selected organizations are locked before
the assessment, then actor/selected users in ascending ID order, so removal during
selection cannot introduce stale authority.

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
In open mode they can immediately edit available modules; in strict mode host administrators choose assignees. Returns `Invitation`.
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

No body. Editable organization assessment, eligible module, valid read grant and satisfied
module prerequisites required. Atomically acquires a practice, returning `Lease`.
A practice has one editor; a user has one active practice across all assessments,
including other browser tabs. A competing request returns `409` naming the editor
or instructing the user to leave their current practice. There is no takeover.
Timeout is `app.shared-assessments.lease-seconds` (default 90, minimum 30); the UI
heartbeats every 25 seconds. Expired tokens are permanently fenced by fresh tokens.

## PUT /api/v1/assessments/{id}/practices/{practiceId}/lease

JSON: `{"token":"the-acquired-token"}`. Rechecks reading, explicit mode/module eligibility, prerequisites, account and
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

## POST /api/v1/assessments/{id}/submit

Host administrator, editable organization work. JSON:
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
evidence, accepted responses and reviewer feedback; eligible open-mode collaborators or strict assignees with fresh
leases correct it, and only host administrators resubmit it.

Personal full-snapshot/reset/deletion and direct evidence-mutation endpoints return `410 INDIVIDUAL_ASSESSMENTS_REMOVED` for every engine flag. Whole-assessment destructive shared actions are
excluded. Organization-mode campaigns reuse these operations; assignment identity, deadline
policy and creator reporting are defined in the [campaign API](campaigns.md).


V65: shared submission also accepts `acknowledgeMissingProfile`. An administrator must explicitly confirm missing-profile submission; otherwise `PROFILE_CONFIRMATION_REQUIRED` is returned. This is independent of active-editor acknowledgement. Campaign profiling is inherited and managed by the campaign creator; standalone shared profiling remains host-administrator controlled. Confirmed missing profiles yield ordinary maturity results without profiling evaluation.


Personal collaboration invitations retain a recipient account ID once known,
separate from `acceptedBy`. Known recipients bind at issuance; registration binds
email-only invitations. Discovery/acceptance follows that ID even after an email
change. A replacement account using the old address cannot inherit the grant.
Pending invitations for rejected registrations close as `ACCOUNT_REJECTED`.

Grant decisions/revocations increment collaboration revision; repeated decisions do not. Submission requires host authority and complete saved content, independently of the administrator’s module assignments.


## Organization campaign availability (V72)

Campaign inclusion and current-round acceptance are independent of assessment lifecycle and organization closure. Removed/reacceptance-pending work denies content through every authority (`CAMPAIGN_PARTICIPATION_INACTIVE`); finalized/archive work is read-only. Closed hosts deny ordinary content while accepted included campaign results remain reportable. See the [organization campaign API](campaigns.md) for same-ID restoration, frozen summaries and separate reviewed cleanup. Account creation never claims unbound legacy campaign emails.
