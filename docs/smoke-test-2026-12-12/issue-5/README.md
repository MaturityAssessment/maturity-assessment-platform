# Finding 5: calculated results and assessor guidance

Status: implemented and verified locally on 13 December 2026, following the
[agreed investigation and scope](../../plans/smoke-test-2026-12-12-issue-5-result-interpretation.md).

Automatic scoring produces final calculated results. Interpretation of answers,
evidence and results, recommendations and roadmap suggestions remain the
assessor's work. Their absence on an automatic assessment is expected and is not
presented as a warning or unfinished work.

## Changes

- The results badge uses “Resultados da avaliação” / “Assessment results.”
  Missing dates no longer fall back to “after review.”
- Recommendations and item-note sections render only when their respective
  recorded content exists, independently of one another. Empty optional guidance
  is omitted for both automatic and manual results. Unexpected historical
  assessor content on an automatic model is preserved. A note without a recorded
  classification no longer receives an invented “reviewed” badge.
- The “best improvement focus” card is now a factual lowest-score summary.
  It compares exact dimension snapshots when present, then normalized values,
  with display scores as the legacy fallback. It includes all true minima and
  excludes withheld or unavailable results. Dimension rows expose normalized
  percentages alongside display scores so rounded collisions can be understood.
- Calculation completion/coverage is collapsed under “Detalhes do cálculo” /
  “Calculation details.” The explanation distinguishes these percentages from
  maturity or evidence quality. Withheld results and calculation flags, including
  question flags, remain visible outside the collapsed table.
- A short explanation distinguishes each question's answer scale, the model's
  displayed score scale and separately assigned maturity levels.
- Result export data carries the model's automatic/manual flag using the
  existing `autoEvaluated !== false` convention. Automatic PDF/XLSX scores are
  labelled “Calculated score.” Empty recommendations are omitted; normal
  automatic exports omit reviewer-status and reviewer-note fields. Actual
  historical notes/classifications are retained; an inapplicable status in a
  retained XLSX review column is “Not applicable.” Manual exports retain their
  review scores, classifications and recorded notes. Report labels retain the
  existing English export language; translating reports belongs to finding 6.

No scoring rule, lifecycle transition, backend endpoint, stored assessment or
model definition was changed. Automatic feedback and roadmap generation were
not added. A new practice-results drill-down was not included.

## Verification

| Check | Result |
| --- | --- |
| `yarn test` | All 96 unit-test files passed. |
| Focused results, scoring consumers, real PDF/XLSX, presentation and campaign export tests with `--test-isolation=none` | 40 tests passed; the export content matrix includes eight automatic/manual cases for empty content, remarks only, notes only and both. |
| `yarn typecheck` | Passed. |
| `yarn check:messages` | Passed: English/Portuguese key sets, ICU syntax and arguments agree. |
| ESLint on all five changed assessment source files | Passed without warnings. |
| Playwright: `assessmentResultPresentation.spec.ts` and `scoringConsumers.spec.ts` | All 17 tests passed. |

The [browser tests](../../../frontend/tests/browser/assessmentResultPresentation.spec.ts)
reuse the sanitized original model/answers and independently corrected snapshots
for assessments 560–562 in both languages. Only route IDs and display metadata
are adapted to the existing intercepted API fixture. They check final result
labels, absence of empty assessor sections, the 15 scored items, correct minimum
dimensions and ties, expandable diagnostics, and visible calculation notices.
Eight additional browser cases cover content combinations on completed manual
results and automatic results with historical assessor content at a 375 px width.
The existing scoring browser tests verify chart units, tooltips and real
downloaded PDF/XLSX files.

The [artifact tests](../../../frontend/tests/unit/app/assessment/scoringArtifacts.test.mts)
read back actual XLSX cells and extract actual PDF text. The original three
assessments retain their expected scores, levels, zero scores, question counts
and distribution; automatic reports contain calculated-score labels without
reviewer placeholders. The separate content matrix checks that remarks and
notes are neither invented nor lost in either mode.

| Original assessment | Verified lowest underlying score |
| --- | --- |
| 560 / Norte | Protection, 19/24 normalized |
| 561 / Sul | Response and recovery, 3/16; distinct from Protection's 5/24 despite both displaying 1.8 |
| 562 / Centro | Governance and risk and Response and recovery, both 7/16 |

Browser execution used the installed Chromium 1259 binary through
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` because the runner's default cached revision was
absent. Localhost execution required leaving the restricted network sandbox.
All API calls were intercepted; no application database or real accounts were
used. This verifies the completed-results presentation rather than repeating
the full campaign, submission or manual-review workflow. No deployment occurred.
