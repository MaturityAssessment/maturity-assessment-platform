# Assessment workflow

1. Browse permitted active maturity models. An active organization administrator creates a **named organization assessment** through `POST /api/v1/assessments/organization` with a fresh UUID `operationKey`. Keep the request/key together when retrying a network failure.
2. Discover accessible instances through `/assessments/visible` and open the chosen exact ID. Several named instances of one model/version may coexist; reading never creates or resets a draft.
3. Load that assessment's pinned model/version. Read-only viewers acquire no lease. Eligible respondents acquire a practice editing session, then send practice-scoped multipart saves with its token/revision. Different practices and assessments retain independent saved content.
4. Host administrators edit metadata/profiling with the expected metadata revision. Name conflicts stay inline without discarding form values. Profiling remains locked after first submission.
5. A host administrator saves and releases their practice, then opens `/assessments/{id}/submission-review`. Display the returned persisted assessment and explain its evaluation/profile outcome. The final `/assessments/{id}/submit` command includes its `reviewToken` and JSON acknowledgements. Active-editor warnings explain that unsaved work is excluded. If saved content changed, `409 ASSESSMENT_REVIEW_STALE` requires reviewing updated content before another deliberate final action. Submission validates required answers/evidence/prerequisites, freezes exactly the reviewed saved content and closes sessions atomically.
6. Automatic models complete; manual models enter review. Evidence, lifecycle, feedback, scores and assessment identity remain attached to that same ID.

The [assessment reference](../reference/assessments.md) documents canonical commands and retired routes. The [practice contract](../reference/shared-assessments.md) documents leases, evidence and collaboration invitations. Personal full-snapshot saves, model-only ensure/reset, conversion and deletion return `410 INDIVIDUAL_ASSESSMENTS_REMOVED`.

## Review a manual assessment

1. As curator/admin, load `GET /api/v1/assessments/pending`, then retrieve the
   selected assessment, its model, and evidence.
2. Classify answered questions, using shared practice evidence, as `ACCEPTED`,
   `ADJUSTED`, or `FLAGGED`. Use the response keys and the
   [review score rules](../reference/assessments.md#review-request).
3. Save decisions with `PUT /api/v1/assessments/{id}/evaluation/reviews`. Partial
   review maps and remarks-only updates are supported; the assessment remains pending.
4. If corrections are needed, save flagged decisions with reviewer notes, then
   call `PUT /api/v1/assessments/{id}/evaluation/send-back`.
5. Otherwise, classify all reviewable content and supply required scores/notes,
   then call `PUT /api/v1/assessments/{id}/evaluation/finish`.

Finish/send-back use saved reviews. Their optional bodies supply the desired
`evaluatorInsight`, not unsaved question decisions. Always resend the insight you
want to retain; omitting it clears it. Finish returns `COMPLETED` and recalculated
results. Flagged content must be resolved or sent back first.

Optionally request `POST /api/v1/assessments/{id}/agent-evaluation/draft` for
suggestions. The configured agent can summarize answers/evidence, but its output
does not save reviews or finish the assessment. Review the suggestions and submit
decisions through the same review endpoints.

## Correct a returned assessment

Open the existing `CHANGES_REQUESTED` assessment by exact ID. Eligible respondents update flagged answers/justifications or evidence within their leased practices. Preserve accepted answers; include `respondentUpdatedResponseKeys` for addressed feedback. Changes to reference links alone do not mark flagged content corrected. Source dates, evidence IDs and inactive question references survive correction work.

The host administrator obtains a fresh submission review and resubmits its saved content through the same token-checked JSON submission command after all flagged items are addressed. No new draft is selected/created. Returned live organization campaign work retains the established deadline/correction rules. Legacy individual campaigns are read-only archives in every lifecycle state; their retained results and exact-ID links remain readable with current access.

Submission/review authority stays separate. Curator routes never acquire respondent leases through evaluation authority. Organization closure and campaign removal deny content through all grant/reviewer routes.
