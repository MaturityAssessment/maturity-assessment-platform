# Finding 12: plain respondent notes require an evidence date

Implemented on 2026-12-13 for the agreed behavior: an explanatory respondent note
can be created and edited without supplying a document/reporting-period date.
The original screenshot is
`.playwright-mcp/smoke/p2-07-ana-note-requires-date-us-format.png`.

A plain note is `TEXT` evidence without a `requirementCode`. Only non-empty note
text is required; question references remain optional. The shared editor hides
the source-date field for these notes, and respondent/read-only/evaluator details
omit the unknown-date label when no date exists. Saved source dates remain
preserved and visible in details. Creation/upload timestamps are never substituted
for `collectedAt`.

Files and links still need source dates for new or changed evidence. Text assigned
to a named requirement needs a date and a format accepted by that requirement.
Assigning an existing undated note to a named requirement reveals and requires
the date. Unchanged legacy evidence may retain an unknown date; existing known
dates cannot be cleared, including when removing a requirement classification.

The form, shared frontend save validation and backend evidence validation apply
the same plain-note exception. Plain notes do not satisfy named requirements or
participate in their historical/current freshness calculations. Existing generic
practice-evidence compatibility behavior is retained. The API and evidence-lifecycle
documentation describe the revised date policy. No schema migration is required.

Validation:

| Check | Result |
| --- | --- |
| Backend evidence, submission and lifecycle unit tests | 50 passed: undated create/edit, campaign context, classification/date/format enforcement, known-date preservation, missing required indicators and no unknown-date warning. |
| Frontend assessment unit tests with `--test-isolation=none` | 306 passed, including validation, payload/hydration, date controls and read-only details. |
| Focused note-date Playwright tests | 3 passed: English desktop standalone, Portuguese mobile campaign context, undated create/edit/reload, optional references, read-only details and reclassification requiring a source date. |
| Existing assessment workspace Playwright tests | 15 passed, including dated link evidence and read-only inspection. |
| TypeScript, changed production-file ESLint and `git diff --check` | Passed. |

Backend checks use mocked repositories; browser checks use the real local frontend
with fixture API responses and the installed Chromium via
`PLAYWRIGHT_CHROMIUM_EXECUTABLE`. The three focused journeys passed together after
correcting test locators for populated note fields; the 15 existing journeys passed
on the same production source. No application-database smoke rerun or deployment
is part of this follow-up.
