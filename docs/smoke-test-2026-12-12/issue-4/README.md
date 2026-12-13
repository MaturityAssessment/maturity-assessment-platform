# Finding 4: sign-out and assessment return routing

Implemented and verified locally on 13 December 2026. The
[investigation and agreed plan](../../plans/smoke-test-2026-12-12-issue-4-auth-return-routing.md)
record the original causes. Finding 4 is resolved in local development.
Deployment and a full application-database smoke-test rerun have not occurred.

## Result

Ordinary Sign out waits for the existing save/release or editor-leave guard,
ends the authentication session and replaces the current route with the public
landing page, without retaining an assessment destination. The next ordinary
login reaches that account's Home.

A protected bookmark, session-expiry reauthentication, or deliberate **Sign in
with another account** still retains the safe exact destination. Access remains
subject to the current account's backend permissions. An inaccessible assessment
shows a usable explanation and Home recovery on overview, module, practice and
submission-review routes. It no longer becomes an invalid-invitation message or
a page containing only its header. Transient load failures can retry.

## Implementation

- [Assessment](../../../frontend/src/app/assessment/layout.tsx),
  [curator](../../../frontend/src/app/curator/layout.tsx), organization, admin and
  relevant nested/legacy route effects respect `isSigningOut`. Ordinary logout
  uses `router.replace`; generic Sign out from password/profile/access gates
  also clears the return. Password-change success retains its notice and
  intended destination.
- [Authentication session boundaries](../../../frontend/src/lib/authSession.ts)
  advance on login/logout. The [Axios interceptors](../../../frontend/src/api/axios.ts)
  bind requests, refresh promises and retries to that boundary, rejecting stale
  responses before consumers receive them. A late refresh cannot restore old
  tokens, remove the next account's tokens, redirect it, or retry old work using
  its credentials. Refresh within the same session continues normally.
- [Login](../../../frontend/src/app/login/LoginForm.tsx) captures the sanitized
  destination before refreshing account state and navigates only while its
  session is still current. [AuthContext](../../../frontend/src/context/AuthContext.tsx)
  retains the current account/gate after a transient account-refresh failure so
  an explicit access check can show its retry message. Authentication/access
  failures still clear account state.
- [Assessment load classification](../../../frontend/src/app/assessment/assessmentLoadError.ts)
  preserves domain-specific errors and distinguishes broad/uncoded 401, 403,
  404 and transient failures. The shared validation-error fallback contract is
  unchanged. [The recovery screen](../../../frontend/src/app/assessment/AssessmentLoadFailure.tsx)
  takes precedence over normal step rendering and uses English/Portuguese
  messages. A denied initial load obtains no model or editing lease.
- Assessment save/release and evaluator flush logic remain the existing leave
  guard. Model-editor cancellation retains its draft and session. The browser
  fixture seeds tokens once per tab so reload cannot silently sign a logged-out
  test account back in.

No backend permission changes, database migration, assessment repair, publication,
real email or application-data mutation was required. Original smoke assessments
560–562 and their scoring evidence were preserved.

## Executed verification

| Check | Result and coverage |
| --- | --- |
| Targeted authentication/return browser suite | 27 Chromium journeys passed. Both locales at 1440/375 px; next organization reaches Home without requests to the old assessment; allowed colleague; signed-out bookmark; expired session; deliberate account switch; denied overview/module/practice/review; 404, uncoded 403, removed participation, retry; slow/failed save; organization/nested-curator guards; generic setup-gate logout; unsafe external return. |
| Assessment/editor browser regressions | 42 additional distinct journeys verified across assessment workspace, organization creation/workflow, submission Review and model-editor regression suites. The combined run passed 68 of 69 journeys; after correcting the new editor sign-out test's selector to the version editor's Release notes field, its focused rerun passed. All 69 distinct journeys are covered; application source was unchanged between those runs. |
| Existing language/auth checkpoint | Passed. Login errors, password-change logout and subsequent login, ordinary/invited registration and return URLs, all invitation states/acceptance, required password/profile and requested/denied/revoked access gates, failure retry messages, locale persistence and no page/hydration/catalog errors. |
| Frontend unit suite | All 96 test files passed. The two new files additionally ran directly: 11 production-Axios/session cases and 3 load-classification cases passed. These include stale refresh success/failure, queued requests, stale successful responses and a new session refreshing while an old refresh is still pending. |
| Backend authorization and shared-work integration | 78 tests passed, zero skips: 75 `SharedAssessmentIntegrationTest` and 3 `OwnershipAccessContractTest`. The new bearer-authenticated HTTP case verifies same-host access, an unrelated organization's 403/empty discovery, and the same assessment becoming readable after an accepted collaboration grant. It asserts no duplicate assessment was created. |
| Messages, TypeScript, production build | Passed. English/Portuguese key/ICU parity and production lint/type validation included. |

Browser routing and form checks use controlled API fixtures and the real frontend.
The backend integration checks use real Spring Security, HTTP controllers and
PostgreSQL transactions on a newly initialized disposable PostgreSQL 18 instance
at `127.0.0.1:55531`, database `issue4_auth_disposable`. It was stopped after
verification. These checks do not claim a new full smoke run against the
application database or a deployed environment.

The existing language/auth script was brought up to date with the current
organization combobox and visible segmented-control labels, and its logout
assertion now checks the full neutral destination. The language/settings
checkpoint also has the stricter logout assertion; it was not run in this
follow-up. Editor cancellation and practice saving are covered by the browser
regression suites instead.

## Evidence and reproduction

- Correct next-account Home: [English desktop](fixed-home-en-1440.png),
  [English mobile](fixed-home-en-375.png), [Portuguese desktop](fixed-home-pt-PT-1440.png),
  [Portuguese mobile](fixed-home-pt-PT-375.png).
- Access recovery: [English](fixed-access-en.png) and
  [Portuguese mobile](fixed-access-pt-PT.png).
- Before implementation: [recorded observations](browser-observations.json) and
  [header-only failure](next-account.png), retained as historical evidence.
- [Executed verification record](verification.txt), including the focused editor
  rerun and backend test summaries.

From `frontend/`, using an installed Chromium binary:

```sh
yarn test
yarn check:messages
yarn typecheck
yarn build
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chrome yarn test:browser authReturnRouting.spec.ts submissionReview.spec.ts organizationAssessmentWorkflow.spec.ts assessmentWorkspace.spec.ts modelEditorRegression.spec.ts
```

For `scripts/check-language-auth.cjs`, run a separate local frontend using
`auth_token`/`refresh_token` storage keys, set `LANGUAGE_SETTINGS_BASE_URL` to its
base URL, and provide `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if necessary. Its API
responses are mocked in the script.

From `backend/`, against a newly created disposable database only:

```sh
SHARED_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55531/issue4_auth_disposable ./mvnw -o -q -Dtest=SharedAssessmentIntegrationTest,OwnershipAccessContractTest test
```

The enabled shared integration suite creates/drops its test schema and must not
be pointed at the application database.
