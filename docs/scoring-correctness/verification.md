# Scoring correctness verification — 13 December 2026

The scoring correction, supported-rule verification, result consumers and preparation of the historical repair tool are complete. No material scoring discrepancy remains in the audited matrix or eligible historical replay. **This is not a whole-repository PASS:** the broad backend suite still has 11 pre-existing campaign-fixture errors, reproduced on unchanged HEAD. Historical results have not been repaired, deployed or republished.

## Independently expected versus actual

Authority is the current editor/API contract, not previous production scores. [contract.md](contract.md), [decisions.md](decisions.md), [matrix.md](matrix.md), [reference-cases.md](reference-cases.md) and [independent-review.md](independent-review.md) bind the authoring rules, derivations and assertions. Expected values use original authored option identities/responses and exact fractions at every direct parent. Poisoning old aggregates and cached initial scores does not change expectations.

| Original input | Independently calculated dimensions | Expected canonical global | Actual canonical global | Expected/actual API percentage | Old saved percentage | Actual award |
| --- | --- | --- | --- | --- | --- | --- |
| Model 894/v1, assessment 560 | 5/6,19/24,13/16 | 13/16 | 13/16 | 81.3% | 92.5% | 5 |
| Model 894/v1, assessment 561 | 1/3,5/24,3/16 | 35/144 | 35/144 | 24.3% | 17.5% | 2 |
| Model 894/v1, assessment 562 | 7/16,2/3,7/16 | 37/72 | 37/72 | 51.4% | 57.5% | 3 |

Canonical percentages before presentation rounding are 81.25%,24.305555…%,51.388888…%. The API's percentage/display projections round half up to one decimal; PDFs can show four decimal percentage places and XLSX retains numeric canonical values. The actual original-fixture replay checks all40 elements per assessment:15 questions, 15 practices, 6 modules, 3 dimensions and global. All are computed with included count/coverage100. Model 894's unequal module child counts matter: averaging already rounded dimension snapshots or flattening15 questions is not the reference calculation.

Assessment 560's scored-item distribution is **0,0,3,5,7** in normalized ranges `[0,.2),[.2,.4),[.4,.6),[.6,.8),[.8,1]`, totaling 15. The old implementation incorrectly labeled all15 as level1. Zero and computed hidden defaults now count. Item scores are not awarded maturity levels.

Exact internal arithmetic also proves mean(.7,.1)=2/5 reaches an authored.4 minimum, while an authored decimal immediately below.4 stays below it; nested thirds retain exact1/2 and1 boundaries; all six methods apply independently at all four parent scopes; SUM saturates at each normalized parent. Full integer-range normalization and finite 1e308 weights no longer overflow canonical scores/coverage. Unrepresentable legacy weighted diagnostic totals are null, without changing the score.

The independently reviewed campaign mean of 560+561 is19/36, projected to28/9 on1–5, rather than averaging rounded displays to3.15. Flags retain numeric participation; target requirements keep their explicit review-required policy. Legacy duplicate/case-colliding level names no longer manufacture an award; explicit backend awards retain priority.

## Executed checks and discovery

Environment: Java 21, Maven/Spring Boot 3.4.4, PostgreSQL 18.7 in the task-owned `/tmp/scoring-correctness-pg` cluster at127.0.0.1:55439; Node 26.3.0/Yarn 4.16.0 and installed Chromium 1259. All database writes were to task-owned disposable databases. Original application database reads used enforced PostgreSQL read-only connections. No mocked repository result is presented as persistence evidence.

| Check | Executed result | Evidence |
| --- | --- | --- |
| Before-correction independent backend regressions | 51 invocations;35 intended arithmetic failures;0 errors/skips | [baseline](artifacts/backend-baseline-regressions.log) |
| Final independent scoring/campaign unit subset | **1,250 passed**,0 failures/errors/skips:1,228 scoring contract,7 campaign contract,15 existing campaign service | [independent review](independent-review.md), [run](artifacts/mutations/final-coverage-paths.log) |
| Original894 unit regression | 3 passed; every element and poisoned-cache/deterministic replay assertions | [broad result discovery](artifacts/backend-full-final-results.json) |
| Real PostgreSQL original-fixture workflows/API/tool + V75 | **13 passed**,0 failures/errors/skips:12 workflow/tool invocations plus1 migration | [results](artifacts/backend-integration-final-results.json), [log](artifacts/backend-integration-final.log) |
| Real persisted definition fidelity | **11 passed**,0 failures/errors/skips: gating2,branching3,target profiles4,Excel2 | [commands/test names/source hashes](artifacts/definition-fidelity-results.json) |
| Broad backend repository suite | **2,092 discovered:1,847 passed,0 assertion failures,11 errors,234 skipped** | [results](artifacts/backend-full-final-results.json), [log](artifacts/backend-full-regression.log) |
| Immutable-HEAD campaign persistence baseline | 18 invocations;the same11 errors;0 assertion failures/skips | [proof](artifacts/full-suite-pre-existing-errors.json), [log](artifacts/campaign-head-baseline.log) |
| Frontend normal unit suite | **727 passed**,0 failures/skips | [consumer evidence](consumers.md), [log](artifacts/frontend-standard-test-results.txt) |
| Frontend build/typecheck/lint/message checks | All executed successfully | [consumer evidence/commands](consumers.md) |
| Real PDF/XLSX generation and readback | Synthetic reference and all three original894 assessments; actual PDF text extracted and XLSX numeric cells reopened/asserted | [consumer evidence](consumers.md), [files](artifacts/) |
| Chromium page and real downloads | 1 passed; API responses mocked, actual rendered page/download bytes verified | [browser log](artifacts/consumer-browser-results.txt), [inspected screenshot](artifacts/normalized-score-distribution.png) |
| Isolated deliberate mutations | **9 backend +3 frontend defects detected by assertions**;restoration verified | [backend](artifacts/mutations/results.json), [frontend](artifacts/consumer-mutations.json) |
| Final historical read-only replay | 16 completed records/10 model versions;14 eligible agree;2 blocked | [comparison](artifacts/historical-comparison.json), [independent audit](artifacts/historical-report-independent-audit.json) |

The 1,155 vector cases are actually discovered and executed, with a discovery-count assertion. Expected values were separately audited by inverse equations/interval inequalities before reliance. Additional tests cover high-risk nested interactions and legacy data guards. No numerical tolerance was enlarged to get a green result. Oracle-input fidelity corrections (rational responses versus authored decimal thresholds) are documented in the independent review.

The real workflow tests persist cloned copies of the sanitized original definitions/answers, preserving semantic inputs while database-generated IDs change. Ordinary and campaign submissions agree, authenticated HTTP detail responses match stored snapshots, saved/resumed review recalculates stale preliminary results, and corrected responses resubmit through the same engine. Immediate review and completion agree on81.3% for560. The tool tests execute native PostgreSQL transactions, stale-input/code/report/environment/scope refusal, atomic batch rollback, concurrent response-update locks, apply/idempotence/rollback and exact prior-row restoration. V75 is rehearsed twice and leaves seeded historical values unchanged.

The broad suite's11 errors all occur in unchanged `CampaignPersistenceIntegrationTest.saveParticipant`, which omits `organization_id` required by the existing `validate_campaign_assignment` trigger. They occur before scoring and reproduce with identical test names on immutable HEAD. The old standalone-flow assertions and production constraints were preserved. The 234 skips are explicitly conditional suites, including eight disabled workflow method containers and one migration container later expanded/executed in the separate13-check run; the eleven definition checks are likewise enabled and run separately. Unrelated disabled account, organization and migration suites are not claimed as executed.

Earlier infrastructure failures were investigated rather than counted as scoring regressions: a blank database could not run the legacy migration chain without its schema baseline; a schema-only clone needed its empty copied history table removed before an explicit74 baseline; replaying early migrations on the current schema failed as expected. The final broad run uses the correctly baselined clone with V75. Definition slices needed real current dependencies and current organization routes after the old standalone route returned410. Original definition/math assertions were retained; exact failures and fixes are linked in the definition artifact.

## Runnable commands

Backend focused calculations (from `backend/`):

```bash
./mvnw -o -q -Dtest=ScoringContractTest,ScoringCampaignContractTest,CampaignServiceTest,ScoringOriginalRegressionTest,MaturityScoringServiceTest,AssessmentServiceLifecycleTest,TargetProfilesTest test
```

Real workflow/tool/migration checks (repository root; the URL must identify a disposable database):

```bash
SCORING_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55439/scoring_test \
SCORING_TEST_DB_USER=renato-desktop \
mvn -o -q -f backend/pom.xml -Dsurefire.reportNameSuffix=integration-final \
  -Djacoco.destFile=/tmp/scoring-coverage-final.exec \
  -Djacoco.dataFile=/tmp/scoring-coverage-final.exec \
  -Dscoring.coverage.directory=/tmp/scoring-jacoco-final \
  -Dtest=ScoringPersistenceIntegrationTest,ScoringIdentityMigrationTest test
```

Broad backend command uses a disposable **schema-only clone**, correctly baselined74 before V75; it reproduces the documented 11 old fixture errors:

```bash
DB_URL=jdbc:postgresql://127.0.0.1:55439/scoring_full \
DB_USERNAME=renato-desktop DB_PASSWORD='' HIBERNATE_DDL_AUTO=validate \
mvn -o -q -f backend/pom.xml \
  -Dspring.datasource.url=jdbc:postgresql://127.0.0.1:55439/scoring_full \
  -Dspring.datasource.username=renato-desktop -Dspring.datasource.password= \
  -Dspring.jpa.hibernate.ddl-auto=validate -Dspring.jpa.show-sql=false \
  -Dlogging.level.root=WARN -Dsurefire.reportNameSuffix=full-final \
  -Djacoco.destFile=/tmp/scoring-coverage-final.exec \
  -Djacoco.dataFile=/tmp/scoring-coverage-final.exec \
  -Dscoring.coverage.directory=/tmp/scoring-jacoco-final test
```

Individual definition commands and bootstrap source are in [definition-fidelity-results.json](artifacts/definition-fidelity-results.json). Frontend build, coverage, renderer, browser and mutation commands are in [consumers.md](consumers.md). The exact isolated backend mutation driver is retained in [artifacts/mutations/](artifacts/mutations/README.md).

Read-only historical replay and independent verification:

```bash
# Explicit SCORING_DB_URL/USER/PASSWORD environment; no implicit application credentials.
python3 backend/scripts/scoring-repair.py report /tmp/reviewed-scoring-report.json
python3 docs/scoring-correctness/reference/verify-historical-report.py \
  /tmp/scoring-history-raw.json /tmp/reviewed-scoring-report.json \
  --output /tmp/independent-report-audit.json
python3 docs/scoring-correctness/verify-evidence.py
```

The private historical capture is not committed; the original local database and explicit replay command remain the source of truth. The committed original894 fixtures are independently replayable without that private capture.

Coverage collection command after the measured runs:

```bash
mvn -o -q -f backend/pom.xml jacoco:report \
  -Djacoco.dataFile=/tmp/scoring-coverage-final.exec \
  -Dscoring.coverage.directory=/tmp/scoring-jacoco-final
python3 docs/scoring-correctness/collect-coverage.py /tmp/scoring-jacoco-final/jacoco.xml
```

## Measured execution coverage and gaps

Feature coverage and execution coverage are separate. [matrix.md](matrix.md) maps every scoring-affecting editor control and applicable active/inactive/zero/absent/boundary cases to assertions. [backend-scoring-coverage.json](artifacts/backend-scoring-coverage.json) gives current source hashes, measured line/branch/method counters and **every unexercised decision's source line/text**. [Complete compressed JaCoCo XML](artifacts/backend-jacoco.xml.gz) retains the underlying measurement. Coverage combines the broad backend execution, final real workflow/tool tests and an instrumented actual read-only historical replay; separate definition-suite coverage is not merged. It does not infer a test PASS from execution.

| Implementation / transformation | Lines | Branches |
| --- | --- | --- |
| ScoreLimits | 91.11% | 87.74% |
| ConditionalGating | 95.0% | 70.79% |
| CanonicalScore | 100.0% | 85.11% |
| MultipleSelectionScoring | 100.0% | 85.0% |
| TargetProfiles | 100.0% | 77.64% |
| QuestionDependencies | 98.48% | 73.83% |
| MaturityScoringService | 80.0% | 64.06% |
| QuestionBranching | 88.28% | 66.79% |
| CampaignService | 61.24% | 46.38% |
| ScoringRepairTool | 96.4% | 76.96% |
| AssessmentService | 86.88% | 68.8% |
| ScoringIdentity | 93.88% | 95.24% |

The detailed report separates scoring methods from entire large services. `aggregateEvaluation` and `toDimensionResult` execute every line; the parent aggregation path and exact question normalization have targeted case coverage. The service-wide percentages include unrelated authorization, metadata, campaign management and compatibility paths, and cannot substitute for the rule matrix.

Remaining decisions include malformed/corrupt rule trees and identity links, impossible missing metadata under validated models, unsupported selector/operator branches, absent/null legacy metadata, unused private display-conversion compatibility code, defensive one-level behavior outside the editor's2–12 scale, and CLI error/rollback branches not all exercised through the command-line transport. Every missed decision is retained in the JSON rather than declared covered. The runtime guards and tool safety cases that affect valid inputs have direct assertions. A finite matrix does not prove all possible authored models.

Frontend normal coverage is94.76% lines/85.01% branches/94.26% functions. Focused consumer source coverage is94.94%/87.20%, with `assessmentResults.ts`100% lines/88.71% branches. Compiled TSX renderer coverage is reported separately from source Node coverage, and Chromium downloads are executed without pretending to have merged browser branch coverage. Optional profiling/date/download wrapper and malformed legacy-format branches remain documented in [consumers.md](consumers.md).

## Historical repair status and evidence identity

The final comparison hash is **b799ee694ed10ed1bfecda8a2c982b398b21d0bbafaea7737a0ad4b0e81de59b**, executable fingerprint **75b660aa349d9156f860ecfed9775056b821001084e0cd7a6d3afa7d0bc65594**. The private original capture SHA is1dcb5db77034a6cd1530a7a2f9703b1387ef70d2f25f82822652605731652be7. The independent final audit checks254 exact element scores/states/completion/source fields, awards, projections, both target comparisons,10 model groups and both complete campaign scopes:909 numeric assertions (907 strict, two old-display-mean diagnostics allowing one ULP), alongside exact-fraction/discovery/state assertions. Canonical and authored thresholds have no such tolerance.

Fourteen records are reviewable; nine global percentages change and five remain numerically unchanged. Assessment 21 lacks original required question68;26 has adopted legacy objective reviewer scores with unproven units. Neither has a proposed replacement or is eligible for apply. See [impact.md](impact.md). Campaign 840's expected canonical mean is641/1200;864's is113/216. Stored frozen/public snapshots and downloaded files are preserved as historical copies.

The scoped, repeatable apply/rollback commands and recovery conditions are prepared in [repair.md](repair.md). **No historical apply/rollback, live V75 migration, deployment or publication was run.** Any future historical application requires separate explicit authorization against the independently reviewed report/environment/records.

The final [evidence manifest](artifacts/evidence-manifest.json) binds source, original fixtures, expectations, review and executed artifacts. `verify-evidence.py` fails if a recorded file changes; it verifies identity, not test execution. The frontend additionally has its own verified manifest. Personal prompt-guide content was never added to the repository.
