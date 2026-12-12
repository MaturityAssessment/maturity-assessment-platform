# Scoring correctness remediation

Status: proposed implementation and verification plan, 12 December 2026. No scoring code or assessment data is changed by this document.

## Objective and release criterion

Every scoring feature accepted by the platform must have documented semantics and independently established expected outputs. An assessment must produce the same authoritative scores, states and levels through automatic submission, manual evaluation and correction workflows, and every result consumer must represent those outputs consistently.

The release criterion is zero unexplained differences against the approved verification matrix. Test coverage percentages and a passing legacy suite alone do not establish mathematical correctness. Unclear semantics require an explicit decision before implementing the affected behavior; do not invent fallback behavior or remove an existing editor capability to simplify the correction.

## Product scope and authority

The user has confirmed that the current model editor represents the intended model-authoring capabilities. Preserve that scope. Establish the scoring contract from its controls, explanatory text, validation, saved definitions and documented workflows. The runtime engine is the implementation under examination, not the authority for expected answers. If editor behavior, help text and persistence contradict one another, record the discrepancy and resolve its meaning rather than treating whichever implementation is convenient as correct.

The supplied metamodel, scoring profile and older proposed engine redesign are reference material. They do not authorize replacing existing editor semantics, adding unsupported scoring effects, or launching a full conformance rewrite as part of this fix. For example, informational module badges must remain informational, while configured N/A scoring must retain its authored meaning unless an explicit product decision changes it.

## Execution responsibility

The implementing agents own the complete technical work: inventory, specification, independent calculations, test design, implementation, integration, coverage analysis, adversarial checking, review and correction tooling. They must progress through the necessary dependencies without requiring the user to select test cases, calculate expected values, coordinate agents or approve routine engineering choices. The sections below are dependencies within the work, not mandatory separate sessions or user checkpoints.

Resolve ordinary implementation and test choices autonomously. A genuine contradiction about product meaning must be supported by a concrete editor-authored example and its materially different possible outputs; continue unaffected work and request only the missing product decision. Do not treat an implementation defect as a reason to redefine the product.

Independent verification must use a separate derivation of expected values, not merely another reader agreeing with the implementation. Bounded work can be delegated to agents for reference calculations, test audits and code review, with the implementing agent responsible for integrating findings and preventing conflicting edits. More agents alone are not evidence of correctness.

## Confirmed defects and evidence

- Assessment 560 uses model 894 with global `AVERAGE`. Saved normalized dimension scores are 0.84, 0.79 and 0.82. The backend instead averages their awarded levels (5, 4, 5), saves 4.7 on its 1–5 display scale, and derives 92.5%. `AssessmentService.calculateOverallScore` explicitly prefers `maturityLevelNumber` over the numeric score. The model editor describes global aggregation as combining dimension scores.
- The saved question scores for 560 are three at 0.5, five at 0.75 and seven at 1.0. `assessmentResults.ts` rounds these normalized values directly into integer maturity-level buckets. All 15 become level 1; valid scores below 0.5 disappear from the count. This was reproduced using the actual metrics function.
- The PDF exports effective question scores without converting their scale, then labels them as out of the model's maximum maturity level.
- Overall values and element snapshots are persisted. A display-only correction does not repair stored results or their downstream consumers.

The previously quoted 81.7% is the mean of the already rounded dimension snapshots. It is an illustration of the global aggregation defect, not an independently established end-to-end expected result. The definitive expected results must be derived from original responses and the full versioned hierarchy, respecting aggregation at every parent rather than flattening all questions into one average.

## 1. Establish the scoring contract and independent expected results

1. Inventory the scoring settings that can actually be authored, imported and accepted by the API. Trace each to runtime behavior and its tests.
2. Record the intended semantics of response normalization, every supported aggregation method, weights, precision, bounds, threshold equality, missing answers, model-configured N/A scores, visibility, branching/default scores, completion/gating, limits and manual overrides. Keep score, scale projection, awarded level and completion distinct.
3. Use current versioned model definitions and their documented contract as the basis for this correction. Compare against the supplied metamodel and scoring profile, but record differences explicitly; implementing a new profile is a separate compatibility decision. The older proposed engine plan is audit input, not an approved change to all existing models.
4. Capture model 894 and assessments 560–562 as stable fixtures, with the original option identities, responses, hierarchy, rule configuration and prior results. Remove personal data from committed fixtures.
5. Calculate expected question, practice, module, dimension and global outputs independently. Use hand-worked small examples and exact rational/decimal arithmetic where appropriate. The expected-output generator must not call production scoring helpers or derive its answers from existing result snapshots.
6. Make the confirmed regressions fail before changing the implementation. Keep valid legacy assertions; update assertions preserving incorrect behavior only with an explicit contract rationale and independently calculated replacement.

Deliverables: a rule-to-test matrix, versioned input/expected-output fixtures, an explanation of each discrepancy, and failing regression tests for the confirmed defects.

## 2. Correct the backend calculation pipeline

- Keep canonical scores normalized throughout question → practice → module → dimension → global aggregation. Feed numeric child scores into the configured method, not projected display values or awarded levels.
- Resolve precision explicitly. Avoid accumulating display-rounding errors; never recover canonical values from rounded dimension display scores. Test threshold comparisons before and after rounding, with precise score limits preserved.
- Assign levels from the relevant defined rules after numeric aggregation. Resolve default/global mapping and exact-boundary semantics explicitly, including the present difference between dimension minimum thresholds and global equal-width bands.
- Derive normalized, percentage and projected display outputs from the same authoritative result. Keep legitimate zero scores distinct from absent or withheld scores.
- Route automatic evaluation, reviewer evaluation, completion and respondent correction through the same calculation path. Recompute target comparisons from the resulting canonical scores and levels.
- Preserve the meaning of existing authoring features. In particular, do not silently reinterpret configured N/A scoring as exclusion or replace an accepted aggregation method with another one.
- Record sufficient calculation-version and input-identification information to explain corrected outputs and safely replay them, without requiring an unrelated rewrite of assessment workflows.

Deliverable: corrected calculations with passing independent fixtures and a documented list of intentional output changes.

## 3. Prove correctness across supported schemes

The matrix must cover individual rules and their interactions at every applicable hierarchy level:

| Area | Required examples |
| --- | --- |
| Questions | Boolean direction; arbitrary scale sizes and reversed scales; duplicate-scored multiple-choice options; multiple selection; numeric/percentage ranges and direction; manually scored open answers; configured N/A scores. |
| Aggregation | Every accepted method, including explicit SUM/bounds semantics; unequal child counts; unequal and zero weights under the accepted contract; nested combinations; empty inputs. |
| Precision and mapping | Repeating fractions; minimum/maximum values; exact, just-below and just-above thresholds; custom dimension mappings; supported maturity-level counts; floors and ceilings. |
| Participation and state | Hidden modules; visible unanswered items; hidden questions with and without default scores; required/optional questions; withholding, flags, count/coverage thresholds and cascades. |
| Conditions | State and answer conditions, equal-scored option identities, empty selections, cross-child references, conflicting rules and score limits. |
| Lifecycle | Automatic submission, manual evaluation, resumed review, corrections and resubmission, plus ordinary and campaign assessments using identical input fixtures. |
| Definition fidelity | Save/load, version cloning and Excel import/export retain the scoring configuration used by the fixtures. |
| Consumers | API results, stored snapshots, assessment UI, dashboards, campaign summaries, target comparisons and PDF/XLSX exports agree on values, scales, states and levels. |

Add properties with explicit applicability conditions: changing only dimension level thresholds cannot change numeric global scores; supported mean/min/max/median methods remain within their included inputs' range; multiplying all positive weighted-average weights by the same factor preserves the result; irrelevant child ordering does not change results; identical model/input versions replay deterministically. Check monotonicity only for rules and fixed participation where it is mathematically valid.

Run the relevant existing suites as regression checks in addition to the independent fixtures. A test failure caused by the correction needs an explained expected-output change, not automatic acceptance of the old value or blanket replacement of assertions.

Measure rule coverage and execution coverage separately. Map every scoring-affecting editor control to tests with active/inactive, zero/absent and equality/below/above cases wherever applicable, then cover high-risk interactions across the hierarchy. Record measured line/branch coverage for the scoring implementation and consumer transformations, with unexercised decision paths identified. A whole-application coverage percentage cannot substitute for this mapping. Verify test discovery and assertion execution; do not report skipped, mocked-only or unavailable checks as completed integration evidence.

Demonstrate that representative incorrect changes are detected: averaging levels instead of scores, discarding zero scores, changing `>=` to `>`, premature rounding, ignoring a withholding/limit rule, and using the wrong score scale. Run deliberate mutations in isolation, record which assertion detects each defect and restore all mutations. Investigate surviving non-equivalent mutations. Keep generated/property cases deterministic and retain minimal failing examples. Numerical tolerances must reflect computation error; they must not alter authored threshold semantics or hide incorrect values.

Before implementation relies on reference cases, independently rederive every rule family's expectations and the high-risk boundary/interaction cases from the contract and raw inputs. Record corrections to the oracle with their mathematical justification. After implementation, independently audit the corrected code, tests and result consumers, add missing cases, fix findings and rerun affected checks. Neither review is a user task.

## 4. Correct all result presentations

- Consume canonical backend results and keep normalized scores, percentages, display scores, awarded levels and coverage clearly identified.
- Replace the item chart's inferred maturity levels with a correctly labeled normalized-score distribution, unless the model explicitly defines item-level maturity mapping. Count every included scored item, including zero.
- Correct PDF/XLSX units and remove consumer-side guesses about awarded levels. Apply type-aware formatting to normalized objective scores and maturity-scale manual open-answer scores.
- Verify chart counts/totals and exported numeric data against the fixtures, then check the visible page and generated reports.

Use real backend/persistence integration for calculation evidence and distinguish it from frontend tests with mocked API responses. Generate actual PDF and XLSX files and verify their numeric values, states and units; source-string assertions and screenshots alone do not prove export correctness.

Deliverable: one consistent result across the API, stored snapshot, UI and exports, with no remaining scale ambiguity.

## 5. Repair stored results with an auditable comparison

1. Build a read-only replay/difference report across affected completed assessments, grouped by model version. Re-evaluate from original responses, applicable reviewer decisions and the original model version, never from rounded old aggregates.
2. Explain every changed score, level, target comparison and campaign aggregate. Flag assessments lacking sufficient original inputs rather than inventing replacement data.
3. Preserve the old results and calculation version. Prepare a repeatable correction command with transaction boundaries, stale-input protection and a recoverable record of changes.
4. Independently review the concrete difference report before applying historical corrections. Keep application explicit and scoped to the intended environment and reviewed records; fixing calculation code must not silently overwrite historical reports. When applying an authorized correction, verify that the reviewed code and original inputs still match the report, and that recovery and rerun behavior have been tested.
5. After correction, regenerate dependent snapshots/comparisons and verify all consumers. Previously downloaded files remain historical copies and cannot be changed by a code fix.

Deliverables: an impact report, a recoverable correction procedure, and verification that corrected stored data matches the independently established expected results.

## Completion evidence

Maintain the technical evidence under `docs/scoring-correctness/`, with fixtures/tests in repository-appropriate locations. Use a single `handoff.md` to track the actual state so work can resume without the user reconstructing context. Record resolved product semantics in `contract.md`/`decisions.md`, requirement-to-test traceability in `matrix.md`, and independently worked values in `reference-cases.md` or linked fixture explanations. Update these as findings are resolved rather than creating conflicting plans.

The final evidence must include:

- **Expected versus actual results:** original model/input fixture identity, independently derived intermediate and final values, expected and actual states/levels/counts, and an explanation of every intended change. Include model 894 and assessments 560–562 if their original inputs are available; never fabricate missing evidence.
- **Coverage:** every supported scoring feature mapped to assertions, measured execution coverage, high-risk combinations and boundaries, and all gaps or exclusions explained. Coverage percentages alone do not prove all possible models correct.
- **Executed checks:** exact runnable commands, assertion/test counts, pass/fail/skip results, environment/infrastructure used and links to artifacts. Baseline regressions must fail for the intended reason and pass after the correction. Missing infrastructure remains a stated blocker, not a passing check.
- **Independent verification:** separate expected-value derivations, review findings and their resolution, plus evidence that representative seeded defects are detected. Do not weaken assertions, copy implementation outputs into fixtures or add permissive tolerances to obtain green results.
- **Historical impact:** before/after differences, input sufficiency, preserved prior results, calculation identity, the scoped correction command and tested recovery/idempotency behavior.

Consolidate execution evidence in `verification.md`, independent review in `independent-review.md`, and the historical comparison in `impact.md`. Link the reports to the relevant source/input version or fingerprint so subsequent changes cannot silently invalidate a passing claim.

Give the user a concise summary containing the demonstrated result, coverage, independently verified examples, open limitations/blockers and historical repair status. Detailed artifacts support this summary; the user should not have to audit calculations or coordinate the work to discover whether it is complete. Use `PASS` only when the applicable acceptance checks were executed and no material correctness defect remains. Distinguish a verified code correction from historical data that has not yet been repaired.

## Recommended implementation order

Start with the exact failing fixtures and scoring contract, then fix global aggregation and precision together. Verify the supported-rule matrix, align result consumers, and only then apply the reviewed data correction. Do not mark the incident resolved merely because assessment 560 looks plausible.

## Repository references

- [Current assessment calculation](../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentService.java)
- [Scoring helpers and default level mapping](../../backend/src/main/java/com/master_thesis/maturity_assessment/maturity_models/services/MaturityScoringService.java)
- [Assessment lifecycle tests](../../backend/src/test/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentServiceLifecycleTest.java)
- [Model API contract](../../backend/docs/api/reference/maturity-models.md)
- [Gating and limits contract](../gating-rules.md)
- [Earlier proposed scoring-engine analysis](assessment-evaluation-engine-2026-11.md)
- [Supplied metamodel](../../temp/mmpdf.pdf)
- [Supplied scoring profile](../../temp/MM_Scoring&Aggregation_Profile_20261104.docx)
