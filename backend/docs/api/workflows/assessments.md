# Assessment workflow

[API documentation](../README.md) · [Endpoint reference](../reference/assessments.md)

## Start and submit individual work

1. Sign in with an approved account and keep the access token.
2. Load `GET /api/v1/maturity-model/active`, optionally with `?domainId=...`.
   Choose an exact model ID. Use its full hierarchy and question configuration to
   render the assessment; do not substitute another version's question IDs.
3. Call `PUT /api/v1/assessments/drafts/by-model/{maturityModelId}` with no body.
   Store the returned assessment `id` as the draft ID. This operation requires an
   active model and reuses the user's existing draft for that exact version.
4. Build the [response map](../reference/assessments.md#assessment-request) using
   keys from that version. Save with `PUT /api/v1/assessments/drafts/{draftId}`.
   Each save sends the complete answer map and retained/new evidence snapshot.
   Omission removes saved content; do not send just the changed question.
   Each evidence item may include `referencedQuestionIds` for questions in its
   practice. Adding from a question preselects it; reusing an item only changes
   its references. Omit the field to preserve existing references or send `[]`
   to clear them. Inactive questions retain their references.
5. Submit with `POST /api/v1/assessments/drafts/{draftId}/submit` using the same
   multipart contract. Complete visible required questions and attach evidence to each active practice
   that requires it (at least one visible child makes a practice active).
6. Inspect `status`: automatic models become `COMPLETED`; manual models become
   `PENDING_REVIEW`. Display server-returned scores and maturity levels.

If the exact model version defines target profiles, present the profiling questions
before assessment content. Send the active path as `profilingAnswers` on draft
saves; retain partial paths on resume and clear later profiling answers when an
earlier choice changes. Continue when the server reports `profiling.complete`,
including a terminal no-profile outcome. Profiling locks on first submission and
is preserved during corrections. Reset clears it. Compare only the returned final
`targetProfileComparison` after completion; no client-side score recalculation is
needed. See [profiling and comparison](../reference/assessments.md#assessment-profiling-and-target-comparison).

For request examples, see [multipart saves](../reference/assessments.md#multipart-request)
and [file/URL evidence](../reference/evidence.md#upload-and-retain-evidence).

## Resume, reset, and handle retries

Use `GET /api/v1/assessments/{id}` to reopen a known assessment. To discover
unfinished drafts, use `/assessments/drafts` or
`/assessments/drafts/by-model-lineage/{maturityModelId}`. These draft lists only
contain `DRAFT`, not returned assessments. The user's full assessment list includes
`CHANGES_REQUESTED` rows.

Resume a draft against its existing model/version; the lineage endpoint does not
migrate answers. `PUT /drafts/{draftId}/reset` clears a `DRAFT` but preserves its ID.
It cannot reset a returned or submitted assessment.

Serialize saves in the client to avoid an older full snapshot overwriting a newer
one. Wait for a save to finish before submitting. Exact-draft writes reject a
non-editable state with `409`; they do not provide a client revision/ETag mechanism
to resolve concurrent saves. If a submission response is lost, retrieve the row's
status before retrying. A submitted row rejects duplicate submission with `409`.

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

Open the existing `CHANGES_REQUESTED` row by ID. Read reviewer notes and update
flagged content. Preserve accepted answers and justifications unchanged, and
include the complete retained evidence snapshot. Save using the existing exact
draft ID, adding corrected keys to `respondentUpdatedResponseKeys`.

Changing only an evidence item's question references saves those links but does
not record flagged content as corrected in the respondent UI. Update the answer
or evidence content before resubmitting. References to inactive questions remain
visible with an inactive label and are not removed by dependency changes.

Resubmit that same ID after every flagged item has been recorded as updated. The
assessment returns to review for a manual model. Do not call “ensure draft” to
resume a returned assessment: that operation selects or creates a separate `DRAFT`.

| Current status | Action | Result |
|---|---|---|
| `DRAFT` | Save/reset | `DRAFT` |
| `DRAFT` | Submit automatic model | `COMPLETED` |
| `DRAFT` | Submit manual model | `PENDING_REVIEW` |
| `PENDING_REVIEW` | Save reviews | `PENDING_REVIEW` |
| `PENDING_REVIEW` | Send back | `CHANGES_REQUESTED` |
| `CHANGES_REQUESTED` | Save corrections | `CHANGES_REQUESTED` |
| `CHANGES_REQUESTED` | Resubmit manual model | `PENDING_REVIEW` |
| `PENDING_REVIEW` | Finish | `COMPLETED` |

## Collaborate on shared work

1. As an organization administrator, create a fresh assessment with
   `POST /assessments/shared` using an exact active model ID, or convert an existing
   unsubmitted standalone draft with `POST /assessments/{id}/convert-to-shared`.
   Conversion retains its ID/content and does not automatically assign its owner.
2. Invite people or organizations and wait for their acceptance on Dashboard.
   Receiving organization administrators accept for their authorized members.
   Assign each module explicitly to one or several eligible people, including
   yourself when you need to edit it.
3. Discover work through `GET /assessments/visible`. Open `/assessment?draftId=...`
   for the exact assessment; preserve campaign context when present. Never use
   another person's user/model draft lookup or create a replacement on read.
4. Read answers, practice evidence, results and activity through that same flow.
   To edit, acquire the practice lease before enabling controls. Show occupied
   practices and the current editor; a second editor remains in the reading view.
5. Heartbeat every 25 seconds. Save complete answer/evidence snapshots of the
   leased practice only, with token and persistent practice revision. Update the
   local token/revision from the response; serialize saves. Save and release before
   editing another practice. Retain unsaved local work after loss; reacquire access
   before recovering it. Never turn a rejected late save into a saved indicator.
6. Administrators separately save metadata/profiling using its metadata revision.
   After a conflict, load current details before retrying. These permissions do not
   authorize editing unassigned module content.
7. Submit latest persisted work through `/assessments/{id}/shared-submit`, with no
   answer/evidence snapshot. If editors remain, warn that unsaved work will be
   omitted and sessions closed; acknowledgement permits atomic submission. Existing
   completeness/evidence and automatic/manual lifecycle rules apply.
8. Returned corrections retain the same assessment, assignments and accepted
   responses. Contributors acquire new leases; only host administrators resubmit.
   Read grants remain revocable after submission/completion.

The organization page manages organization details, membership and membership
invitations. Its temporary assessment list/viewer is retired; old
`/organization/assessments/{id}` bookmarks redirect to the same exact assessment in
standard flow, which still authorizes every read. See the
[shared API reference](../reference/shared-assessments.md) and
[V62 release procedure](../../operations/shared-assessments-release.md).

Organization-mode campaign launches, new assignment identities, deadline changes
and creator reporting remain in the campaign plan; existing individual campaign
behavior is preserved.

## Submission and evaluator entry

Successful shared submission returns to Dashboard with the existing submission
status popup: pending-review guidance for manual models, or a results action for
automatically completed work. Opening submitted work from Dashboard is a reading
experience even for platform administrators. Entering from Evaluations explicitly
sets `mode=evaluation`; navigation preserves this mode independently of the active
tab. Backend evaluator-role authorization remains mandatory.
