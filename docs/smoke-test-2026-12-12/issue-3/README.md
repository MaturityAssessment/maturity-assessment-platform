# Finding 3: submission review follow-up

Implemented and verified locally on 2026-12-13. The original smoke-test
assessments 560–562 and their inputs/results were preserved. No deployment,
campaign publication, or application-database migration was performed.

## Resulting behavior

Overview, Team, Home's ready-work action, and the final practice now enter the
same Review screen. Opening it saves/releases this tab's current practice and
loads a persisted assessment snapshot. Review displays answers, evidence,
assessment/organization identity, specific completion/correction blockers, and
links back to practices. A reload obtains a fresh review; Back and edit links do
not submit. Administrators may review/submit without module editing permission.

The page explains whether submission calculates results automatically or sends
answers to an evaluator. Profile information explains comparison against targets
without an unexplained browser dialog. Final submission acknowledges the stated
absence of a profile through the existing API flag. Active editors are named;
an unchecked acknowledgement explains that unsaved work is excluded and editing
sessions will close. No pre-submission notification to teammates is promised.

The backend returns an assessment-bound content fingerprint with the review.
Both `/submit` and `/shared-submit` require this token and compare it under the
existing assessment lock. A changed answer, justification, saved evidence/file,
correction, profile, reference date, model definition, or relevant metadata makes
the previous review stale. The UI keeps the reviewed snapshot visible, marks it
stale, and requires an explicit reload/review of updated content. Acknowledgements
reset. A stale submission changes no status and closes no editing sessions.
Heartbeats and unrelated assignment changes do not invalidate content review.

The save/submission race follows the user's chosen policy: a save that commits
first forces another review; submission that commits first includes the reviewed
saved content and rejects delayed practice writes. Active-editor acknowledgement
never authorizes newer, unreviewed content to be silently included.

## Verification

[Machine-readable test counts](verification.json) record the executed suites.

- **248 backend invocations passed, none skipped**, following clean Maven
  compilation. Suites: shared-assessment integration (74), scoring persistence
  (26), assessment lifecycle (136), language/error contract (5), target-profile
  persistence (4), and branching persistence (3).
- Backend integration used authenticated MockMvc requests, real Spring services,
  transactions, file storage, and disposable PostgreSQL databases. Coverage
  includes missing tokens on both submission aliases, stale rejection without
  closing editors, file replacement with the same name/size, metadata changes,
  heartbeats, cross-assessment tokens, concurrent save/submission, required
  evidence, profiles, automatic/manual outcomes, and returned corrections.
- **94 frontend unit-test files passed**. Home/routing expectations now point to
  submission review, and returned-work controls offer review before resubmission.
- **TypeScript, lint, message-catalog validation, and the production build passed**.
- **30 Chromium journeys passed** across the submission-review, organization
  workflow, and assessment workspace suites. They cover English/Portuguese,
  desktop/mobile, all review entry points, save failures/retry, reload/Back,
  incomplete work, read-only administrators, denied contributors, active-editor
  acknowledgement, stale final submission, and polling that flags changed content
  without silently replacing the reviewed answers.
- Browser HTTP is mocked with fresh test instances. These UI journeys and the
  real backend integration tests are complementary; this is not a full rerun of
  registration/invitations/submission against the original application database.

The backend fixture's campaign author now carries the existing required curator
role; its assertions distinguish evaluator read access from respondent management.
Existing profile/branching/scoring test clients now obtain review tokens. Runtime
permission rules and scoring algorithms were unchanged.

Reproduce the frontend checks from `frontend/`:

```sh
yarn test
yarn typecheck
yarn lint
yarn build
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/installed/chrome yarn test:browser submissionReview.spec.ts organizationAssessmentWorkflow.spec.ts assessmentWorkspace.spec.ts
```

Backend reproduction requires disposable PostgreSQL databases because the enabled
integration suites use create/drop schemas. Set `SHARED_TEST_DB_URL`,
`SCORING_TEST_DB_URL`, `DB_URL` (a third definition-test database), `DB_USERNAME`,
`DB_PASSWORD`, `TARGET_PROFILES_PERSISTENCE_TEST=true`, and
`BRANCHING_PERSISTENCE_TEST=true`, then run from `backend/`:

```sh
./mvnw -q clean -Dtest=TargetProfilesPersistenceIntegrationTest,BranchingPersistenceIntegrationTest,SharedAssessmentIntegrationTest,ScoringPersistenceIntegrationTest,AssessmentServiceLifecycleTest,AssessmentLanguageErrorContractTest test
```

## Screenshots and release note

- [Portuguese desktop](review-pt-PT-1440.png) and [Portuguese mobile](review-pt-PT-375.png).
- [English desktop](review-en-1440.png) and [English mobile](review-en-375.png).

These screenshots show the new Review with a small synthetic model; model/answer
content remains authored content and is not translated by this fix. The original
smoke screenshots remain historical evidence of the missing-review behavior.

The frontend and backend must be released together: submission now requires the
`reviewToken` returned by `GET /api/v1/assessments/{id}/submission-review`.
No database migration is needed. See the [API contract](../../../backend/docs/api/reference/assessments.md#get-apiv1assessmentsidsubmission-review)
and [approved design record](../../plans/smoke-test-2026-12-12-issue-3-submission-review.md).
