# Finding 11: progress counts appear to disagree

Implemented on 2026-12-13 for the requested compact module-link scope.

The original screenshots are
`.playwright-mcp/smoke/p3-01-ana-home-what-is-missing.png` and
`.playwright-mcp/smoke/p3-05-ana-overview-missing.png`.

The two counts describe different scopes: Home recommends work in one module;
the overview warns about incomplete practices the respondent has already left.
Untouched practices still affect overall progress and submission readiness, but
do not produce draft warnings. These completion rules remain in place.

The overview warning now uses at most two lines: the existing issue summary,
then an underlined link naming the first affected module. When several modules
need attention, a localized `+N modules` indicator accompanies the link. Module
locations use exactly the same practice scope as the issue summary, including
missing evidence and invalid answers. Returned assessments include all blockers,
even after a reload. Fixing a module removes it from the warning, exposing the
next affected module if necessary.

Long summaries and module names truncate on their respective lines; full text
remains in the accessible content and hover titles. The link supports keyboard
activation and preserves the assessment and campaign context, including when
different dimensions reuse a module code. Home now explicitly says its count
is for "this module" in English and Portuguese, with wrapping on small screens.

Validation:

| Check | Result |
| --- | --- |
| Focused dashboard, practice-progress, overview and Home unit tests | 50 passed, including warning scope, repeated module codes and correction/evidence updates. |
| Focused Playwright journeys | 7 passed: English and Portuguese at desktop/mobile widths, keyboard navigation, campaign context, warning removal after answering, multiple modules, mixed blockers, returned work and scoped Home counts without mobile overflow. |
| Existing assessment workspace Playwright journeys | 15 passed. |
| TypeScript, message-catalog checks, changed production-file ESLint and `git diff --check` | Passed. |

Browser checks use the real local frontend with fixture API responses and the
installed Chromium. The first run exposed incorrect desktop/mobile navigation
selectors in the new tests; all seven focused journeys passed after correcting
those selectors. No application-database smoke rerun or deployment occurred.

Screenshots demonstrate the two-line warning with a deliberately long module name:

- [English desktop](warning-en-1440.png) and [mobile](warning-en-375.png).
- [Portuguese desktop](warning-pt-PT-1440.png) and [mobile](warning-pt-PT-375.png).
