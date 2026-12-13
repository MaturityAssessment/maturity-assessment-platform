# Independent consumer review — 13 December 2026

Outcome: **PASS for the reviewed consumer scope**, after three justified product fixes, one original-input export-adapter correction and two evidence-tool fixes. This report does not claim database integration, deployed behavior, historical repair, exhaustive branch coverage or correctness for all possible models. Root owns the consolidated outcome.

The consumer reviewer independently inspected the actual committed remediation diff (`56c9441..1a2ed0e`), current editor fields/validation, original model/response fixture, transformations, actual charts, generated reports and executed assertions. Production scoring helpers and saved result snapshots were not used to derive expected numbers. Root subsequently reviewed these fixes and independently read back the generated files.

## Independent calculations and authority

`QuestionTypeFields.tsx` authors normalized choice scores, question scale endpoints and direction. `QuestionEvaluationControls.tsx` uses normalized objective/N/A manual scores and the model's maturity levels for ordinary manual open answers. Thus objective 1/2 stays 1/2; an open score 3 on 1–5 is `(3−1)/(5−1)=1/2`; open N/A 13/20 stays 13/20. Display projections, levels, percentages and completion are distinct. A zero is scored; absent/withheld is not a numeric zero. `AggregationRuleField.tsx` and editor aggregation help combine direct-child scores at each configured parent.

The original raw input SHA-256 is `ed0f27d8242893aa4ab9a76aed462f7d56987990271da3c9669f8eb517df7e3f`. All original questions are authored multiple choices. I selected each option by its original `choiceIndex`, read that option's authored decimal score as a Python `Fraction`, then averaged questions in each practice, practices in each module, modules in each dimension and dimensions globally. I checked the expected fixture only after that derivation. No stored `initialScore` or old aggregate supplied the expected answer.

| Assessment | Module scores by dimension | Dimension scores | Global; percentage; exact display /5 |
| --- | --- | --- | --- |
| 560 | `(11/12, 3/4); (3/4, 5/6); (7/8, 3/4)` | `5/6, 19/24, 13/16` | `13/16; 325/4%; 17/4` |
| 561 | `(5/12, 1/4); (1/4, 1/6); (1/8, 1/4)` | `1/3, 5/24, 3/16` | `35/144; 875/36%; 71/36` |
| 562 | `(1/2, 3/8); (2/3, 2/3); (1/4, 5/8)` | `7/16, 2/3, 7/16` | `37/72; 925/18%; 55/18` |

These agree with every corresponding fixture element. Assessment 560's three 1/2, five 3/4 and seven 1 occupy normalized chart bins `[0,.2), [.2,.4), [.4,.6), [.6,.8), [.8,1]` as `0,0,3,5,7`, total 15. The consumers do not award item maturity levels. The original expected fixture fingerprint remains `b06cd89388120bf0cc1c3b3b85714a0afe7d85c1c773b7529879305cf339ebb4`; no expected values were regenerated from engine output or weakened.

Root's separately implemented `reference/audit-generated-artifacts.py` independently repeats raw-option/direct-parent arithmetic, opens XLSX ZIP/XML and extracts real PDF text. Its final generated-file readback passes **1,983 assertions**. It uses no production or reference-output helper. See `review-independent-export-readback.json` and the manifest fingerprints.

## Findings and resolutions

1. **Radar score units:** with three dimensions the page enters its radar branch. Its tooltip interpreted projected `4.3` as a normalized value and printed `430%`. The new browser test failed with actual values `430%,430%` versus expected `4.3 / 5,4.3 / 5` (`review-2026-12-13-radar-baseline.log`). The production tooltip now uses the existing model-scale formatter. Final Chromium checks and an inspected screenshot show `4.3 / 5` for both series. The old browser fixture had only two dimensions and missed this branch.
2. **Campaign workbook scale identity:** backend results reported maximum 5, but a caller fallback of 9 caused the summary to say 5 and assignment/dimension sheets to say 9. A reopened actual XLSX assertion failed `9 !== 5`. All sheets now consistently use the recorded result scale, falling back only when that metadata is absent. The existing independent zero/flag/withheld and target assertions remain active.
3. **Authored scale capability:** the oracle reviewer found HTML `max=10` while editor validation/help and API validation accept 2–100 points. A real React-rendered control assertion failed, showing `max="10"` and value 100. Its maximum now agrees with the existing supported range of 100. No rule family was removed or redefined. Findings 2 and 3 have two baseline assertion failures in `review-2026-12-13-consumer-findings-baseline.log`.
4. **Historical baseline tool:** `verify-scoring-consumer-baseline.py` read `git show HEAD`, which had advanced to the correction. It now pins the immutable pre-remediation commit `56c944192a27359f75b2650abb8ce9cf6dba31cb`, copies sources into a temporary tree and reproduces all four advertised assertion failures.
5. **Mutation isolation:** the old consumer mutation tool temporarily edited shared repository sources. It now creates fresh temporary source/test/message/reference copies with an external dependency symlink, removes evidence-output environment overrides, and never modifies repository scoring files. All five seeded changes fail through named assertions; source fingerprints confirm the working sources stayed unchanged.
6. **Original export-input fidelity:** the oracle reviewer independently found that the original-894 export test fabricated each dimension's `totalQuestions` as 5. The raw hierarchy actually has 5, 6 and 4 questions. Their sum is still 15, explaining why the old grand-total assertions missed this discrepancy. A new Node assertion failed with actual `[5,5,5]` versus independently derived `[5,6,4]`; the separate actual-file audit also failed on saved XLSX count 5 versus raw count 6 (`review-2026-12-13-export-count-independent-baseline.log`). The adapter now counts the raw hierarchy, and the XLSX visible-question cells and PDF item counts have explicit assertions. All six original report files were regenerated, then independently read back with 1,983 assertions, covering the 40 element exact fractions/states/completion fields and histogram boundaries as well as scores, levels and question counts. This corrects the evidence adapter; production API result-count behavior was not changed.

Root independently inspected and agreed with product fixes 1–3. Stronger export assertions now compare each of 45 question PDF review numbers, canonical percentages and states directly with original option identities; nine dimension PDF scores/percentages and XLSX canonical dimension cells compare with the separately derived fractions above. These checks complement the reference-fed API transformation test; they do not represent a backend HTTP or persistence execution.

## Executed commands

Run frontend commands from `frontend/`. Node is v26.3.0, Yarn 4.16.0, Next 14.2.5. `pdftotext` is installed. Actual command exit statuses were collected as zero. Test counts below refer to executed tests, not imported files; suites overlap and must not be added together.

| Check | Result | Artifact |
| --- | --- | --- |
| `yarn test:coverage` | 727 tests, 727 pass, zero failures/skips; repository thresholds pass | `review-2026-12-13-frontend-full-coverage.log` |
| Focused coverage command below | 42 tests, 42 pass, zero failures/skips; actual reference files regenerated | `review-2026-12-13-consumer-coverage.log` |
| Renderer command below | 4 tests, 4 pass, zero failures/skips; real renderer bundles measured | `review-2026-12-13-renderer-coverage.log` |
| Chromium command below | 2 tests, 2 pass, 8.1 seconds; no uncaught page errors/unexpected API requests | `review-2026-12-13-browser.log` |
| `yarn build` | Optimized production build passes | `review-2026-12-13-frontend-build.log` |
| `yarn typecheck`; `yarn check:messages`; `yarn lint` | Each passes | corresponding `review-2026-12-13-frontend-*.log` |
| `python3 scripts/verify-scoring-consumer-baseline.py` | Runner passes by reproducing four expected historical assertion failures | `review-2026-12-13-consumer-baseline.log` |
| `python3 scripts/verify-scoring-consumer-mutations.py` | Five independent mutant copies rejected; repository sources unchanged | `review-2026-12-13-consumer-mutations.json` |
| `python3 docs/scoring-correctness/reference/audit-generated-artifacts.py` from repository root | 1,983 assertions pass against final actual files | `review-independent-export-readback.json` |

```bash
SCORING_EVIDENCE_DIR=../docs/scoring-correctness/artifacts \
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

SCORING_COVERAGE_DIR=test-results/scoring-consumer-coverage \
node --no-warnings --experimental-strip-types --test --test-isolation=none \
  --experimental-test-coverage \
  --test-coverage-include='**/exports.mjs' \
  --test-coverage-include='**/campaign.mjs' \
  --test-coverage-include='**/PublicCampaignReportView.mjs' \
  --test-coverage-include='**/TargetProfileResults.mjs' \
  --test-coverage-include='**/AssessmentCompletionResults.mjs' \
  --test-coverage-include='**/QuestionTypeFields.mjs' \
  tests/unit/app/assessment/scoringArtifacts.test.mts \
  tests/unit/app/assessment/scoringPresentation.test.mts

PLAYWRIGHT_CHROMIUM_EXECUTABLE=/home/renato-desktop/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell \
  yarn playwright test scoringConsumers.spec.ts
```

Normal isolated Node worker tests, local browser server binding and production build were executed with approved sandbox escalation. An initial sandbox-only browser attempt could not start the server; it is not counted as integration evidence. The baseline numerical browser failure and final successful browser execution used the working server environment.

## Measured coverage and limits

| Executed source | Lines | Branches | Functions |
| --- | --- | --- | --- |
| `assessmentResults.ts` | 100% | 88.71% | 100% |
| `assessmentResultsExport.ts` | 96.92% | 86.83% | 88% |
| `dashboardAssessments.ts` | 92.51% | 85.53% | 90% |
| `maturityFormat.ts` (direct source imports in focused command) | 45.95% | 87.50% | 50% |
| Focused source group | 94.94% | 87.20% | 91.25% |
| Full frontend suite | 94.76% | 85.01% | 94.26% |
| Actual bundled assessment exporter | 91.73% | 70.93% | 75.68% |
| Actual bundled campaign exporter | 91.15% | 30.77% | 50% |
| Bundled target component | 96.64% | 69.23% | 100% |
| Bundled completion component | 100% | 61.54% | 100% |
| Bundled public campaign report | 100% | 76.92% | 100% |
| Bundled question configuration (only scale-control rendering in this focused command) | 36.65% | 33.33% | 16.67% |

TSX components execute through esbuild bundles; this is separately measured executable bundle coverage, not merged source/V8/Chromium coverage. The numeric model-scale formatter is additionally exercised by real radar tooltip hover. Chromium branch coverage was not collected. Relevant unexecuted branches include profiling export metadata, optional dates/translation/recipient fallbacks, download wrappers in Node (executed in Chromium), unavailable target/empty-target variations, malformed exact-ratio defenses, arbitrary/cyclic JSON formatting, and unrelated dashboard metadata/date fallbacks. The exact uncovered line lists remain in the coverage logs. No claim of 100% semantic or branch coverage is made.

Existing assertions cover canonical zero/default participation, flag versus withholding/unanswered/unscored, all objective review types and manual/N/A units, duplicate choice identities, all histogram boundaries including exact ratios whose binary64 projections coincide, backend award priority, unique model-defined legacy level matching, canonical dashboard percentages, target percentages versus overall levels, original 894 inputs, and actual PDF/XLSX readback. The reviewed frontend consumes canonical API results; backend correctness and real persistence are separately verified by the backend/root reviewers.

No deployment, historical data write, campaign republication or modification of previously downloaded user files was performed. Refreshed `consumer-manifest.json` binds current production/test/tool sources, original inputs, reports, fresh logs and generated files by SHA-256. Prior execution logs remain archived rather than presented as current runs.
