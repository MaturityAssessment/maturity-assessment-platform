# Organization assessments

[API index](../README.md) · [Workflow](../workflows/assessments.md) · [Practice and collaboration contract](shared-assessments.md)

All assessment content requires completed account setup, platform approval and active access in the caller's fixed organization. The assessed organization owns the work; creator identity is immutable historical attribution. Evaluator authority remains separate from respondent editing.

## POST /api/v1/assessments/organization

Only an active host organization administrator may create work. Send JSON:

```json
{"maturityModelId": 3, "name": "Quarterly capability review", "context": "Optional context", "operationKey": "d62eacbd-dd10-43af-9295-01d4b820e7ae"}
```

Returns `200 AssessmentResponse`, including the exact ID, organization, creator snapshot, availability and viewer permissions. No organization/campaign/user field is accepted. Names are required, trimmed, at most 255 characters and unique case-insensitively across all direct history in the organization. Campaign names are exempt. Multiple distinct names for the same model/version are supported. Activity is rechecked under a model row lock; existing work keeps its pinned model version.

The UUID key identifies a request, including retries after a lost response. Repeating the same request returns the original ID after current authority is rechecked, including after model deactivation. A changed body with the same key returns `409 OPERATION_KEY_CONFLICT`. Name conflicts return `409 ASSESSMENT_NAME_EXISTS`; invalid names return `400 ASSESSMENT_NAME_INVALID`; inactive models return `409 MODEL_VERSION_NOT_ACTIVE`.

`POST /api/v1/assessments/shared` is a compatibility alias with the identical request and authority.

## PUT /api/v1/assessments/{id}/details

Host administrators update editable assessment metadata with `{revision, name, context, referenceDate, profilingAnswers}`. `revision` is the current `metadataRevision`. Returns the canonical response. A stale revision returns `409 ASSESSMENT_DETAILS_STALE` without changes; rename applies the same direct-name rule as creation. Profiling is locked after first submission. `/{id}/shared-details` is an identical compatibility alias.

## GET /api/v1/assessments/{id}/submission-review

Host organization administrators in an editable lifecycle; no body. Returns
`200 {assessment, activeEditors, reviewToken}` with `Cache-Control: no-store`.
`assessment` is the canonical persisted response including evidence;
`activeEditors` contains practice/editor IDs, names, expiry and lease revision.
The opaque token identifies this assessment's saved answers, evidence (including
file identity and references), correction state, model definition, profile and
reference date. Opening review does not acquire a lease or change content/status.
Heartbeats and unrelated collaboration changes do not invalidate the token.

Save and release the current practice before requesting review. Display the
snapshot to the submitting administrator. Fetching newer content must require
another deliberate review and final Submit action, not an automatic POST retry.

## POST /api/v1/assessments/{id}/submit

Host administrators submit `{reviewToken, acknowledgeActiveEditors, acknowledgeMissingProfile}`
JSON. Obtain the token from the review operation above. Missing tokens return
`400 ASSESSMENT_REVIEW_REQUIRED`; changed or invalid tokens return
`409 ASSESSMENT_REVIEW_STALE` without changing status or closing editing sessions.
The freshness check and submission run under the same assessment lock: a save
that commits first requires another review; a submission that commits first
closes leases and rejects delayed writes. Active editors still require explicit
acknowledgement (`409 ACTIVE_EDITORS_ACKNOWLEDGEMENT_REQUIRED`). Unsaved work is
excluded. Required answers/evidence, prerequisites, profiling confirmation and
returned corrections retain their normal validation. Success closes every lease
atomically and returns `COMPLETED` for automatic models or `PENDING_REVIEW` for
manual models. `/{id}/shared-submit` enforces the identical contract, including
the required review token. Clients must update their submission payloads.

## Practice request

All live organization work uses the [same practice lease and multipart save](shared-assessments.md#put-apiv1assessmentsidpracticespracticeid). A read grant or creator snapshot never substitutes for current module eligibility and a lease. An open assessment permits every eligible respondent to edit; strict assessments require explicit module assignment, including for administrators.

## Multipart request

Send `practice` JSON containing `{token, revision, questionResponses, respondentUpdatedResponseKeys}` plus required `evidenceMetadata` and optional paired `evidenceFile`/`evidenceFileKey` fields. The payload replaces only that leased practice, preserving other practices. Keep the assessment ID and pinned model version in navigation. Evidence notes, URLs, source dates, named requirements and retained file IDs follow the [evidence reference](evidence.md).

## Retired personal writes

Each route below returns `410 INDIVIDUAL_ASSESSMENTS_REMOVED` before processing content/files. No draft is created/reset/converted, no answer snapshot is applied, and no files are scheduled for deletion:

- `POST /api/v1/assessments` (multipart).
- `POST /api/v1/assessments/drafts` (JSON or multipart).
- `PUT /api/v1/assessments/drafts/by-model/{maturityModelId}`.
- `PUT /api/v1/assessments/drafts/{draftId}`.
- `POST /api/v1/assessments/drafts/{draftId}/submit`.
- `PUT /api/v1/assessments/drafts/{draftId}/reset`.
- `POST /api/v1/assessments/{id}/convert-to-shared`.
- `DELETE /api/v1/assessments/{id}`.

## Discovery and exact reads

| Route | Behavior |
| --- | --- |
| `GET /api/v1/assessments/visible` | Organization and accepted person/organization grants, deduplicated by ID; canonical permissions and attribution. |
| `GET /api/v1/assessments` or `/organization` | Compatibility discovery using the same organization/grant boundary. |
| `GET /api/v1/assessments/{id}` | Exact assessment, subject to current content/reviewer access. |
| `GET /api/v1/assessments/drafts` | Accessible `DRAFT` rows. |
| `GET /api/v1/assessments/drafts/by-model/{maturityModelId}` | Reads a single accessible instance only; zero gives 404, several give `409 ASSESSMENT_SELECTION_REQUIRED`. |
| `GET /api/v1/assessments/drafts/by-model-lineage/{maturityModelId}` | All accessible instances/versions in that model lineage for an explicit picker. |
| `GET /api/v1/assessments/all` or `/pending` | Existing curator/admin review scope, subject to availability. |

List/history reads never create, claim, reset or convert work. Exact-ID bookmarks, including `draftId`, remain supported. Model-only legacy URLs open an explicit picker. Removed/closed content is denied, while legacy individual campaign content is read-only and retains its lifecycle.

## PUT /api/v1/assessments/{id}/evaluation/reviews

Save a partial set of reviewer decisions without completing the assessment.

**Access:** Curator/admin. **Request:** Numeric ID; JSON [ManualEvaluationRequest](#review-request)
with optional `questionEvaluations` entries and `evaluatorInsight`. An empty or omitted
review map saves remarks only, including when there are no answered questions.
Existing other reviews are retained. Send the desired insight explicitly; omitting
it clears the saved insight.
**Response:** AssessmentResponse remains `PENDING_REVIEW`.
**Errors:** `409` unless pending review; `400` for auto-evaluated models, invalid
review keys/status/scores or text limits.

## PUT /api/v1/assessments/{id}/evaluation/finish

Finish using already persisted reviews and recalculate results.

**Access:** Curator/admin. **Request:** Numeric ID; optional JSON body containing
`evaluatorInsight`, for example `{"evaluatorInsight":"Review complete."}`.
Incoming `questionEvaluations`/`manualScores` are not applied here; save reviews first.
**Response:** AssessmentResponse becomes `COMPLETED`.
**Errors:** `409` unless pending; `400` for an auto-evaluated model, unclassified
reviewable content, unresolved flags, missing required scores/notes, or invalid insight.
Send the desired insight explicitly; omitting it clears the saved insight.

## PUT /api/v1/assessments/{id}/evaluation/send-back

Return a pending assessment to its respondent for corrections.

**Access:** Curator/admin. **Request:** Numeric ID; optional JSON `evaluatorInsight`.
Uses saved reviews; it does not apply incoming review entries.
**Response:** `CHANGES_REQUESTED`; flagged rows get `respondentUpdated: false`.
**Errors:** `409` unless pending; `400` for auto-evaluated models, no saved flags,
or a flagged item without a reviewer note. Omitted insight clears the saved insight.

## PUT /api/v1/assessments/{id}/evaluate

One-step manual evaluation and completion, retained alongside the staged workflow.

**Access:** Curator/admin. **Request:** Numeric ID; JSON ManualEvaluationRequest.
Provide a complete `questionEvaluations` map for all reviewable content. A legacy
`manualScores` map is also accepted when the review map is empty.
**Response:** Recalculated `COMPLETED` assessment.
**Errors:** `409` unless pending; `400` for empty evaluation, auto-evaluated model,
missing classifications/scores/notes, invalid keys, or flags left unresolved.

## PUT /api/v1/assessments/{id}/complete

Compatibility completion for an assessment with no required review content.

**Access:** Curator/admin. **Request:** Numeric ID; optional JSON `evaluatorInsight`.
**Response:** `COMPLETED` assessment.
**Errors:** `409` unless pending; `400` if answered questions require
classification. This is not a shortcut around the review workflow, even if reviews
have already been saved; use `/evaluation/finish` for reviewed content.

## POST /api/v1/assessments/{id}/agent-evaluation/draft

Generate suggested reviews with the configured local evaluation agent.

**Access:** Curator/admin. **Request:** Numeric assessment ID; no body.
**Response:** `200` [AgentEvaluationDraftResponse](#agent-draft-response).
Suggestions are not saved as reviewer decisions and do not change assessment status.
**Errors:** `404` assessment/model absent; `409` unless pending review; `400` for
auto-evaluated/missing model; `502` invalid/upstream agent output; `503` agent
disabled, unconfigured, or unreachable. These use `REQUEST_REJECTED` error bodies.

## GET /api/v1/assessments/{id}/open-answers

**Access:** Curator/admin. **Request:** Numeric ID; no body.
**Response:** `200`, map of response keys to answer values, for example
`{"engineering_delivery_12_42":1}`. Despite the route name, the current
implementation returns all persisted response values, not only open-answer text.
**Errors:** Missing assessment currently returns `500`.

## DELETE /api/v1/assessments/{id}

Retired: `410 INDIVIDUAL_ASSESSMENTS_REMOVED`, with no content/file changes. This update adds no organization assessment deletion operation.

## Assessment response

| Fields | Meaning |
|---|---|
| `id`, `maturityModelId`, `maturityModelVersion`, `domainName` | Assessment and model identity |
| `status`, `isCompleted` | `DRAFT`, `PENDING_REVIEW`, `CHANGES_REQUESTED`, or `COMPLETED`; completion flag |
| `overallAverage`, `overallPercentageScore`, `overallMaturityLevel` | Server-calculated results; drafts start at 0/0/`Draft` |
| `evaluatorInsight` | Reviewer summary, nullable |
| `questionEvaluations` | Map containing respondent answers and review state |
| `evidence` | [EvidenceDTO array](evidence.md#evidence-response); populated by detail and evidence workflows, not all lists |
| `dimensionResults` | Dimension result array |
| `createdAt`, `updatedAt` | Local date/time strings |
| `userEmail`, `userId` | Respondent user identity when populated |
| `campaignId`, `campaignName`, `campaignParticipantId` | Campaign association when present |

Each `questionEvaluations` entry contains `id`, `responseKey`, `questionId`,
`response`, `initialScore`, `respondentJustification`, `validationStatus`,
`manualScore`, `reviewerNote`, `respondentUpdated`, `createdAt`, and `updatedAt`.
Review status can be null before classification. Read answers from this map;
responses do not expose the legacy top-level `responses` map.

For Multiple Selection, `response` preserves the selected-index array, including
`[]`. At submission, `initialScore` is calculated as
`sum(selected rawValue) / sum(all rawValue)`; it is separate from the saved answer.
Restore selections from `response` when resuming an assessment.

Example response excerpt:

```json
{
  "id": 25,
  "maturityModelId": 1,
  "status": "DRAFT",
  "isCompleted": false,
  "questionEvaluations": {
    "engineering_delivery_12_42": {
      "questionId": 42,
      "responseKey": "engineering_delivery_12_42",
      "response": 1,
      "validationStatus": null,
      "manualScore": null,
      "reviewerNote": null
    },
    "engineering_delivery_12_43": {
      "questionId": 43,
      "responseKey": "engineering_delivery_12_43",
      "response": [0, 2],
      "initialScore": null,
      "validationStatus": null,
      "manualScore": null,
      "reviewerNote": null
    }
  },
  "evidence": []
}
```

Dimension result fields: `dimensionId`, `dimensionName`, `dimensionDescription`,
`averageScore`, `percentageScore`, `maturityLevel`, `maturityLevelNumber`,
`totalQuestions`, and `totalScore`.

## Review request

`ManualEvaluationRequest` contains optional `manualScores` (legacy map of response
key to numeric score), `questionEvaluations`, and `evaluatorInsight` (max 2,000
characters). Use `questionEvaluations` for new integrations:

```json
{
  "questionEvaluations": {
    "engineering_delivery_12_42": {
      "questionId": 42,
      "validationStatus": "ACCEPTED",
      "manualScore": null,
      "reviewerNote": "Evidence supports the answer."
    }
  },
  "evaluatorInsight": "Review in progress."
}
```

Keys identify answered questions; they are not evidence
IDs. When supplied, `questionId` must match the key. Statuses are `ACCEPTED`,
`ADJUSTED`, `FLAGGED`; progress saves can leave classification null.
Finalization requires all answered questions to be classified,
no flags, a manual score for adjusted or answered open questions, and a note for
adjustments. Flagged items need notes before send-back. Notes are limited to
2,000 characters. Save the intended `evaluatorInsight` each time; omission clears it.

| Question type | Manual score contract |
|---|---|
| Boolean | 0 or 1 |
| Multiple choice | A configured option score in 0–1 |
| Multiple Selection | Finite normalized number in 0–1; supply the adjusted score, not raw values or option indexes |
| Scale, numeric, percentage | Normalized number in 0–1 |
| Open answer | Integer level from 1 through the model's maximum level |
| Other types, when a score is supplied | Integer level from 1 through the model's maximum level |

## Agent draft response

Top-level fields: `assessmentId`, `generatedAt`, `model`, `confidence`, `summary`,
`finalRemarks`, `questionEvaluations`, `warnings`, `nextSteps`, `documentSummaries`,
and `processingNotes`.

Document summaries include `referencedQuestionIds`, the optional explicit question
references on each practice-owned evidence item. Agent prompts distinguish those
links from the full practice context; references do not change which answers
require review or count as evidence requirements.

Suggested review entries have `questionId`, `validationStatus`, `manualScore`,
`reviewerNote`, `confidence`, and `rationale`. Warnings contain `severity`,
`questionId`, `responseKey`, `message`, and `recommendation`. Document summaries
contain `evidenceId`, `practiceId`, `evidenceType`, `fileName`, `urlHost`, `urlPath`,
`summary`, `extractedCharacters`, `truncated`, and `warning`. Inspect suggestions
and submit selected decisions through `/evaluation/reviews` before finishing.

## Evidence lifecycle and reference date

Assessment requests accept `referenceDate` as an ISO date on or before today (UTC).
It defaults to the creation date for new assessments and stays fixed when omitted
on later saves. Respondents can edit it while the assessment permits response edits.
Responses include `referenceDate` and `referenceDateInferred`; the latter identifies
legacy dates inferred from creation rather than explicitly recorded. Echoing an
unchanged inferred date does not silently confirm that migration assumption.

Responses also contain two derived summaries:

- `historicalEvidenceValidity`: evaluated against the assessment's `referenceDate`.
- `currentEvidenceFreshness`: evaluated against today's UTC date.

Each summary contains `evaluatedOn`, `calculatedAt`, `nextRefreshAt` (nullable), counts
of required, outdated, unknown-date and missing indicators, and `indicators` with
practice/requirement names, satisfaction, effective maximum age, validity date and
individual record statuses. `OUTDATED` never means unsatisfied. Optional indicators
are included in details but do not contribute to required-indicator warning counts.
Hidden modules and practices without active questions are excluded.

Current freshness is recalculated on reads without persisting flags or writing to
assessments. List/detail responses use `Cache-Control: no-store`. The dashboard
refreshes silently on focus/visibility and at the next transition or UTC midnight;
it stops timers while hidden and displays refresh errors without discarding results.
Historical scores and completion stay unchanged as time passes. Editing evidence
or the reference date reevaluates validity, without automatically changing scores;
the evaluator remains responsible for evidence-based manual score adjustments.

## Assessment activity logs

`GET /api/v1/assessments/{id}/logs?page=0` returns `{ "entries": [...], "hasMore": false }`.
Pages contain up to 50 records, ordered by UTC `occurredAt` and ID, newest first.
Owners and evaluators use the same access rules as the assessment detail endpoint.
Campaign respondents use `GET /api/v1/campaign-response/{campaignId}/logs?page=0`,
which requires an active invitation for the signed-in account. Negative pages return `400`.
Both endpoints return `Cache-Control: no-store`. The optional `category` parameter
accepts `ALL` (default), `LIFECYCLE`, `STATUS_UPDATES`, `RESPONDENT`, `EVALUATOR`, or `EVIDENCE`.
Categories filter before pagination. Lifecycle contains creation, submission,
resubmission, reset, completion, send-back, and generic status transitions. It
always covers the whole assessment, independently of hierarchy parameters.
`STATUS_UPDATES` supplies Home with assessment creation, campaign acceptance,
team joins, module assignment changes, submission, resubmission, requested changes,
and completed evaluations. Answer edits and other detailed changes are excluded
before pagination so they cannot hide these updates.
Respondent/evaluator change views exclude lifecycle and evidence events; Evidence
contains evidence events. The Logs UI highlights milestones and shows before/after
status badges, while keeping detailed changes in compact expandable rows.
 Optional filters `dimensionId`
(public dimension code), `moduleCode`, `practiceId`, and `questionId` scope history
**before pagination** to the assessment's exact model. Modules require a dimension;
practices require a module. Question-only requests remain supported for older clients.
In views other than Lifecycle, the UI enables each selector only after its parent is selected, lists only that
parent's children, and clears descendants when a parent changes.

Dimension/module/practice filters include descendant question events and evidence
for those practices. A question filter includes its question events, evidence
explicitly referencing it, and general practice evidence with no question references.
Evidence is matched against both before and after snapshots, preserving removals
and edits that unlink a question. Evidence explicitly linked only to other questions
is excluded. Assessment lifecycle events appear in All activity when hierarchy filters are cleared,
and always in the dedicated Lifecycle view.

Example: `GET /api/v1/assessments/23/logs?dimensionId=D1&moduleCode=M1&practiceId=101&questionId=1001&page=0`.
The compact Logs view shows the full public code path; question text and before/after
values expand inline. V52 indexes target history reads; these filters require no
additional migration.

Each entry includes `assessmentId`, `actorUserId`, optional `actorCampaignParticipantId`,
snapshotted `actorName`/`actorEmail`, `actorRole`, `action`, `targetType`, `targetId`,
`targetLabel`, `beforeValue`, `afterValue`, and `occurredAt` (ISO 8601 with UTC offset).
`actorUserId` always identifies a normal platform user. `actorCampaignParticipantId`
is optional campaign membership context, not a second identity type. The actor role identifies `RESPONDENT` or `EVALUATOR` as the person's role in the
action, independently of platform permissions. Evaluator records identify the actual
signed-in reviewer; they do not inherit the respondent's campaign membership ID.

Logged actions cover assessment creation, submission/resubmission, draft resets,
reference date changes, answer additions/changes/removals, justification edits,
evidence additions/updates/removals, and confirmations that requested changes were
addressed. Evidence snapshots retain metadata and question references; file contents
and private storage paths are excluded. Historical answer labels are stored alongside
raw values and selected option indexes. Removed answers and evidence retain their
history while the assessment exists; deleting the assessment cascades its history.

Entries are append-only through the application, saved in the same transaction as
the change. Rejected saves create no history, and unchanged autosaves produce no
entries. Evaluator records cover question classifications, manual scores, reviewer
notes, overall remarks (including clearing text), completion, and returning an
assessment for corrections. A question save produces one `QUESTION_REVIEW_CHANGED`
entry with its review fields before/after. Remarks use `EVALUATOR_REMARKS_CHANGED`;
review transitions use `EVALUATION_COMPLETED` and `CHANGES_REQUESTED`, including
before/after status and result values. Finishing from saved progress does not
repeat unchanged question edits. Unsaved agent suggestions are not audit events;
changes imported and saved by an evaluator follow the same review logging path.
Question events share the existing hierarchy filters and row shortcuts.
Existing assessments start collecting
history with their next change; past activity is not reconstructed. The frontend
presents these records as readable sentences and before/after details in the Logs tab.

## Completion and withheld scores

Submission and final evaluation populate `includedCount`, `coverage`, and
`scoreState` on the assessment and on each dimension result. Metrics are
percentages (0–100). `elementResults` stores the evaluated snapshot for every
visible question, practice, module, dimension and global result, with public
location codes, the question's `responseKey`, `name`, `state`, nullable
`normalizedScore` (0–1), `includedCount`, and `coverage`.
Participating question rows also expose nullable `visible` and `scoreSource`
(`respondent` or `default`). Hidden questions with a configured default have
`visible: false`, a computed score, and no respondent evaluation row. They count
in aggregation/completion and score/state gates. Hidden questions without a
default are omitted. Visible optional unanswered questions retain their completion
weight. See [question branching](maturity-models.md#question-branching-v59).

A `withheld` result has null score and maturity-level fields. Do not interpret
those nulls as zero or Level 1. Withheld scores are excluded from aggregation;
withheld children contribute zero to parent completion percentages. States
`unanswered` and `unscored` describe questions without an answer or usable score.
An answered question awaiting review still counts as answered for completion.
Existing assessments have null metrics until evaluated again. See the
[gating calculations](../../../../docs/gating-rules.md) for formulas and defaults.

`flagForReview` is an additional stored element/dimension state. It retains its
score, maturity level, aggregation contribution and completion contribution, and
also matches a child-state rule testing `computed`. It has no review-workflow
consequence. Withholding takes precedence when multiple gating effects apply.

## Assessment profiling and target comparison

Ordinary requests accept optional `profilingAnswers`, mapping profiling question
IDs to option IDs from the model's
[`targetProfiles`](maturity-models.md#target-profiles). These answers are separate
from `questionResponses` and never affect scoring or questionnaire applicability.

```json
{"maturityModelId":18,"questionResponses":{},"profilingAnswers":{"context":"yes"}}
```

Draft saves accept partial paths. Send all current profiling answers: omitted/null
preserves saved answers, while `{}` clears a draft's path. Unknown options and
answers outside the selected path return `400 INVALID_TARGET_PROFILES`. Prune
later answers when changing an earlier choice. The server resolves applicability;
clients cannot assign an arbitrary profile ID. A terminal `none` destination completes the path without selecting a profile.
Missing, incomplete and no-match profiling require explicit
`acknowledgeMissingProfile: true` on submission/resubmission; otherwise the server
returns `400 PROFILE_CONFIRMATION_REQUIRED`. Confirmation preserves ordinary
answer/evidence/deadline/correction validation.

Profiling locks at first submission. Correction saves/resubmissions must omit the
field or resend the same answers; changes return `400 PROFILING_LOCKED`. Start
Over clears standalone profiling and comparison. Campaigns inherit their creator-selected
profile snapshot; respondents cannot override it with profiling answers. See
[campaign target profiles](campaigns.md#campaign-target-profiles).

`AssessmentResponse` adds nullable `profiling` and `targetProfileComparison`:

```json
{
  "profiling": {
    "complete": true, "answers": {"context":"yes"},
    "profileId": "regulated", "profileName": "Regulated organization"
  },
  "targetProfileComparison": {
    "status": "MET", "reason": null,
    "profileId": "regulated", "profileName": "Regulated organization",
    "requirements": [{
      "elementType": "dimension", "dimensionCode": "D01_GOV", "moduleCode": null,
      "name": "Governance", "target": 0.6, "actual": 0.75, "status": "MET", "reason": null
    }]
  }
}
```

Comparison is saved with final results on automatic completion and both manual
completion paths, including both campaign modes. It is null before completion
and when no actual profile applies. A custom campaign profile can apply even when
the underlying model has no standalone profiling configuration. Historical
assessments are not recomputed.

Dimension/module comparisons use final normalized element snapshots after gates
and score limits. Overall requirements use `elementType: "overall"`, null hierarchy
codes, and numeric model levels for target/actual. Comparisons are inclusive;
omitted optional targets impose no requirement.

- Any failed requirement yields `NOT_MET`, including when another is unavailable.
- If none fails but a required score is missing, withheld, or flagged for review,
  the outcome is `NOT_EVALUATED`. Unavailable rows have `actual: null` and reason
  `SCORE_UNAVAILABLE` or `REVIEW_REQUIRED`; they never become zero.
- Otherwise all configured requirements met yields `MET`.
- No actual profile yields `targetProfileComparison: null`; screens and exports
  omit the comparison section. A valid profile with no requirements yields
  `NOT_EVALUATED / NO_REQUIREMENTS`. Unavailable required scores for an actual
  profile still produce a saved `NOT_EVALUATED` comparison. Legacy stored reason
  values are not an instruction to block confirmed missing-profile submissions.

The respondent results view and individual PDF/Excel reports include the saved
comparison. Reports also include profiling question/answer labels.

## Organization work and dashboard discovery

All respondent editing uses practice saves, regardless of the retained compatibility `shared` flag. Visible lists carry `permissions`, `moduleAssignmentsEnabled`, `collaborationRevision`, `availability`, stable organization ownership and `creator: {userId, name, accountDeleted}`. `canEditAllModules` represents open editing; `assignedModuleIds` applies only in strict mode. `canDelete` is false. Attribution never grants authority.

## Consecutive activity consolidation (V63)

Immediately consecutive content edits to the same target by the same user and
actor role consolidate when the gap is strictly less than five seconds
(`app.audit.consolidation-millis`, default `5000`). Another actor, target or lifecycle
entry breaks the chain. The new visible entry retains the original before-value
and latest after-value. Its insertion and the older entry's `consumed_by_id` link
commit together; rollback leaves the prior entry visible. Original snapshots are
retained in storage. Both filtered and unfiltered history omit consumed entries
before pagination. Existing history is not retroactively consolidated.


## Optional target profiles and submission confirmation

For every live direct or organization campaign assessment, submitting without an actual selected profile requires `acknowledgeMissingProfile: true`. Canonical submission carries this boolean alongside `acknowledgeActiveEditors`. Personal multipart submission is retired. Without acknowledgement the server returns `400 PROFILE_CONFIRMATION_REQUIRED` and keeps the assessment editable. Clients must ask the submitting person to confirm before setting the flag, including on resubmission.

Missing/incomplete/no-match profiling no longer blocks a confirmed submission. Normal maturity scoring proceeds; `targetProfileComparison` is null when no profile applies. Valid profile comparisons are unchanged. Standalone profiling answers still lock after first submission. Campaign profile definitions are inherited from campaign configuration and cannot be overridden by respondent profiling answers. `AssessmentResponse.targetProfile` contains the inherited campaign definition; standalone selection continues to use `profiling`.

### Ownership/access foundation

Responses add `creator: { userId, name, accountDeleted }`, `assessedOrganizationId`, `assessedOrganizationName`, `availability`, `moduleAssignmentsEnabled`, `collaborationRevision`, and viewer permissions (`canRead`, `canManage`, `canSubmit`, `canEditResponses`, `canEditAllModules`, `assignedModuleIds`, `canDelete=false`). Creator snapshots never authorize an operation. Null live creators remain discoverable by organization/grant and exact ID. Reviewer lists/details use the same content-availability boundary; lifecycle and existing IDs/revisions remain stable.

Host closure and current campaign revocation deny content even through reviewer/external grants. Future campaign states are supplied by plan 05. New work starts open; V70 preserves strict mode for configured existing shared work and opens previously unassigned work. Host administrators can enable/disable assignments through the revision-checked [collaboration API](shared-assessments.md). Personal start/submission/reset/delete writes are retired. Model-only compatibility reads require explicit selection when several instances exist.


## Organization campaign availability (V72)

Campaign inclusion and current-round acceptance are independent of assessment lifecycle and organization closure. Removed/reacceptance-pending work denies content through every authority (`CAMPAIGN_PARTICIPATION_INACTIVE`); finalized/archive work is read-only. Closed hosts deny ordinary content while accepted included campaign results remain reportable. See the [organization campaign API](campaigns.md) for same-ID restoration, frozen summaries and separate reviewed cleanup. Account creation never claims unbound legacy campaign emails.

### Scoring calculation identity and units (V75)

Newly calculated results expose `overallNormalizedScore` (0–1), `overallPercentageScore` (0–100, one decimal), `overallAverage` (projected 1–N display score, one decimal), and `overallMaturityLevelNumber`/`overallMaturityLevel` (the separately awarded level). Dimension results add `normalizedScore` beside their existing display/percentage and award fields. Missing/withheld scores are null; zero remains a scored value.

Every parent aggregates finalized normalized child scores, never child awards or rounded projections. Snapshots optionally include `exactScore` as a numerator/denominator string for precise replay and boundary comparisons. `scoringCalculationIdentity` contains algorithm `version`, `modelFingerprint`, and `inputFingerprint`; original response identities, adopted override sources and profiling/target inputs participate in that identity. Old results can lack these additive fields and remain historical until explicitly repaired.

Automatic submission, immediate evaluation, saved/resumed review completion and correction resubmission use the same authoritative calculation. ACCEPTED objective responses retain authored automatic scores; ADJUSTED responses use the validated manual score. ACCEPTED non-N/A open answers use the manual maturity score. Configured N/A and hidden defaults remain normalized scoring inputs.

Item distributions use five normalized ranges with exclusive upper bounds except 100%, including zero and computed hidden defaults. They do not award question maturity levels. PDF/XLSX exports label normalized and manual maturity units separately. Campaign summaries aggregate canonical snapshots before display projection and retain informational flagged scores; target requirements keep their explicit review-required policy for flagged elements. Published/frozen reports remain historical snapshots.
