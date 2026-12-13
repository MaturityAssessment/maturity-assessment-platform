# Independent verification and review

Owner: separate review agent `/root/review`, execution 12–13 December 2026. Production corrections are owned by the implementing agent; reference fixtures/oracle by `/root/reference`.

## Reference audit before reliance

The reviewer separately read `reference/model-894-assessments-560-562.json`, selected each authored option by the original `choiceIndex`, asserted its score equals the raw numeric response, and calculated exact fractions with Python `Fraction`. This calculation neither imported `reference/calculate.py` nor called any production helper nor read saved aggregates/initial/manual scores. The calculation expanded each question's coefficient as `1 / (dimension count × module count × practice count × question count)`. It checked all 45 question scores and all nine dimension outputs against the reference fixture.

| Assessment | Module means, in model order | Dimension means | Global normalized | Exact display projection |
| --- | --- | --- | --- | --- |
| 560 | 11/12, 3/4, 3/4, 5/6, 7/8, 3/4 | 5/6, 19/24, 13/16 | 13/16 | 17/4 |
| 561 | 5/12, 1/4, 1/4, 1/6, 1/8, 1/4 | 1/3, 5/24, 3/16 | 35/144 | 71/36 |
| 562 | 1/2, 3/8, 2/3, 2/3, 1/4, 5/8 | 7/16, 2/3, 7/16 | 37/72 | 55/18 |

An inaccurate comment claimed module child counts `[3,2],[3,2],[3,2]`. Actual input counts are `[3,2],[3,3],[2,2]`; the oracle used actual input sizes, so this documentation correction changes no expected values. The oracle's initial global exact-boundary formula used lower-inclusive `floor(N*s)+1`; review identified that the existing global fallback deliberately uses upper-inclusive `ceil(N*s)` (zero maps to 1), whereas configured dimension minimum thresholds use `>=`. Original cases have no exact boundary and remain unchanged. The implementing agent owns the recorded compatibility decision.

Small-case review expectations are derived algebraically in `ScoringContractTest`: children 1/5 and 7/10 with weights 1 and 3 give arithmetic mean/median 9/20, weighted mean 23/40, minimum 1/5, maximum 7/10 and sum 9/10. Each applies at every parent. Saturating sum of 4/5 and 7/10 is 1. Nested means with unequal question counts use `(1/3 + (1+0)/2)/2 = 5/12`, not a flattened average. Reverse seven-point scale answer 3 gives 2/3; numeric -4 in [-5,4] gives 1/9; reversed percentage 20 in [10,80] gives 6/7; mean 103/189. Manual open score 2 on 1..5 projects to 1/4; averaged with normalized objective 1/3 gives 7/24. Multiple-selection weights 1,2,4, selected indexes 0,1 produce 3/7, while an answered empty selection is zero; their mean is 3/14.

## Baseline regressions

Executed before scoring changes: `cd backend && ./mvnw -q -Dtest=ScoringContractTest test`.

51 test invocations discovered, 35 failed, 0 errors, 0 skipped. The failures are arithmetic assertions: 23/40 became .58, 1/3 became .33, canonical global .45 became .5, a dimension immediately below .8 became .8, and a precise limited child .3333333334 became .25 globally. No compile/infrastructure failure was counted as a mathematical regression. Baseline log: [backend-baseline-regressions.log](artifacts/backend-baseline-regressions.log).

Review of test authoring caught an initially invalid fixture: two limits linked to the identical gate violate the current editor's one-limit-per-gate rule. The precise interval now uses the supported `both` form; the conflict fixture uses two distinct matching gates. Expectations were unchanged.

## Initial implementation findings

- Question scores and every parent were rounded to two decimals before later aggregation, level threshold checks and conditional score comparisons.
- Global scoring preferred awarded dimension levels and rounded display values. It also replaced zero weights with one in a separate path.
- Automatic submission and reviewer completion used separate projection/recalculation code; final completion reused old scalar outputs.
- Assessment chart rounded normalized objective question values into maturity level buckets; zero disappeared.
- Adjustment metrics combined normalized objective scores and maturity-scale open-answer scores without conversion.
- Current editor supports a combined precise floor/ceiling (`both`) even though the older gating document only mentioned individual floors/ceilings.

## Expanded oracle audit

The reviewer independently checked all 1,155 vectors by inverse equations and characteristic inequalities: normalized scale/range scores reconstruct their original responses; manual open scores reconstruct their integer level; selection scores times the raw-value denominator equal the selected numerator; mean centered sums and weighted centered sums vanish; min/max equal an included extreme; median matches the sorted middle; bounded SUM adds or saturates; dimension and global awards satisfy their distinct interval inequalities. These checks do not import a production calculator or the vector generator. The reproducible [independent vector audit](reference/audit-vectors-independent.py) and [executed output](artifacts/independent-vector-audit.txt) bind to vector SHA-256 `d0c7dd77a173a4eed60b364a4acf7267778626d3b258c1ac85ae1c305cfc8f68`.

Counts: 592 scale, 4 boolean, 24 numeric, 24 percentage, 8 multiple-selection, 3 choice, 32 open/manual, 3 configured N/A, 38 aggregation, 198 authored-dimension boundary, 220 default-global boundary, 3 completion, 6 limit cases. `ScoringContractTest.independentlyAuditedRuleVectorExecutesInProductionPipeline` executes every vector as a parameterized production calculation, with an explicit 1,155-case discovery assertion.

Review caught two vector-to-input fidelity issues before final reliance. Conceptual rational global scores such as 5/6 must be authored as integer response 5 in range 0..6, rather than a decimal multiple-choice score .8333333333333334. Conversely, dimension minima are authored decimals: a stored minimum .8333333333333334 is strictly above exact 5/6. The 198 dimension boundary vectors now explicitly state their decimal minima and use authored decimal choice scores at/around those minima. A subsequent serialization audit found 16 decimal candidates whose nearest accepted double had a different last decimal digit; the reference generator normalizes those candidates to the actual authored representation before deriving expectations. Expected level semantics were preserved; no assertion tolerance was enlarged.

## Independent historical audit

A separate [expanded-polynomial calculation](reference/audit-history-independent.py) uses raw model hierarchy, weights, option identities, raw responses and adopted review decisions. It expands each parent's score into coefficients of question scores and then takes their exact dot product, rather than importing or copying the reference evaluator. It independently checks every question/practice/module/dimension/global score, state, included count, coverage, visibility and score source against `reference/historical-exact-expected.json`.

All 15 mathematically derivable completed assessments agree: 1=19/20, 2=1, 3=1, 4=0, 5=1, 20=1, 21=1/2, 27=171/200, 28=53/60, 539=2269/3600, 540=1367/2400, 542=641/1200, 560=13/16, 561=35/144, 562=37/72. Only 14 are repair eligible. Assessment 21 has a derivable known-input candidate of 1/2, but visible required percentage question 68 has no original response; its result must remain blocked rather than inventing an answer. Assessment 26 independently blocks because saved objective manual scores 3–5 are outside the normalized contract; their intended historical units cannot be recovered by clamping. Exact global completion is 125/4 for assessment 1, 100/3 for 21, 575/6 for 539, and 100 for the other eligible records. No old aggregate or stored initial score supplies an expected value.

The capture contains only the bounded shapes handled by the historical oracle: arithmetic/weighted means, no active gates/limits/minima, simple boolean answer/answered branches. All 132 saved responses are non-null, adopted manual statuses are ACCEPTED/ADJUSTED, and there is no manual N/A response. Those facts were independently inspected; an unencountered general rule is not claimed to have been verified by that historical script.

## Post-change findings and resolutions

| Finding | Required correction and verification |
| --- | --- |
| Percentage round trip moves exact default global boundaries upward: 5/6 at N=6, 7/9, 5/12, 10/12 | The 1,206-case intermediate run exposed four arithmetic assertions. Global mapping now reads canonical normalized/exact values directly; no fixed epsilon is allowed to widen authored thresholds. |
| Full accepted integer range denominator overflows int | Raw answer 0 in [−2147483648,2147483647] must score 2147483648/4294967295, reversed 2147483647/4294967295. Both directions have explicit regressions. |
| Accepted finite weights overflow double sum/coverage | Equal weights 1e308 preserve 9/20 and coverage 100 at all four parent scopes. Exact canonical arithmetic handles finite weights; an unrepresentable legacy weighted diagnostic becomes null without capping or changing the canonical result. |
| Fixed 1e−7 completion fudge changes authored minimum | Minima compare exact values: 50 + 1e−8 withholds a measured 50. Documented tolerances remain limited to conditional comparisons. Tests bracket exact repeating 100/3 completion with two adjacent authored decimal minima. |
| Binary arithmetic makes mean(.7,.1) miss exact .4 | Exact rational propagation preserves original integer ratios and authored decimals throughout all parent scores, completion minima and level mapping; conditional comparisons retain their separately documented tolerances. An authored `Math.nextDown(.4)` must remain below .4. Tests also cover nested thirds, sum of three thirds and exact .5/1 thresholds. |
| Explicit review source lost when a manual decimal equals an automatic ratio as a double | Calculation identity must include override source/exact inputs, since two exact thirds plus authored .3333333333333333 is below 1. Regression asserts the changed award and differing input identity. |
| Definition fingerprint omits legacy parent identity | Hash the legacy parent question ID; independently changing only that relationship must change the definition fingerprint. |
| Persisted stale response keys lose raw answers/overrides | Reconstruct canonical keys by persisted question ID. Regression covers objective response and accepted manual open answer with obsolete keys. |
| Accepted choice payload near its configured score affects threshold | Canonicalize to the authored option score, retaining explicit option identity. Regression uses payload .7999999995 for configured .8 and expects the .8 award. |
| Consumer guesses ambiguous equal-score option identity | Export label is unavailable when score-only legacy response matches multiple choices; explicit choice index preserves the selected label. |
| Historical input guard treats invalid/nonempty objective answers as sufficient | Block unscored replay questions, orphan IDs, incompatible review units and explicit option-identity mismatches. Do not invent replacements. |
| Repair guard misses a changed reviewer decision with identical score | Preserve separate raw original-input fingerprint (responses, manual values/status, profiling, frozen target, campaign, model), alongside calculation identity. Validate on apply, idempotent rerun and recovery. |

## Repair tool review

The offline tool creates only a persistence/repository/scoring context; it does not start the application web server, mail, schedulers or startup mutators. Its report transaction explicitly requests repeatable-read/read-only operation. Apply and recovery require a nonempty explicit record scope, reviewed report hash, executable code fingerprint, database/host/port/schema identity, original-input fingerprint and unchanged before/after snapshots. Writes use a fixed score-field allowlist; the serializable batch records recoverable old/new results. The final implementation additionally locks the assessment, original response rows, original model, levels, dimensions, modules, practices, questions and mapping rows before replay/write, protecting FK parents against inserted descendants during the reviewed transaction. The implementing agent executed 12 real PostgreSQL workflow/tool tests plus a migration check; the exact commands/logs and full-suite qualification belong in [verification.md](verification.md). The reviewer inspected the assertions for read-only report behavior, stale raw inputs/model changes, wrong code/report/environment/scope, missing inputs, idempotent apply/recovery, atomic rollback and concurrent response-update protection; original model/FK-parent locking is additionally established by code review. Original database rows have not been repaired. No historical writes are authorized by this review.

## Final independent execution and mutation evidence

The final isolated execution invokes `ScoringContractTest`, `ScoringCampaignContractTest` and `CampaignServiceTest`. It executes real production calculation and campaign/target transformations with model/storage dependencies mocked; it is **unit evidence**, distinct from the implementing agent's real PostgreSQL workflow/persistence checks. All 1,155 independent vectors execute in production, alongside focused scope/boundary/interaction tests.

The initial corrected isolated baseline and restoration each executed **1,244 invocations: 0 failures, 0 errors, 0 skipped**. One further test then added a real valid multiple-selection input `10^307 / (5×10^307+1)`, strictly below 1/5 despite its binary64 value .2. Its exact snapshot and lower dimension award are asserted. The following restored rerun executed **1,245 invocations: 0 failures, 0 errors, 0 skipped**: `ScoringContractTest` 1,223; `ScoringCampaignContractTest` 7; existing `CampaignServiceTest` 15. That extra rerun is recorded separately rather than rewriting the earlier counts.

Coverage review then identified two valid paths lacking execution: an explicit manual multiple-choice override and string numeric parsing. Five meaningful invocations now assert a near-equal manual payload .7999999995 adopts configured .8 (exact 4/5 and level 5, retaining the original answer), plus numeric/percentage strings `20.0` and `2e1` in both directions. Independently derived ratios are 3/4, 1/4, 1/8 and 7/8. The final focused run executed **1,250 invocations: 0 failures, 0 errors, 0 skipped**: `ScoringContractTest` 1,228; campaign contract 7; existing campaign tests 15. [Executed output](artifacts/mutations/final-coverage-paths.log) and `finalCoveragePathsVerification` in the result JSON record this separately. Production source hashes remain unchanged; all prior mutation assertions remain active.

Nine seeded incorrect changes were run one at a time in `/tmp/scoring-mutations`, requiring assertion failures instead of compile/runtime errors. Shared checkout scoring sources were never mutated. Every seeded defect was killed; restored source and compiled output passed afterward.

| Seed | Detecting assertion |
| --- | --- |
| averaging-awarded-levels | `dimensionMappingThresholdChangesCannotChangeNumericGlobal`: `expected: <0.6> but was: <0.625>` |
| discarding-zero-scores | `booleanDirectionAndConfiguredNotApplicableZeroRemainScoredAndAnswered`: `expected: <0.5> but was: <1.0>` |
| exclusive-dimension-threshold | `preciseDimensionMinimumUsesInclusiveBoundaryBeforeDisplayRounding(int, int)[2]`: `expected: <5> but was: <4>` |
| premature-parent-rounding | `nestedUnequalCountsDoNotFlattenOrRound`: `expected: <0.3333333333333333> but was: <0.33>` |
| ignoring-linked-limit | `scoreLimitsUsePreciseBoundsAndParentsReadLimitedScores`: `expected: <0.3333333334> but was: <0.3333333333333333>` |
| wrong-open-answer-scale | `manualOpenScoreUsesModelMaturityScaleWhileObjectiveManualScoresAreNormalized`: `expected: <0.25> but was: <1.0>` |
| ignoring-included-count-withholding | `minimumIncludedCountEqualityAndCascade(double, String)[2]`: `expected: <withheld> but was: <computed>` |
| collapsing-raw-ratio-to-double | `nestedIndependentThirdsMeetExactHalfMinimum`: `expected: <0.5> but was: <0.49999999999999994>` |
| campaign-averages-rounded-display | `original560And561CampaignMeansUseCanonicalScoresBeforeProjection`: `expected: <3.111111111111111> but was: <3.15>` |

The [result JSON](artifacts/mutations/results.json) records exact commands, counts, detector messages, original/mutated source hashes and restoration. The [executed driver and reproduction instructions](artifacts/mutations/README.md) preserve the concrete seed expressions. All seven core production source fingerprints were independently compared with the shared checkout after final restoration and matched, including exact arithmetic, scoring workflow, campaign aggregation, target comparison, input identity and snapshot schema. No mutation survived and no error was counted as a kill.

Campaign regression expectations were independently derived: assessment 560=13/16 and 561=35/144 give cohort mean 19/36, then display projection 28/9, whereas averaging their rounded stored displays yields the wrong 3.15. Their first dimensions 5/6 and 1/3 give mean 7/12 and display 10/3. Flags retain numerical participation and the participant flag state; withheld rows are excluded. Target profiles preserve their existing explicit review-required policy for flagged elements, while exact computed target comparisons distinguish fractions below/equal/above 1/2 even when all export the double .5.

An existing campaign test had treated `flagForReview` as score absence; that branch is replaced by the explicit retained-score/state assertions above, preserving withheld/unavailable assertions. Its range fixture also paired normalized .4/.8 with inconsistent displays 2/4. The corrected fixture and expected ranges use the independently defined projection `1+4s`, yielding 2.6/4.2. These are contract-based replacements, not blanket acceptance of changed outputs.

## Review disposition and remaining qualifications

No unresolved scoring-correctness finding remains in the reviewed core source and independently executed scopes. The independent mathematical/reference checks, exact boundary/source regressions, campaign/target tests and all nine adversarial mutations are complete. Historical application and deployment remain unperformed. Assessment 21 (missing required original response) and 26 (unproven objective manual-score units) are deliberately blocked; the other 14 records require the explicitly reviewed correction command before any persisted history changes.

This review does **not** label the entire repository suite PASS. The implementing agent's broad backend run encountered 11 older `CampaignPersistenceIntegrationTest` failures in their organization fixtures; immutable-HEAD comparison and the final full-suite findings are recorded separately in [verification.md](verification.md). A passing scoring unit run does not erase those failures or substitute for integration. Execution coverage and unexercised paths are also reported there rather than inferred from the number of cases.
