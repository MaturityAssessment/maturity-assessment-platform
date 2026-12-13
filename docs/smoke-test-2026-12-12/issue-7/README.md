# Finding 7: tour invitations and current navigation

Implemented on 2026-12-13. The clarified problem is the missing global opt-out on
invitations after the initial Home invitation, plus outdated navigation guidance.
Prompt timing, eligibility, tour identities and versions remain unchanged.

Every signed-in page-tour invitation now offers **Turn off tour recommendations**,
including subsequent Home guidance and workspace pages. Assessment overview,
module and practice invitations offer the same action for standalone and campaign
assessments. It uses the existing account preference endpoint and shared invitation
UI: saving disables the invitation controls, a failed save offers retry, and success
removes the invitation. It does not mark tours as dismissed or completed. Manual
replay and re-enabling recommendations through Settings remain available.

English and Portuguese guidance now matches the current platform:

- Home describes Home, My assessments, Organization and Model library. Campaign
  assessments appear in My assessments; Organization contains shared work, results
  and pending decisions. Campaign management belongs to the curator portal.
- Assessment tours point to the existing My assessments control and list, including
  campaign assessments. Draft, requested-change, submitted and completed guidance
  uses the corresponding save/return instructions. Obsolete instructions to close
  the tab and return through a campaign invitation link were removed.

Verification uses the production frontend with mocked API responses, not the
application database or the original smoke-test accounts. The focused browser
coverage exercises desktop (1440 px) and mobile (375 px) invitations, opt-out
persistence across reload, manual replay, failed-save retry and the campaign
return/reopen journey. See
[page invitations](../../../frontend/tests/browser/guidedTourOptOut.spec.ts) and
[assessment tours](../../../frontend/tests/browser/assessmentTours.spec.ts).

Validation completed successfully:

| Check | Result |
| --- | --- |
| `yarn test:assessment` | All 32 assessment unit-test files passed. |
| Focused tour, Home and assessment-localization tests with `--test-isolation=none` | All 61 tests passed. |
| `yarn typecheck` | Passed. |
| `yarn check:messages` | Passed: English/Portuguese keys, ICU syntax and arguments agree. |
| ESLint on all changed production TypeScript files | Passed without warnings. |
| Playwright: `guidedTourOptOut.spec.ts` and `assessmentTours.spec.ts` | All 20 desktop/mobile browser tests passed. |
| `git diff --check` | Passed. |

Browser tests used the installed Chromium through
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` and a dedicated local Next.js test server.
No deployment or application-database smoke rerun occurred.
