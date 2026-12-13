# Scoring result consumers — implementation and evidence

**Local historical follow-through completed 13 December:** all 14 corrected assessment pages were rendered in Chromium with actual read-only database result/model requests and their 28 real PDF/XLSX downloads were audited independently; both dynamic campaign workbooks were regenerated and checked. [Execution evidence](artifacts/historical-apply-2026-12-13/execution.md) records 14 passing browser tests and 2,650 strict actual-file assertions. Browser identity/navigation scaffolding remains synthetic; standalone controller verification does not retest JWT filters. The earlier oracle-fed/mock-browser evidence below remains a separate prior review run. No deployment/publication occurred.

Final evidence refresh: 13 December 2026.

Scope: frontend transformations, result charts, target/campaign presentations, and actual PDF/XLSX generation. Backend/persistence evidence is tracked separately in `verification.md`; browser API fixtures and oracle-fed exports below are deliberately not represented as database integration.

## Independent re-review of committed remediation, 13 December 2026

The separate consumer reviewer inspected commit `1a2ed0e` and independently worked the original option identities and direct-parent averages. The values in the reference table below agree. The re-review found and corrected three further defects: radar tooltips rendered a projected `4.3 / 5` as `430%`; campaign workbooks could label assignment/dimension sheets with a different scale from their summary; and the scale-point input imposed a maximum of 10 while editor validation, API validation and help accept 100. New assertions failed for these reasons before their fixes. The main reviewer independently checked the changes.

Fresh evidence supersedes the earlier execution counts below: **727/727** standard coverage tests, **42/42** focused consumer tests, **2/2** Chromium tests, and **5/5** deliberate consumer mutations rejected. There are no skips. Source coverage remains **94.94% lines / 87.20% branches** for the focused transformation group and **94.76% / 85.01%** for the complete frontend suite. The production build, typecheck, messages and lint checks pass. The original model's 45 question PDF review values, percentages and states, plus nine dimension values and reopened XLSX numeric cells, now have direct raw-input or independently calculated assertions. The main reviewer's separate actual-file readback executes 1,983 assertions without importing the engine or expected-output generator.

The baseline reproduction now pins immutable pre-remediation commit `56c944192a27359f75b2650abb8ce9cf6dba31cb`; `HEAD` had advanced and could no longer reproduce the advertised failures. Consumer mutations now run in fresh temporary copied trees and never modify repository scoring sources. Full commands, measured bundle coverage, honest exclusions, findings, source/input fingerprints and refreshed evidence are in [the independent consumer review](artifacts/review-2026-12-13-consumers.md) and [the refreshed consumer manifest](artifacts/consumer-manifest.json). Prior logs below remain archived execution history. Current screenshots show [normalized item counts](artifacts/review-2026-12-13-normalized-score-distribution.png) and the [corrected radar tooltip](artifacts/review-2026-12-13-radar-model-scale-tooltip.png).

A further independent check found that the original export-test adapter supplied five questions per dimension, despite the raw hierarchy containing **5, 6 and 4**. Its grand total remained 15, so total-only assertions missed the error. The adapter now derives counts from raw hierarchy; generated PDF item counts and XLSX dimension counts are asserted and the six original files were refreshed. The strict independent byte readback now executes **1,983 assertions**, including all 40 element exact fractions, states and completion values, histogram boundaries, scores, levels and per-dimension counts. This finding changed the test inputs and evidence, not production result-count calculation.

## Result contract implemented

- Item distributions consume question `elementResults.normalizedScore` and their final states. Computed and flagged questions count, including zero and hidden defaults; withheld/unanswered/unscored items do not. Snapshots define participation, so stale review rows do not introduce hidden questions. Legacy results without snapshots use type-aware review units.
- Five normalized score ranges are `[0,.2)`, `[.2,.4)`, `[.4,.6)`, `[.6,.8)`, `[.8,1]`, independent of the model's maturity-level count. Labels are percentages; item scores are not awarded maturity levels. Exact bin comparisons have no authored-threshold tolerance. New snapshots use their optional exact numerator/denominator with BigInt arithmetic, so values whose binary64 projections coincide can still occupy different bins. Legacy snapshots retain numeric comparisons.
- Objective/manual objective review scores and N/A scores use 0–1. Non-N/A manually scored open answers use the model's 1–N scale; only those are normalized with `(score−1)/(N−1)` (the editor accepts 2–12 levels; defensive legacy one-level metadata maps its sole minimum 1 to 0, matching the backend). A zero manual override is retained. An accepted objective ignores a stale manual score; an adjusted objective adopts its manual score. Accepted non-N/A open answers adopt their manual score.
- Numeric awarded levels come from the backend field or a unique case-insensitive model-defined level-name match. Duplicate or case-colliding names leave the legacy numeric award unavailable; an explicit backend numeric award retains priority. Hardcoded English names, text patterns and rounding a score no longer invent an award. Dashboard percentages consume canonical normalized results, stored global snapshots or authoritative percentages; rounded display scores cannot recover a missing percentage.
- PDF and XLSX distinguish raw review-score units, canonical normalized scores, projected aggregate display scores, awarded levels, completion percentages and states. Hidden defaults can have a canonical result without a review score. Unavailable legacy values remain absent; they are not zero or withheld. Withheld dimensions remain in exports.
- Campaign UIs consume backend projected scores with model-scale labels and normalized target gauges. Public reports name the score scale, display `/N` when supplied, and show the canonical normalized overall percentage when available. Campaign XLSX includes both normalized and display means; no campaign percentage is reconstructed in the frontend. Older frozen summaries may lack the new optional fields.
- Choice labels preserve explicit option identity. A score-only legacy response identifies a label only when exactly one option matches; duplicate-scored options yield `Unavailable option identity`.

## Independently established examples

Raw model/input fixture SHA-256: `ed0f27d8242893aa4ab9a76aed462f7d56987990271da3c9669f8eb517df7e3f`. The audited reference derivation and original hierarchy are in [reference-cases.md](reference-cases.md) and [reference/model-894-expected.json](reference/model-894-expected.json). Consumer exports never obtain these expected numbers from production scoring helpers or old saved results.

| Original assessment | Independent dimension scores | Independent global score | PDF percentage | Projected overall /5 | Award |
| --- | --- | --- | --- | --- | --- |
| 560 | 5/6, 19/24, 13/16 | 13/16 | 81.25% | 4.3 | 5 |
| 561 | 1/3, 5/24, 3/16 | 35/144 | 24.3056% | 2.0 | 2 |
| 562 | 7/16, 2/3, 7/16 | 37/72 | 51.3889% | 3.1 | 3 |

`scoringArtifacts.test.mts` constructs a consumer API-shaped reference from the original response identities and independently derived expected elements, generates all six files, reopens each XLSX, extracts each PDF with `pdftotext`, and checks all 15 final question scores and units. PDF percentages are presentation rounding to four decimal places; numeric XLSX cells retain the original double values.

For 560 the 15 scores (three 1/2, five 3/4, seven 1) yield chart counts **0, 0, 3, 5, 7**, totaling 15. The baseline chart instead returned **15, 0, 0, 0, 0** labeled as maturity levels. A separate fixture proves that zero/default scores count and hidden stale reviews do not. Original-894 artifacts are [560 PDF](artifacts/model894-assessment560.pdf), [560 XLSX](artifacts/model894-assessment560.xlsx), [561 PDF](artifacts/model894-assessment561.pdf), [561 XLSX](artifacts/model894-assessment561.xlsx), [562 PDF](artifacts/model894-assessment562.pdf), and [562 XLSX](artifacts/model894-assessment562.xlsx).

The synthetic artifact reference independently covers objective 1/2, manual open-answer 3 on 1–5 → 1/2, open-answer N/A 13/20, a hidden default 0, a withheld dimension, a flag, and target requirements expressed as levels versus normalized percentages. Actual files are [consumer-reference.pdf](artifacts/consumer-reference.pdf), [consumer-reference.xlsx](artifacts/consumer-reference.xlsx), and [campaign-reference.xlsx](artifacts/campaign-reference.xlsx). Extracted PDF text is retained alongside each PDF.

## Assertion and feature mapping

| Consumer behavior | Executed assertions |
| --- | --- |
| Regression distribution, totals, all bin boundaries | `scoringConsumers.test.mts`: 15-item counts; exact/below/above .2 including coincident binary64 projections; .4/.6/.8 and 0/1; maturity-scale sizes 1/2/5/9; totals and percentages |
| Participation and state | Same file: zero, default, flag, withheld, unanswered, unscored, invalid/non-finite score, empty inputs and stale rows |
| Type-aware review units | Same file: every objective type at 0/.65/1; out-of-range rejection; open-answer midpoint/one-level case; open N/A; adopted zero; stale accepted override |
| Review deltas | `assessmentResults.test.mts` plus unchanged-adjustment case: normalized raise/lower/equality, item counts and delta totals |
| Award and percentage fidelity | Same focused suite plus `dashboardAssessments.test.mts`: explicit/backend/model-defined awards, duplicate/case-colliding legacy names, absent awards, canonical 0, repeating fraction, withheld/absent and informational-flag values; no guessed level or recovered rounded score |
| Option identity and readable responses | Duplicate-scored options with/without explicit identity; multiple selection including empty; boolean zero/one; arbitrary/reversed scale endpoints; numeric/percentage zero; numeric-looking free text |
| API reference → exported numeric data | `scoringArtifacts.test.mts`: original 894 inputs for all three assessments, all question values, canonical overall values, chart totals, exact ratio audit columns, generated PDF text and reopened XLSX numeric cells |
| Targets and campaigns | Artifact tests distinguish overall level targets from dimension percentages; generated campaign XLSX preserves normalized zero, display score, target minimum, a flagged numeric participant with NOT_EVALUATED target, and a withheld participant. `scoringPresentation.test.mts` renders public/target/completion components with React, checking units, absence, flags and percentages |
| Visible result page and download flow | `scoringConsumers.spec.ts`: Chromium page displays four scored items including zero, percentage range labels, actual downloads with XLSX cell checks and PDF signature; screenshot inspected |

Existing legacy result tests used objective review scores 2/3/4 as if they were maturity-scale inputs. They now use their equivalent normalized values .25/.5/.75 while retaining the original ordering, increase/decrease and note assertions. The old dashboard display-score fallback assertion was replaced with absence when canonical percentage information is unavailable. These changes correct incompatible units; they do not increase numerical tolerances or remove valid assertions.

## Executed commands and results

Commands run from `frontend/` using Node v26.3.0 and Yarn 4.16.0. Normal isolated Node test processes and the local browser server required approved sandbox escalation; direct sandboxed Node `--test` initially reported only file failures, while direct execution/`--test-isolation=none` exposed the real assertion results. The normal repository commands were subsequently run with working isolation.

| Check | Result | Evidence |
| --- | --- | --- |
| `yarn test` | PASS, 727 tests; 0 failures, 0 skips | [normal test log](artifacts/frontend-standard-test-results.txt) |
| `yarn test:coverage` | PASS: 94.76% lines / 85.01% branches / 94.26% functions against repository thresholds (90/75/90) | [normal coverage log](artifacts/frontend-standard-coverage.txt) |
| Focused consumer coverage command below | PASS, 42 tests, no failures or skips | [consumer coverage](artifacts/consumer-coverage.txt) |
| `SCORING_EVIDENCE_DIR=../docs/scoring-correctness/artifacts node --no-warnings --experimental-strip-types --test --test-isolation=none tests/unit/app/assessment/scoringArtifacts.test.mts` | PASS, 3 tests; actual PDF/XLSX files read back | [export log](artifacts/export-results.txt) |
| `yarn build` | PASS, optimized production build including type/lint checks | [build log](artifacts/frontend-build.txt) |
| `yarn typecheck`, `yarn check:messages`, `yarn lint` | PASS | [typecheck](artifacts/frontend-typecheck.txt), [messages](artifacts/frontend-messages.txt), [lint](artifacts/frontend-lint.txt) |
| Chromium command below | PASS, 1 browser test, 10.5 seconds | [browser log](artifacts/consumer-browser-results.txt), [inspected screenshot](artifacts/normalized-score-distribution.png) |
| `python3 scripts/verify-scoring-consumer-mutations.py` | PASS: all three wrong changes detected by assertions; original sources restored | [mutation results](artifacts/consumer-mutations.json) |

```bash
node --no-warnings --experimental-strip-types --test --test-isolation=none \
  --experimental-test-coverage \
  --test-coverage-include='src/app/assessment/assessmentResults*.ts*' \
  --test-coverage-include='src/app/dashboard/dashboardAssessments.ts' \
  --test-coverage-include='src/lib/maturityFormat.ts' \
  tests/unit/app/assessment/assessmentResults.test.mts \
  tests/unit/app/assessment/scoringConsumers.test.mts \
  tests/unit/app/assessment/scoringArtifacts.test.mts \
  tests/unit/app/assessment/scoringPresentation.test.mts \
  tests/unit/app/assessment/evidenceReferences.test.mts \
  tests/unit/app/dashboard/dashboardAssessments.test.mts

PLAYWRIGHT_CHROMIUM_EXECUTABLE=/home/renato-desktop/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell \
  yarn playwright test scoringConsumers.spec.ts
```

The first browser attempt could not bind localhost within the sandbox. Approved escalation enabled the server. The configured browser revision 1255 was absent; the existing Chromium 1259 binary was used explicitly. An ambiguous axis-label locator then matched both tick and tooltip; selecting the actual axis tick fixed the test without changing product behavior. The final browser test completed with no uncaught page errors or unexpected API requests. API values in this browser fixture are mocked; it verifies the visible page and real download flow only.

## Measured execution coverage and gaps

Focused source coverage: `assessmentResults.ts` **100% lines / 88.71% branches / 100% functions**; `assessmentResultsExport.ts` **96.92% / 86.83% / 88%**; `dashboardAssessments.ts` **92.51% / 85.53% / 90%**. The broader helper `maturityFormat.ts` is **45.95% / 87.50% / 50%** in this focused command because its label-format and projected-score wrapper functions are exercised through separately compiled React components/browser paths, not this source import. The source group is **94.94% lines / 87.20% branches**. These numbers measure executed code, not mathematical rule completeness.

Renderer/React code is additionally measured as the esbuild-produced executable bundles (these TSX sources are not directly executable by Node's type stripper). Run:

```bash
SCORING_COVERAGE_DIR=test-results/scoring-consumer-coverage \
node --no-warnings --experimental-strip-types --test --test-isolation=none \
  --experimental-test-coverage \
  --test-coverage-include='**/exports.mjs' \
  --test-coverage-include='**/campaign.mjs' \
  --test-coverage-include='**/PublicCampaignReportView.mjs' \
  --test-coverage-include='**/TargetProfileResults.mjs' \
  --test-coverage-include='**/AssessmentCompletionResults.mjs' \
  tests/unit/app/assessment/scoringArtifacts.test.mts \
  tests/unit/app/assessment/scoringPresentation.test.mts
```

[Renderer coverage](artifacts/export-renderer-coverage.txt) retains exact measured bundle paths and uncovered lines. Download wrappers, optional organizer/profiling metadata, campaign translation/recipient fallbacks, unavailable date branches, empty target requirements and some UI fallback branches are not all exercised by this Node coverage run. Browser download wrappers were executed by Chromium, without collecting Chromium branch coverage. No merged Node/Chromium percentage is claimed. Defensive malformed/out-of-range exact snapshot ratios and arbitrary/cyclic JSON response formatting are outside valid scoring inputs; profiling export metadata and unrelated dashboard fallback/date branches are identified in the focused report. These gaps are not presented as completed full branch coverage.

## Adversarial checking and review resolution

Before implementation, four new consumer regressions failed for the intended reasons: wrong 15-item buckets; lost default/stale participation; incorrect dashboard 1/5→20% scaling; invented numeric maturity award. Those failures were observed by running `scoringConsumers.test.mts` directly before editing production code. The retained `python3 scripts/verify-scoring-consumer-baseline.py` additionally reproduces all four assertion failures against immutable HEAD consumer sources in a temporary copy, recording source/test hashes and full failures in [consumer-baseline.txt](artifacts/consumer-baseline.txt). It never replaces working implementation files.

The retained mutation command deliberately changes valid normalized-score admission from `>=0` to `>0`; assertions for authoritative zero/default participation, per-type zeros and boundary totals fail. A second mutation changes PDF review units back to `/5`; both the synthetic generated-PDF assertion and original-894 generated-PDF assertions fail. A third mutation ignores exact chart ratios and fails the coincident-projection boundary assertion. The command’s `finally` restoration and recorded restored-source hashes establish that none of the three mutations remains in the workspace; the full unmutated suite was rerun afterward.

Independent review found that score-only choice exports still guessed the first label among duplicate-scored options. The export now reports unavailable identity unless the option is explicit or uniquely identified; all three cases have assertions. The main agent identified stale objective accepted-manual scores; the consumer fallback now follows adoption rules and has a dedicated regression. Final audit also identified accepted duplicate/case-colliding maturity names. Both legacy numeric-award consumers now require a unique match; two existing tests first failed for the intended reason ([label baseline](artifacts/consumer-label-baseline.txt)) and pass with the correction. Explicit backend award priority is asserted in both duplicate cases.

Public report scale metadata, canonical campaign means, retained numeric flags and exact histogram comparisons were coordinated with the backend owner/reviewer; existing stored/public historical snapshots are not silently rewritten.

## Evidence identity and limits

`artifacts/consumer-manifest.json` binds frontend production files, tests, raw/reference fixture files and generated artifacts by SHA-256. A changed input, source or artifact invalidates the corresponding claim until rerun. Actual consumer reference files are sanitized and contain no respondent personal data. Tests use synthetic context or the sanitized model-894 hierarchy/responses.

The preceding consumer code-review run performed no historical writes. The subsequent authorized local correction and real-database consumer checks are documented at the top of this report. Previously downloaded files and frozen/public historical snapshots remain preserved; no deployment or republishing occurred. Final application/persistence verification and any historical comparison/repair limitations are reported in [verification.md](verification.md) and [impact.md](impact.md).
