# Assessments

[API index](../README.md#endpoint-index) · [Assessment workflow](../workflows/assessments.md)

Sources: [controller](../../../src/main/java/com/master_thesis/maturity_assessment/assessments/controllers/AssessmentController.java),
[DTOs](../../../src/main/java/com/master_thesis/maturity_assessment/assessments/dto/),
[service](../../../src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentService.java),
[evidence workflow](../../../src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentEvidenceWorkflowService.java).

All operations require a bearer token. Success is `200` with
[AssessmentResponse](#assessment-response), unless an operation says otherwise.
Use the exact-draft write endpoints for individual work. Shared work uses the
[practice lease and scoped-write contracts](shared-assessments.md).
Use the exact-draft write endpoints for new individual clients. They preserve the assessment
ID across saves and submission and reject writes after the row stops being editable.

Modules with prerequisites remain locked until all referenced earlier modules in
the same dimension have complete required answers and evidence. Draft saves
retain unchanged content in a module that becomes locked, but reject new or
changed answers/evidence there. Submission also requires all prerequisites to be
complete. Violations return `400 MODULE_PREREQUISITES_INCOMPLETE`; no partial save
is committed. Optional unanswered questions do not block unlocking. See the
[model contract](maturity-models.md#model-contracts) for authoring rules.

## Assessment request

| Field | Contract |
|---|---|
| `maturityModelId` | Required numeric ID of the exact model version |
| `questionResponses` | Required object keyed by response key; `{}` is valid for an empty draft |
| `profilingAnswers` | Optional question-ID/option-ID map; see [profiling](#assessment-profiling-and-target-comparison) |
| `respondentUpdatedResponseKeys` | Optional array of response-key strings recording corrections to flagged items |

Each response entry contains required `questionId` and `response`, plus optional
`respondentJustification`. Single-choice (`multiple_choice`) answers also support
`choiceIndex`, the zero-based index in the question's choices. Send it with the
selected option's score as `response`; the server validates that they match and
returns `choiceIndex` in the question evaluation. This distinguishes options
with equal scores. Legacy answers without an index retain their score.
Omit unanswered questions instead of sending null or
blank answers. Text answers and justifications are limited to 10,000 characters.
The legacy top-level `responses` field is explicitly rejected.

Build keys from the full public model read:
`{dimension.id}_{module.code}_{practice.id}_{question.id}`. Practice and question
IDs are numeric database IDs, not editor codes. For example, dimension
`engineering`, module `delivery`, practice `12`, and question `42` give
`engineering_delivery_12_42`. Each key must match its supplied question ID and
belong to the selected model.

```json
{
  "maturityModelId": 1,
  "questionResponses": {
    "engineering_delivery_12_42": {
      "questionId": 42,
      "response": 1,
      "respondentJustification": "All changes receive a review."
    },
    "engineering_delivery_12_43": {
      "questionId": 43,
      "response": [0, 2]
    }
  },
  "respondentUpdatedResponseKeys": []
}
```

Use [question-type values](maturity-models.md#question-types). Boolean dependency
visibility recognizes numeric/string affirmative values and JSON `true`.
Evidence belongs to practices and uses `practiceId` in the metadata; it never
creates a question response.

For `multiple_selection`, send an array of unique zero-based indexes into that
question's `choices`, as for question 43 in the example. `[]` means “none apply”
and counts as an answer, including for a required question; omit an unanswered
question. Scalar scores, labels, duplicate indexes, fractional indexes, and
indexes outside the configured options are rejected with `400` on save or submit.
Use indexes from the assessment's exact model version; options with equal raw
values remain distinct choices.

For questions with `allowNotApplicable: true`, send `response: {"notApplicable": true}`
and omit `choiceIndex`. This distinct N/A answer is supported for every question
type, counts as an answer to required questions, and receives the curator's
`notApplicableScore` in 0–1. Disabled or malformed N/A answers are rejected on
save and submit. N/A does not activate dependent questions or waive practice
evidence requirements. Evaluation returns the same tagged response and its
normalized initial score; accepting N/A needs no manual score, including for
open answers. An adjusted N/A score must also be in 0–1.

Saves replace the complete answer map, not just changed keys. On returned
assessments, accepted answers and their justifications must remain unchanged.
Record flagged corrections in `respondentUpdatedResponseKeys`; submission fails
with `409` until every flagged item has been marked updated (in this request or
a previous save).

## Multipart request

| Part | Contract |
|---|---|
| `assessment` | Required JSON string using AssessmentRequest above |
| `evidenceMetadata` | JSON array of the complete evidence snapshot; required on exact-draft and campaign writes |
| `evidenceFile` | Optional repeated file part for new/replacement files |
| `evidenceFileKey` | Optional repeated string; pairs each file by position with a metadata `itemKey` |

Send `evidenceMetadata` as `[]` when no evidence is retained. Existing evidence
must be included using `evidenceId`; omitting it removes it. See
[upload/retention examples](evidence.md#upload-and-retain-evidence) and limits.

```bash
curl --fail-with-body -X PUT "$API_ORIGIN/api/v1/assessments/drafts/25" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -F 'assessment={"maturityModelId":1,"questionResponses":{"engineering_delivery_12_42":{"questionId":42,"response":1}}};type=application/json' \
  -F 'evidenceMetadata=[]'
```

Replace all IDs/keys with your model and draft. The example removes existing
evidence; use the real retained snapshot if the draft already has evidence.

## PUT /api/v1/assessments/drafts/by-model/{maturityModelId}

Ensure the current user has a `DRAFT` for an active model version.

**Access:** Authenticated. **Request:** Numeric model ID; no body.
**Response:** Existing draft, or a newly created empty draft, including evidence.
Repeated calls reuse the user's draft for that exact version.
**Errors:** `404` model missing; `409` model inactive. This endpoint finds `DRAFT`
rows, not `CHANGES_REQUESTED` rows; resume a returned assessment by its ID.

## PUT /api/v1/assessments/drafts/{draftId}

Save the exact draft's complete answer/evidence snapshot.

**Access:** Owner only, including for curator/admin callers.
**Request:** Numeric assessment `draftId`; required [multipart contract](#multipart-request).
**Response:** Same assessment ID, remaining `DRAFT` or `CHANGES_REQUESTED`.
**Errors:** `400` invalid data/model mismatch/evidence placement; `403` non-owner;
`404` missing draft; `409` non-editable state or changed accepted answers; upload
errors as described in [evidence](evidence.md).
Answer/evidence persistence runs in one transaction; a rejected snapshot is not
partially saved to the database.

## POST /api/v1/assessments/drafts/{draftId}/submit

Submit the exact draft and calculate its results.

**Access:** Owner. **Request:** Numeric draft ID; required multipart contract.
**Response:** Same ID with `COMPLETED` for auto-evaluated models or
`PENDING_REVIEW` for manual models.
**Errors:** Save errors above, plus `400` for missing visible required answers
or required evidence, and `409` for unresolved flagged corrections.
Retrying after a successful submission returns `409`; no fallback row is created.
If the client loses the success response, retrieve the assessment to inspect its state.

## PUT /api/v1/assessments/drafts/{draftId}/reset

**Access:** Owner. **Request:** Numeric draft ID; no body.
**Response:** Same draft ID with answers, evaluations, evidence, dimension results,
and evaluator insight cleared; draft scores reset.
**Errors:** `403` non-owner; `404` absent; `409` unless status is exactly `DRAFT`.
Returned assessments cannot be reset through this operation.

## POST /api/v1/assessments/drafts

Compatibility save that locates or creates a draft by user/model.

**Access:** Authenticated. **Request:** Two supported content types:

- `application/json`: AssessmentRequest; existing evidence is preserved.
- `multipart/form-data`: AssessmentRequest part plus optional evidence fields.
  Providing `evidenceMetadata` enables full-snapshot evidence replacement;
  omitting it preserves existing evidence and rejects file/key parts.

**Response:** Saved draft. **Errors:** `400` invalid request, question keys,
model or evidence data; `404` missing model in draft validation.
This route does not provide the exact-ID guarantees of `PUT /drafts/{draftId}`.
The old file-only contract is no longer accepted. Uploads require explicit
metadata containing `practiceId`; use exact-draft writes.

## POST /api/v1/assessments

Compatibility submission that locates or creates an assessment by user/model.

**Access:** Authenticated. **Request:** Multipart; `assessment` required,
`evidenceMetadata` optional, file/key parts optional. Metadata presence controls
snapshot versus compatibility evidence behavior as for the collection draft save.
**Response:** `COMPLETED` or `PENDING_REVIEW` AssessmentResponse.
**Errors:** `400` invalid response/evidence data or missing required content;
upload limits apply. Prefer exact-draft submission for stale-request protection.

## GET /api/v1/assessments

**Access:** Authenticated. **Request:** No body/filters.
**Response:** Array of the user's assessments across statuses, ordered newest
creation first, then ID descending. Invitation-only assessments have no user
owner and are accessed through campaign routes.

## GET /api/v1/assessments/drafts

**Access:** Authenticated. **Request:** No body/filters.
**Response:** Array of the user's `DRAFT` rows, ordered by latest update then ID
descending. Does not include returned (`CHANGES_REQUESTED`) assessments.

## GET /api/v1/assessments/drafts/by-model/{maturityModelId}

**Access:** Authenticated; own draft only. **Request:** Numeric exact model ID; no body.
**Response:** Existing `DRAFT` with evidence. Creates nothing.
**Errors:** `404` if no draft exists for that user/version.

## GET /api/v1/assessments/drafts/by-model-lineage/{maturityModelId}

**Access:** Authenticated; own drafts only. **Request:** Numeric model ID; no body.
**Response:** Array of `DRAFT` rows across that model's lineage, latest update/ID
first. Useful for discovering drafts on older versions; does not migrate them.
**Errors:** `404` if the selected model is absent.

## GET /api/v1/assessments/all

**Access:** Curator/admin. **Request:** No body/filters.
**Response:** AssessmentResponse array across users and statuses, including
respondent identity and campaign metadata when available. Evidence is not
automatically populated by this list endpoint.

## GET /api/v1/assessments/pending

**Access:** Curator/admin. **Request:** No body/filters.
**Response:** Array restricted to `PENDING_REVIEW`, latest update/ID first,
including respondent identity where available.

## GET /api/v1/assessments/{id}

**Access:** Owner or curator/admin. Evidence retrieval additionally denies
curator/admin access to another user's `DRAFT`, so that full-detail request
returns `403` even though the assessment service alone permits the role.
**Request:** Numeric assessment ID; no body.
**Response:** AssessmentResponse with evidence.
**Errors:** `403` non-owner/access denied; missing assessment currently returns
`500` from the generic service exception.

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

**Access:** Owner or curator/admin. **Request:** Numeric ID; no body.
**Response:** `204`, no body. Deletes the assessment and associated records;
the workflow schedules stored evidence files for deletion after commit.
**Errors:** Missing assessment and unauthorized ownership currently throw generic
exceptions and return `500`, rather than dedicated `404`/`403` responses.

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
accepts `ALL` (default), `LIFECYCLE`, `RESPONDENT`, `EVALUATOR`, or `EVIDENCE`.
Categories filter before pagination. Lifecycle contains creation, submission,
resubmission, reset, completion, send-back, and generic status transitions. It
always covers the whole assessment, independently of hierarchy parameters.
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

## Shared work and dashboard discovery

Use [shared assessment operations](shared-assessments.md) for visible discovery,
creation/conversion, accepted grants, assignments, metadata, leases, scoped writes
and persisted-only submission. Exact detail adds assessed-organization identity,
shared mode, creator/campaign context and viewer-specific permissions. Personal
by-model draft lookups exclude shared work. Legacy snapshot, direct evidence
mutation, reset and deletion routes cannot mutate shared work.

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

For every standalone or campaign, individual or shared assessment, submitting without an actual selected profile requires `acknowledgeMissingProfile: true`. Multipart routes carry this boolean inside the `assessment` JSON; shared submission carries it alongside `acknowledgeActiveEditors`. Without acknowledgement the server returns `400 PROFILE_CONFIRMATION_REQUIRED` and keeps the assessment editable. Clients must ask the submitting person to confirm before setting the flag, including on resubmission.

Missing/incomplete/no-match profiling no longer blocks a confirmed submission. Normal maturity scoring proceeds; `targetProfileComparison` is null when no profile applies. Valid profile comparisons are unchanged. Standalone profiling answers still lock after first submission. Campaign profile definitions are inherited from campaign configuration and cannot be overridden by respondent profiling answers. `AssessmentResponse.targetProfile` contains the inherited campaign definition; standalone selection continues to use `profiling`.

### Ownership/access foundation

Responses add `creator: { userId, name, accountDeleted }`, `assessedOrganizationId`, `assessedOrganizationName`, `availability`, `moduleAssignmentsEnabled`, `collaborationRevision`, and viewer permissions (`canRead`, `canManage`, `canSubmit`, `canEditResponses`, `canEditAllModules`, `assignedModuleIds`, `canDelete=false`). Creator snapshots never authorize an operation. Null live creators remain discoverable by organization/grant and exact ID. Reviewer lists/details use the same content-availability boundary; lifecycle and existing IDs/revisions remain stable.

Host closure and current campaign revocation deny content even through reviewer/external grants. Future campaign states are supplied by plan 05. Legacy shared endpoints retain strict assignments until plan 03's coordinated mode cutover. Legacy direct start, submission and reset require host management authority; organization assessments cannot be deleted through the old personal endpoint. The old draft-by-user/model selectors remain compatibility routes until plan 02.
