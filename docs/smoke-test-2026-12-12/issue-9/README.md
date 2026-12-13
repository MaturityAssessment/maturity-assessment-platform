# Finding 9: question edit attribution

Implemented on 2026-12-13 for the clarified scope: show the last saved editor's
initials beside each question, with their full name in a tooltip. The existing
Activity log remains the place to inspect the detailed edit history.

The badge identifies the respondent who most recently saved an answer change,
justification change or answer removal. It represents the question's latest
saved edit, rather than its original author, module assignee, assessment creator
or current editor. Unchanged saves, rejected saves, evidence edits and evaluator
reviews do not replace it. A cleared question retains the identity of the person
who cleared it. Questions without a recorded edit have no badge.

The assessment response now includes `questionLastEditors`, keyed by question ID.
It is derived from the existing audit snapshots with one query per assessment,
independent of the Activity log's 50-row pagination. The query selects the latest
respondent answer/justification edit, excludes superseded entries, and breaks
timestamp ties by log ID. Historical name snapshots survive later account
changes; older records without a name fall back to their recorded email. No
database migration or audit-history rewrite is needed.

The badge updates from successful autosaves and the existing team refresh, and
remains visible in read-only and evaluation views. English and Portuguese labels
identify it as the last editor; pointer hover and keyboard focus both reveal the
tooltip. Existing reviewer controls remain beside it.

Validation:

| Check | Result |
| --- | --- |
| Shared-assessment PostgreSQL integration tests | 77 passed, including saved/unchanged/justification/cleared/rejected changes, authenticated API readback, pagination, timestamp ties, reviewer exclusion, consolidation and historical identities. |
| Assessment lifecycle and audit unit tests | 149 passed. |
| Frontend assessment unit tests with `--test-isolation=none` | 304 passed. |
| Focused last-editor Playwright tests | 3 passed: English desktop, Portuguese mobile, hover/focus, colleague refresh, reload, failed save and clear. |
| Existing assessment workspace Playwright tests | 15 passed. |
| TypeScript, message catalog validation, changed production-file ESLint and `git diff --check` | Passed. |

Backend integration tests used a new disposable PostgreSQL database. Browser
tests used the production frontend with mocked API responses. No application
data was changed or deployment performed. A separate by-person answer view,
change notifications and note-specific authorship are outside the clarified
question-attribution scope.
