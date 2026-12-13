# Smoke-test finding 3: review before submission

Date: 2026-12-13. Status: implemented and verified locally. See the
[implementation and verification follow-up](../smoke-test-2026-12-12/issue-3/README.md).
The decisions and implementation plan below are retained as the design record.

## Problem and evidence

Finding 3 in the [12 December smoke test](../smoke-test-2026-12-12/README.md)
is **“No Review step before team submission”**, rated High. Its original evidence
is screenshots `p2-18`, `p2-19`, `p3-09`, `p3-10`, and `p3-11`.
The [design brief](../../DESIGN.md) explicitly requires shared submission to use
the same Review step as individual work.

The current code confirms the finding:

| Observation | Cause and implementation reference |
| --- | --- |
| Overview submits immediately | `AssessmentDashboard.tsx:240–247` wires ready and resubmission actions to `onSubmitShared`. `AssessmentFlow.tsx:1311` connects that directly to `submitSharedSaved`. |
| Team tab also bypasses review | `AssessmentTeamTab.tsx:70` invokes `onSubmit`; `AssessmentFlow.tsx:1247` connects it to the same submission function. The tab's control does not use the overview's completion gate. |
| A Review screen exists but has no working entry point | `ReviewStep.tsx` renders answers and evidence. `AssessmentFlow.tsx:999–1026` already has `saveDraftBeforeReview`; the dashboard receives `onReview`, `canReview`, and `isPreparingReview` but does not use them to build its actions. No practice action calls this handler either. |
| Two browser dialogs substitute for review | `AssessmentFlow.tsx:1211–1226` first calls `confirmMissingProfile`, then confirms ordinary submission or active editors. Neither dialog displays the answers. |
| The missing-profile question appears even without a configured profile | `assessmentProfile.ts:5–12` checks selection, not whether a profile is available. `AssessmentService.requireProfileConfirmation` also requires acknowledgement whenever no complete profile is selected, including an unprofiled model/campaign. This is an existing backend contract, not just stray UI copy. |
| Automatic models promise a reviewer | `AssessmentOverviewTab.tsx:285` selects unconditional `readyHelp`/`readyTeamHelp` messages. Their Portuguese text says “envie-as a um revisor”/“Envie a um revisor”. Actual submission completes automatic models and sends other models to `PENDING_REVIEW`. |
| The final practice offers only the overview | `AssessmentStep.tsx:218–250` selects next practice, next module within the dimension, or overview; there is no assessment-wide review action. |

This affects organization-owned assessments with one respondent as well as team
work. The current platform uses one exact-assessment-ID practice-save/submission
engine; introducing a separate personal submission path would conflict with the
[current workflow](organization-platform-update/02-assessment-workflow.md).

The existing tests leave this gap uncovered. `homeSubmission.test.mts` checks
that a submission button renders, without following the action.
`organizationAssessmentWorkflow.spec.ts:109–119` accepts native dialogs and
expects submission immediately after the Team button. That journey currently
encodes the behavior that needs changing.

## Confirmed product decisions

The user confirmed both decisions on 2026-12-13:

1. **Active editors:** allow submission after explicit acknowledgement that
   unsaved work is excluded and editing will close. A warning must address the
   coordinator; current UI copy overstates that teammates are notified before
   submission.
2. **Saved changes after review:** require the coordinator to review updated
   answers before submitting. Enforce this with a backend freshness check;
   a frontend refresh alone cannot guarantee it.

Together, these mean that editing can continue during review, but a newly saved
change makes the previous review stale. Submission can close active editing
sessions only when the reviewed content is still current and the coordinator
has acknowledged the unsaved-work warning.

## Proposed user experience

1. Overview, Team, Home's completed-work action, and the final practice lead to
   the same **“Rever e submeter”** flow. Opening it does not submit anything.
   Returned work uses **“Rever e voltar a submeter”**.
2. Before opening review, save and release this tab's active practice through
   `shared.leave()`, then explicitly obtain a fresh persisted snapshot. If saving,
   lease release, recovery, or snapshot loading fails, keep the user in context,
   retain their work, and offer a retry. Do not review unsaved local answers as if
   they were already stored.
3. Show the assessment and organization name, the answers and saved evidence
   grouped by dimension/module/practice, and links back to editable practices.
   Reuse `ReviewStep` rather than build a competing review screen. Accepted
   answers and unassigned practices retain their existing editing restrictions.
4. Explain what submission does before the final button:
   - Automatic evaluation: results are calculated when submitted.
   - Evaluator review: the saved assessment is sent for evaluation; results follow
     after review. Returned work retains its correction rules.
   - A target profile is selected: show its name and explain that results will
     also be compared with its targets.
   - No profile is configured: briefly explain that a maturity result will still
     be calculated and there will be no comparison against targets. Do not ask
     users to select something that is unavailable.
   - Profiles are available but none is selected: explain the missing comparison
     and provide an eligible administrator a link to the profiling step. A
     campaign-owned profile can only be changed through campaign management.
5. Present active editors by name and apply decision 1. Before submitting,
   require an unchecked acknowledgement that only saved work is included and
   their editing sessions will close. Ordinary submission and missing-profile
   information do not need additional native `confirm()` dialogs: the explicit
   final Submit action follows the explanation on Review.
6. Only the final **“Submeter avaliação”** / **“Voltar a submeter avaliação”**
   action performs the submission POST. Disable repeat actions while preparing
   review or submitting. Keep the existing success destination and
   completed/pending distinction.

Opening review is not submission. Refreshing, following an edit link, returning
to the overview, or using browser Back must preserve that distinction.

## Implementation sequence

### 1. Restore one review entry path

- Replace overview/Team direct-submit callbacks with one preparation handler.
  Remove or rename `onSubmitShared` so callers cannot accidentally skip review;
  keep the submission operation private to the final Review action.
- Use current submission permissions separately from response-edit permission:
  a host administrator may submit all saved work without being assigned a module.
- Recheck assessment-wide required answers, valid values, required evidence,
  module prerequisites, and outstanding requested corrections after refreshing.
  On blockers, show specific links to the affected practice rather than silently
  returning. The backend remains authoritative for all submission validation.
- Extend the final-practice action to offer review only when the entire
  assessment is ready and the viewer can submit. Completing one module or
  dimension is insufficient. A contributor without submission permission gets
  a saved-work handoff message and the overview action.
- Introduce an explicit submission-review route marker, for example
  `step=submission-review`, preserving the exact `draftId` and campaign context.
  Extend route builders/parsers and load/Back handling. Do not reuse `tab=review`:
  it already identifies the evaluator-feedback tab. On reload, obtain a fresh
  review snapshot and recheck authority; never restore a final confirmation
  blindly from local state.

### 2. Make Review suitable for organization submission

- Add identity, evaluation outcome, profile explanation, active-editor state,
  blockers, and eligible practice edit links to `ReviewStep`.
- Keep Review read-only and free of editing leases. Its preparation handler must
  explicitly fail on a refresh error: `shared.leave()` can legitimately return
  true after releasing a lease even if its follow-up refresh fails.
- Account for existing 8-second collaboration polling. Avoid silently replacing
  reviewed answers under the user. If newer saved content is detected, show a
  visible notice, refresh through an explicit action, and reset acknowledgements
  according to decision 2. Returning from an edit always prepares a new review.
- Derive automatic/manual wording consistently with backend model semantics
  (`autoEvaluated` defaults to automatic when absent). Update overview, Team,
  Review, and affected Home action labels in both message catalogs. Do not claim
  a teammate receives a pre-submission notification without implementing one.
- Preserve the missing-profile API acknowledgement: send
  `acknowledgeMissingProfile: true` only as part of an informed final submission
  without a selected profile. Keep the backend rejection for callers that omit
  it. Replace the two submission-related native dialogs with Review content;
  unrelated answer-dependency and recovery confirmations are outside this fix.

### 3. Enforce submission of the reviewed content

- Add a read-only review operation, proposed
  `GET /api/v1/assessments/{id}/submission-review`, returning a persisted
  assessment snapshot, current editors, and an opaque `reviewToken`, with the
  same submission authority and exact assessment identity as the final POST.
- Build the token from a deterministic server-side fingerprint of relevant
  persisted submission inputs under the existing assessment lock. Include
  answers/choice indexes/justifications, saved evidence and its references,
  correction state, pinned model identity, profile, and reference date. Bind it
  to the assessment. Exclude heartbeats, display rounding, expiring download
  URLs, and other transport-only values. A fingerprint avoids a database
  migration solely to add a content revision.
- Extend the canonical Submit contract with the expected token. Inside the same
  locked transaction as validation/submission, reject changed content with a
  coded 409 such as `ASSESSMENT_REVIEW_STALE` before changing status or closing
  leases. Fetch the new review and require another deliberate final action.
- Cover missing/invalid tokens and the `/shared-submit` compatibility alias so
  an alternative route cannot bypass the selected rule. Update the frontend,
  API docs, fixtures, and existing direct submission tests together. Do not
  assume `metadataRevision`, `collaborationRevision`, practice lease revision,
  `updatedAt`, or a GET immediately before POST is an assessment-wide content
  version with this guarantee.
- Ensure every included content mutation uses the same locking protocol;
  specifically verify evidence and metadata paths, not just practice saves.
- Retain the server's active-editor acknowledgement check. If editors become
  active after an unacknowledged review, return to Review for acknowledgement
  rather than retrying automatically. Stale-content rejection always takes the
  user back through the updated content before another submission attempt.
- Make the race deterministic under the existing lock: if a save commits first,
  submission rejects the stale token and keeps the draft editable; if submission
  commits first, it includes exactly the reviewed saved content and rejects the
  delayed practice write. An acknowledgement never authorizes newer, unreviewed
  answers to be included.

## Verification and completion criteria

Add behavior tests for the transitions, not only button text or source strings:

| Scenario | Required outcome |
| --- | --- |
| Ready overview, Team tab, Home action, final practice | Each opens Review; zero submission POSTs before the final action. |
| Read-only host administrator with submission authority | Can review all persisted answers and submit without acquiring a response-edit lease. |
| Contributor/external viewer without authority | Cannot submit; opening a bookmarked review route grants no permission. |
| Local unsaved work, recovery, save/release/fetch failure | Work retained; no stale Review presented as current; retry available. |
| Incomplete answers, invalid numbers, missing evidence, locked prerequisites | Specific blockers; no successful submission. |
| Automatic and evaluator-reviewed models | Correct explanation and `COMPLETED` versus `PENDING_REVIEW` outcome. |
| No profiles configured; configured but unselected; selected campaign/model profile | Accurate explanation, eligible correction path, correct acknowledgement and comparison behavior. |
| Teammate editing or starting to edit during review | Decision 1 enforced by both UI and backend; cancellation keeps the draft editable. |
| Teammate save races with final submission | Decision 2 enforced transactionally; stale rejection leaves status and leases unchanged where applicable. |
| Editor heartbeat without content changes | Does not spuriously invalidate a content review token. |
| Returned assessment | Accepted answers stay locked; outstanding corrections block submission; ready work goes through Review again. |
| Back, reload, edit-and-return, two assessment IDs, permission/deadline changes, double click | Correct identity, safe routing, fresh permissions, no submission from navigation and no duplicate transition. |

Update `homeSubmission.test.mts` and the existing organization workflow browser
journey so they prove Review occurs instead of accepting dialogs. Extend browser
coverage at desktop and mobile widths and in Portuguese and English. Exercise
backend policies and save/submit races in `SharedAssessmentIntegrationTest`
against disposable PostgreSQL; mocked browser HTTP cannot prove atomicity.

During implementation, run affected unit/browser/backend tests, message checks,
TypeScript, and the production build. Record checks actually run separately from
planned coverage. Complete with a new browser smoke test using fresh assessment
instances. Preserve original assessments 560–562 and their scoring-remediation
evidence; they are already completed and should not be reopened for this test.
Close finding 3 only after capturing the new Review, final submission, and
correct automatic-result/manual-review outcomes. Other smoke-test findings
remain separate work.

## Planning-stage validation

Source review covered the smoke report, design decision, review and submission
UI, routing, save/lease/polling behavior, backend profile/validation/locking
contracts, and existing submission tests. Five targeted frontend unit-test files
passed: dashboard submission, assessment dashboard, assessment routes,
evaluation state, and target profiles. These are a passing baseline, not proof
that the missing review has been fixed. No browser smoke-test rerun or backend
integration run was performed during planning. At that stage, application code
and test data were not changed. The linked follow-up records implementation and
the subsequently completed verification.
