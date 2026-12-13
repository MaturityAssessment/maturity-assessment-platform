# Smoke-test finding 4: authentication return routing

Date: 2026-12-13. Investigation baseline: `16325dc`. Status: implemented and
verified locally. See the [implementation and verification follow-up](../smoke-test-2026-12-12/issue-4/README.md).
The investigation and plan below are retained as the design record.

## Finding and platform context

Finding 4 in the [12 December smoke test](../smoke-test-2026-12-12/README.md)
is **“Next person to sign in lands on the previous user's assessment”**, rated High.
Ana signed out while answering Norte's assessment. Carla then signed in and landed
on that assessment's URL, receiving an invalid-campaign-invitation message instead
of her Home. Original evidence: `p2-10` and `p2-11` in `.playwright-mcp/smoke/`.

These are organization-owned assessments, not personal drafts. Under the
[current workflow](organization-platform-update/02-assessment-workflow.md), an exact
assessment can be accessible to host members, accepted external collaborators,
and authorized evaluators. A different person can legitimately open the same
assessment. Return routing must therefore distinguish the reason for signing in;
it must not infer access from the previous user's identity, the creator, or merely
being in a different organization. Backend permissions remain authoritative.

## Confirmed causes

| Part | Current behavior and source |
| --- | --- |
| Ordinary sign-out requests a neutral destination | [UserMenu](../../frontend/src/components/navigation/UserMenu.tsx) waits for `beforeLogout`, then calls `handleLogout()` without a return URL. [AuthContext](../../frontend/src/context/AuthContext.tsx) sets `isSigningOut`, clears both tokens and the account, and pushes `/`. |
| A route guard overwrites that destination | [AssessmentSession](../../frontend/src/app/assessment/layout.tsx) responds to `isAuthenticated === false` by replacing the URL with `/login?returnTo=<current assessment>`. It ignores the existing `isSigningOut` flag. The assessment layout is also reused inside the curator portal. |
| Login follows the inherited URL | [LoginForm](../../frontend/src/app/login/LoginForm.tsx) loads the new account and pushes the sanitized `returnTo`. [safeReturnTo](../../frontend/src/lib/authRedirect.ts) correctly limits destinations to the application, but a local URL is not necessarily intended for this login or accessible to this account. |
| Access refusal is mislabeled | [AssessmentFlow's loader](../../frontend/src/app/assessment/AssessmentFlow.tsx) supplies `assessmentInvitation` as the fallback for any load failure with campaign context. [AssessmentAccess.requireRead](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/AssessmentAccess.java) can return 403; [GlobalExceptionHandler](../../backend/src/main/java/com/master_thesis/maturity_assessment/config/GlobalExceptionHandler.java) labels an uncoded `ResponseStatusException` as `REQUEST_REJECTED`. [requestErrorKey](../../frontend/src/i18n/requestError.ts) uses the supplied fallback for that broad code before consulting HTTP status. Thus this access denial becomes “invalid invitation.” |
| Current routing can hide the error entirely | `AssessmentFlow.tsx:216–227` moves to `dashboard` when loading ends even if no assessment loaded. The load-error card at `:1566` requires `assessmentStep === "intro"`; the dashboard requires a loaded model and assessment. The resulting page can display only its header. This is a current additional failure state; the original screenshot shows the earlier error card. |

The provider already exposes the mechanism needed to prevent competing sign-out
redirects. The [password page](../../frontend/src/app/account/password/page.tsx)
and [organization-access page](../../frontend/src/app/account/organization-access/page.tsx)
check `!isSigningOut`. The assessment guard, [curator layout](../../frontend/src/app/curator/layout.tsx),
and [organization shell](../../frontend/src/app/organization/components/OrganizationShell.tsx)
do not. The latter two have the same source-level inconsistency; the browser
reproduction below exercised the assessment route.

The existing language-settings browser script verifies saving and releasing a
practice before logout, but its URL assertion accepts either `/` or `/login`
without checking the query string (`check-language-settings.cjs:383`). It therefore
does not catch the inherited `returnTo` or the next-account journey.

## Correct behavior

| Situation | Expected outcome |
| --- | --- |
| Ordinary **Sign out**, from an assessment or another protected screen | Finish the existing save/release guard, end the session, and reach the public landing page `/` with no inherited `returnTo`. The next ordinary login reaches Home (`/dashboard`) using that account's accessible work. |
| A protected assessment link is opened while signed out | Preserve the sanitized exact destination through login and required account setup. Open it only if the new account has access. Preserve assessment, campaign, assignment, practice and review context where present. |
| An authenticated session expires and refreshing fails | Preserve the intended location for reauthentication. If the person signs in with an account that lacks access, show a usable access/unavailability screen. |
| The person explicitly selects **Sign in with another account** for a link | End the current session and deliberately retain that link for the next login. This is a distinct action from ordinary Sign out. |
| The current account cannot open a deliberately requested assessment | Explain that access is unavailable for this account, without disclosing the assessment's content or another organization's identity. Offer **Back to Home** and, where useful, **Sign in with another account**. |
| A required password change ends the session | Retain its existing success notice and sanitized intended destination. Ordinary Sign out from a setup/access gate still clears the previous destination. |

Keep the current public landing destination for ordinary logout; a new logout
screen or confirmation dialog is unnecessary for this fix. After login, password,
profile-completion and organization-access gates still apply normally. Home must
not bypass them.

An inaccessible exact link must not silently open or create another assessment
of the same model for the new account. An authorized colleague or collaborator
must still be able to follow a deliberate link to the original assessment.

Suggested Portuguese access message: **“Não foi possível aceder a esta avaliação
com a conta atual.”** Primary action: **“Voltar ao início”**. Secondary action:
**“Iniciar sessão com outra conta”**. Offer Retry for a transient load failure;
do not make retrying the same forbidden request the only recovery option.

## Proposed implementation

### 1. Make intentional sign-out own its navigation

- Reuse `AuthContext.isSigningOut`. The assessment guard should redirect only
  when `isAuthenticated === false && !isSigningOut`, with both values included
  in its effect dependencies. Apply the same rule to the curator and organization
  guards. Audit nested/legacy redirect effects that can compete during sign-out.
- Keep `handleLogout()` as ordinary sign-out, with a neutral destination and no
  captured assessment URL. Prefer `router.replace` for the final logout
  destination; replacing history alone does not solve the competing guard.
- Keep an explicit destination only for deliberate account switching and
  password-change reauthentication. Change the generic Sign out callbacks in
  profile-completion and organization-access gates, which currently construct
  a login URL retaining the old destination, to ordinary logout.
- Preserve the existing save-and-release sequence through `beforeLogout` /
  `prepareToGoHome`. If saving fails or the user cancels leaving, retain the
  session and work. A redirect fix must not move token removal ahead of this
  sequence. Preserve the locale preference.
- Keep `safeReturnTo` and base-path normalization for genuine authentication
  returns. Do not remove all assessment return URLs or add a competing provider.

### 2. Keep old asynchronous requests inside their authentication session

The [Axios interceptor](../../frontend/src/api/axios.ts) independently redirects
on refresh failure and writes refreshed tokens on success. Its current refresh
operation has no session-generation check. `AuthContext.refreshSequence` fences
account refresh state, but does not fence these token writes and redirects.
This is a source-identified race to cover during implementation; it was not
exercised by the browser reproduction.

Track an authentication generation across logout and successful login. Bind
requests, refresh work and the retry queue to the generation that started them.
After the generation changes, reject stale work without restoring old tokens,
clearing the next account's tokens, redirecting, or replaying the previous
account's request with the new account's credentials. For an expiry within the
same generation, retain the existing safe reauthentication destination. A
delayed response must not recreate finding 4 after the route guards are fixed.

### 3. Classify load failures and always render recovery

- Add one assessment-load error classifier for campaign and direct assessment
  routes. Preserve meaningful domain codes, such as removed campaign
  participation. For broad `REQUEST_REJECTED` or uncoded responses, distinguish
  401, 403, 404 and transient failures using HTTP status. Do not label every
  campaign load failure as an invalid invitation or every direct assessment
  failure as a draft-loading problem.
- Keep this adjustment scoped to assessment loading. The shared error helper's
  operation-specific validation fallbacks have other consumers and existing
  tests; changing them globally is unnecessary to fix this finding.
- Render the load-error state independently of `assessmentStep`, before
  dashboard/review/workspace rendering. Only advance normal route state after
  a successful load. Cover overview, practice, module and submission-review URLs.
- Supply Home recovery for both campaign and direct links. Preserve a safe
  destination only for the explicit account-switch action. Do not fetch a model,
  acquire a practice lease, or show old answers after access was denied.
- Add matching English and Portuguese messages. No assessment ownership changes,
  new access grants, scoring changes or database migration are needed.

## Verification required for the fix

| Scenario | Required assertion |
| --- | --- |
| Ana signs out of a campaign practice; Carla signs in in the same tab | Neutral logout URL; Carla reaches Home; no request to Ana's exact assessment after Carla's ordinary login. |
| Different accounts that both have access to the assessment | Ordinary logout still clears the return; a deliberately opened link still works. |
| Signed-out bookmark, failed session refresh, explicit account switch | Safe return retained, exact ID/context preserved, backend authorization applied. |
| Direct, campaign, module, practice and submission-review load denied | Visible account-appropriate error and Home action; no blank content, old answers, model fetch or edit lease. |
| 403 + `REQUEST_REJECTED`, uncoded 403, 404, participation-specific error, network/5xx failure | Distinct useful explanations and recovery; no false invitation diagnosis. |
| Slow save, save failure, cancelled editor leave, evaluator save | Existing leave behavior respected before session removal. |
| Delayed old 401, refresh success/failure, queued requests across logout and another login | No navigation override, old-token restoration, next-session token clearing or cross-session retry. |
| Organization/curator guards, including nested assessment and legacy routes | Explicit logout destination survives all competing effects. |
| Password-change success, profile/access gates and invitation registration | Status and deliberate return preserved where required; generic Sign out clears return; setup and access boundaries remain enforced. |
| Malformed/external return URL, `/filipevm` normalization, Back/reload, pt-PT/en | Existing sanitizer retained; correct routing and readable recovery without redirect loops. |

Extend the existing logout browser check to assert the complete URL and actually
log in as the next account. Add behavior tests for the auth transition and error
classifier, rather than only testing that `safeReturnTo` accepts a local URL.
Use fixtures for routing/error races and a fresh disposable backend case for the
two-organization authorization journey. Preserve original smoke-test assessments
560–562. Close finding 4 only after the fixed journey and genuine-link returns
have both been verified.

## Investigation checks actually run

- Original report and both original screenshots inspected; frontend auth,
  route, save/release and error paths traced to backend access policy.
- Two isolated Chromium checks passed against the current frontend with mocked
  accounts and API responses. The first reproduced ordinary logout inheriting
  `draftId=41&campaignId=864&assignmentId=99`, the next account returning to that
  URL, and a 403 leaving only the header. The second confirmed that a link opened
  while signed out retains its destination. These assert the observed current
  behavior; they are not passing acceptance tests for a fix.
- [Recorded browser observations](../smoke-test-2026-12-12/issue-4/browser-observations.json)
  and [current access-failure screenshot](../smoke-test-2026-12-12/issue-4/next-account.png).
  The reproduction used the existing `assessment.fixture.ts` and a temporary
  harness under `/tmp/smoke-issue4-investigation`; no real account credentials or
  application database were used.
- Three frontend unit-test files passed: `authRedirect.test.mts`,
  `accountAccess.test.mts`, and `requestError.test.mts`.
- A direct error-helper check returned `assessmentInvitation` for 403 +
  `REQUEST_REJECTED` with that fallback, versus `insufficientPermissions` for
  an uncoded 403.
- `./mvnw -o -q -Dtest=OwnershipAccessContractTest test`: three backend tests
  passed, no skips. These exercise current ownership/grant/availability policy
  with mocks; no live cross-account backend journey was run.

At the investigation stage, application source and application data were unchanged.
The linked follow-up records the subsequent implementation and its checks.
