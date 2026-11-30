# UX baseline: 29 November 2026

The platform's interface before the redesign work.

## Method and limits

- Walkthrough of the locally running app by an AI assistant (Claude Code), using
  automated browser control. Code version: commit `ac3775f`.
- Accounts: a platform admin (also an organization admin) and a new regular member.
- Viewport 1440x900; two screens also at 390px. Local development data.
- This is a heuristic inspection, **not user testing**: no participants, tasks, timings or
  questionnaire scores. Findings should be validated with users.
- Not covered: model editor and structure explorer, evaluator review screen, campaign
  creation, submission, Discussion and Logs tabs, target profile comparison.

## Strengths

| Observation | Screenshots |
| --- | --- |
| Hierarchy navigation: dimension cards, module/practice tree, breadcrumbs | `assessment-overview`, `assessment-module`, `assessment-question` |
| Progress, completion states and autosave feedback | `assessment-overview`, `assessment-module` |
| Results summary: level, scale position, strongest dimension, improvement focus | `results-full` |
| Consistent search, filter and table pattern | `campaigns`, `maturity-models`, `evaluate` |

## Problems, ordered by effect on team answering and understanding results

| # | Problem | Screenshots |
| --- | --- | --- |
| 1 | Shared work is a banner added on top of the page, placed differently between screens; reading and editing look very similar | `shared-assessment`, `member-practice`, `shared-editing`, `shared-occupied`, `shared-manage` |
| 2 | An editor who closes the tab is told they themselves are editing and cannot resume until the lock expires (90 s by default) | `shared-return` |
| 3 | Weak next step: faint "Next Practice", solid secondary actions, Dashboard opening with declined requests | `assessment-question`, `assessment-overview`, `dashboard` |
| 4 | Primary actions are near-black, blue or indigo depending on the screen | `login`, `maturity-models`, `dashboard` |
| 5 | Results name weak areas but do not link to them or to an action | `results-full` |
| 6 | Tables overflow at 1440px, hiding columns or actions | `maturity-models`, `evaluate`, `campaigns` |
| 7 | At 390px the Dashboard is unusable and the assessment header collapses | `mobile-dashboard`, `mobile-practice` |
| 8 | Internal values shown to users (`DECLINED`, `ACTIVE`, organization ID) | `dashboard`, `organization` |
| 9 | Different navigation and header styles between list, detail and assessment pages | `campaign-detail`, `model-new`, `assessment-question` |

Screenshots are in `screenshots/` (`.png`). Advisor feedback received before this
walkthrough: color highlights do not always guide interaction intuitively.
