# Scoring correctness verification — independent re-review, 13 December 2026

**PASS for the reviewed code correction and the authorized local correction of assessments 1,2,3,4,5,20,27,28,539,540,542,560,561,562. Assessments 21 and 26 are excluded and unchanged. No deployment or publication occurred.** The [historical execution evidence](artifacts/historical-apply-2026-12-13/execution.md) supersedes the earlier unapplied status and records all newly executed checks. The code-review suites/coverage below remain prior reviewed execution evidence. Earlier completion claims were independently rechecked; additional production, test-adapter and verification-tool defects were found and resolved. [Independent review](independent-review.md) explains the findings and calculations.

## Independently expected versus actual

Authority is the editor contract and original model/response inputs. [Contract](contract.md), [decisions](decisions.md), [matrix](matrix.md), [reference cases](reference-cases.md) and [fresh independent derivation](artifacts/review-2026-12-13-oracle.md) establish the supported rules and boundaries. Original expected-output fixtures and all 1,155 rule-vector expected values remain unchanged. The adapter now preserves precise authored inputs, option identities and raw hierarchy item counts; assertions became stricter.

| Model 894/v1 input | Independently calculated dimensions | Expected / actual exact global | Expected / actual API percentage | Prior percentage | Award |
| --- | --- | --- | --- | --- | --- |
| 560 | 5/6,19/24,13/16 | 13/16 | 81.3% | 92.5% | 5 |
| 561 | 1/3,5/24,3/16 | 35/144 | 24.3% | 17.5% | 2 |
| 562 | 7/16,2/3,7/16 | 37/72 | 51.4% | 57.5% | 3 |

Every original assessment has 40 calculated elements: 15 questions, 15 practices, six modules, three dimensions and global. Question counts by dimension are **5,6,4**. Exact global percentages before presentation rounding are 81.25%,24.305555…%,51.388888…%. The API percentage/display projections round half up to one decimal; PDFs can show four decimal percentage places, while XLSX retains canonical numeric values and exact-ratio audit fields. Awards are assigned from canonical values before display rounding.

Assessment 560's normalized-score histogram is **0,0,3,5,7**, totaling 15. It represents normalized ranges, not inferred question maturity levels. Zero and hidden defaults count; absent/withheld scores do not become zero. Other independently audited examples include all six methods at every parent, unequal child counts, repeating fractions, exact/adjacent thresholds, saturation/floors/ceilings, raw equal-score option identities, manual open versus objective/N/A units, direct-child completion, visibility/branching, flags/withholding, conditions/references, targets and campaign means.

The fresh resumed-review regression proves original q536=1 adjusted to zero yields 109/144, while changing its decision to ACCEPTED restores 13/16. Ten real workflow cases cover objective families, N/A, open scoring and retained adjustments. Stored dimension cardinality is now checked explicitly across immediate/resumed/empty/correction workflows; previous duplicate rows were a real persistence defect despite correct response DTOs.

## Executed checks and assertion discovery

Environment: Java 21/Maven/Spring Boot, Node 26.3.0/Yarn 4.16.0, installed Chromium, PostgreSQL 18.7 in the task-owned disposable cluster `127.0.0.1:55439`. Database test writes used only `scoring_test`, `scoring_full` and `scoring_definitions`. Original application database operations used enforced read-only connections. Backend HTTP route/security checks use authenticated MockMvc requests against real repositories/PostgreSQL. Chromium uses mocked API responses and actual rendered pages/download bytes; these evidence kinds remain distinct.

| Fresh check | Actual result | Evidence |
| --- | --- | --- |
| Broad backend repository suite, 87 suites | **2,095 discovered:1,858 passed,0 failures/errors,237 conditional skips** | [Per-test XML-derived discovery/source/log hashes](artifacts/review-backend-execution.json), [log](artifacts/review-backend-full.log) |
| Scoring/campaign subset in isolated corrected baseline and restoration | **1,250 passed** each,0 failures/errors/skips; includes1,228 contract invocations/all1,155 exact-score vectors | [Mutation driver results](artifacts/review-mutations/results.json) |
| Real PostgreSQL automatic/manual/resumed/correction/campaign/API/storage/tool + V75 | **27 passed**,0 failures/errors/skips (26 workflow/tool +1 migration) | [Discovery](artifacts/review-backend-execution.json), [log](artifacts/review-backend-integration-final.log) |
| Real saved definition, cloning/version and workbook fidelity | **11 passed**,0 failures/errors/skips: gating2,branching3,targets4,Excel2 | Same discovery; [definition log](artifacts/review-definition-persistence.log), [Excel log](artifacts/review-excel-persistence.log) |
| Frontend normal full coverage suite | **727 passed**,0 failures/skips | [Log](artifacts/review-2026-12-13-frontend-full-coverage.log) |
| Focused consumer / compiled renderer checks | **42 / 4 passed**,0 failures/skips | [Source coverage](artifacts/review-2026-12-13-consumer-coverage.log), [renderer coverage](artifacts/review-2026-12-13-renderer-coverage.log) |
| Chromium result/chart/radar/download checks | **2 passed**; actual radar tooltip4.3/5 and downloaded files | [Log](artifacts/review-2026-12-13-browser.log), [radar screenshot](artifacts/review-2026-12-13-radar-model-scale-tooltip.png) |
| Frontend build, typecheck, lint, translated messages | All pass | [Consumer report and exact commands](artifacts/review-2026-12-13-consumers.md) |
| Actual generated PDFs/XLSX independently read back | **1,983 assertions pass** from raw inputs, including values, exact completion rows, states, units, labels, bins and5/6/4item counts | [Independent byte audit](artifacts/review-independent-export-readback.json) |
| Deliberate isolated defects | **9 backend +5 consumer defects rejected by assertions**; restored sources verified | [Backend](artifacts/review-mutations/results.json), [consumer](artifacts/review-2026-12-13-consumer-mutations.json) |
| Fresh independent historical expectation derivation | **261 elements/1,365 exact assertions** across15 numerically derivable rows;14 eligible,2 blocked | [Audit](artifacts/review-2026-12-13-history-expectations.json) |
| Fresh concrete historical replay audit | **254 eligible elements/934 numeric assertions**, plus exact fractions/states, original-profile routing/thresholds, names/counts/groups/campaigns | [Concrete audit](artifacts/historical-report-independent-audit.json) |
| Root cross-check of actual Surefire XML and final source/log identities | All counters agree;12 coverage source hashes match;seven mutated production-source hashes restored/matched | [Root execution cross-check](artifacts/review-root-execution-check.json) |

The former eleven broad-suite campaign errors are resolved by bringing stale test fixtures into the existing organization contract. Constraints were not weakened. The final broad run includes all18 campaign persistence cases,136 lifecycle invocations,3 original-fixture regressions,7 campaign-contract cases and1,228 contract invocations. The27 real workflow/tool checks and11 definition checks are explicitly enabled separately; skipped containers in the broad run are never counted as completed integrations. Unrelated disabled account/organization and migration suites remain unexecuted; their per-test names/statuses are retained. The final passing backend runs total1,896 executed invocations; this is not a claim that every optional repository suite ran.

Failure evidence is retained for stale adjustments, duplicated rows, radar units, workbook units, eight precision-adapter failures, and incorrect exported item counts. [Independent review](independent-review.md) links each. A count-baseline log collision is disclosed by the consumer reviewer; the surviving independent byte-audit failure is the retained proof, and no lost execution was reconstructed. Exploratory setup/harness failures and seeded-mutant runs are excluded from final measured backend coverage.

## Reproduction

All commands run from repository root unless stated. The complete backend environment/bootstrap instructions are in [the backend review](artifacts/review-2026-12-13-backend.md); broad/definition databases need the prepared schema-only clone/baseline or retained bootstrap. URLs below must remain disposable.

```bash
# Current mathematical, rule and lifecycle checks; no database required.
mvn -o -q -f backend/pom.xml \
  -Dtest=ScoringContractTest,ScoringCampaignContractTest,CampaignServiceTest,ScoringOriginalRegressionTest,MaturityScoringServiceTest,AssessmentServiceLifecycleTest,TargetProfilesTest test

# Real PostgreSQL workflow/tool/migration checks.
SCORING_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55439/scoring_test \
SCORING_TEST_DB_USER=renato-desktop \
mvn -o -q -f backend/pom.xml \
  -Dtest=ScoringPersistenceIntegrationTest,ScoringIdentityMigrationTest \
  -Dsurefire.reportNameSuffix=review-integration-final test

# Raw-input mathematics and actual generated-file readback; no production helpers.
python3 docs/scoring-correctness/reference/audit-vectors-independent.py docs/scoring-correctness/reference/rule-vectors.json
python3 docs/scoring-correctness/reference/audit-original-inputs.py /tmp/scoring-history-raw-review-2026-12-13.json
python3 docs/scoring-correctness/reference/review-expectations-independent.py /tmp/scoring-history-raw.json docs/scoring-correctness/reference/historical-exact-expected.json
python3 docs/scoring-correctness/reference/audit-generated-artifacts.py
python3 docs/scoring-correctness/reference/review-mutations.py
```

Frontend commands from `frontend/`: `yarn test:coverage`, `yarn typecheck`, `yarn lint`, `yarn check:messages`, `yarn build`. [Consumer instructions](consumers.md) record the exact42-test source coverage, compiled renderer, actual export generation, browser binary/server and isolated mutation commands. `python3 scripts/verify-scoring-consumer-baseline.py` now pins immutable pre-remediation56c9441 instead of the changing HEAD.

Read-only historical reproduction requires explicit database credentials/environment and the private original capture:

```bash
# Report only; no apply/rollback. The report itself uses REPEATABLE READ, READ ONLY.
python3 backend/scripts/scoring-repair.py report /tmp/new-reviewed-scoring-report.json
python3 docs/scoring-correctness/reference/verify-historical-report.py \
  /tmp/scoring-history-raw.json /tmp/new-reviewed-scoring-report.json
```

[Capture SQL](reference/capture-history.sql) is a SELECT-only union inventory. Execute it with `PGOPTIONS='-c default_transaction_read_only=on'`, `psql -At -v ON_ERROR_STOP=1 -f ...` into a mode0600 private file. The13December recapture matches12December inputs/results exactly except capture date; [capture fingerprints](artifacts/review-history-recapture.json) retain the comparison. The final tool additionally ran with JDBC `options=-c default_transaction_read_only=on`; root recomputed its fingerprint from all392 compiled classes. [Identity evidence](artifacts/review-history-identity.json) binds the actual report to final reviewed bytecode.

Coverage is collected from final passing broad, workflow/migration, definition/Excel and read-only replay runs only. JaCoCo streams `/tmp/review-backend-final.exec` and `/tmp/review-history-final.exec` were concatenated into `/tmp/review-backend-merged.exec`, then:

```bash
mvn -o -q -f backend/pom.xml jacoco:report \
  -Djacoco.dataFile=/tmp/review-backend-merged.exec \
  -Dscoring.coverage.directory=/tmp/review-backend-jacoco
python3 docs/scoring-correctness/collect-coverage.py /tmp/review-backend-jacoco/jacoco.xml
python3 docs/scoring-correctness/verify-evidence.py
```

The final command checks file identity only. It cannot replace actual execution.

## Measured scoring coverage and limits

[The feature matrix](matrix.md) and independent equations establish rule coverage separately from executed branches. [Measured source/method counters and every unexercised decision](artifacts/backend-scoring-coverage.json), plus [compressed JaCoCo XML](artifacts/backend-jacoco.xml.gz), retain the execution measurement and source hashes.

| Backend implementation | Lines | Branches |
| --- | --- | --- |
| CanonicalScore |100.00%|85.11%|
| MultipleSelectionScoring |100.00%|85.00%|
| TargetProfiles |100.00%|77.64%|
| ScoreLimits |91.11%|87.74%|
| ConditionalGating |95.00%|70.79%|
| QuestionDependencies |98.48%|73.83%|
| QuestionBranching |91.03%|70.52%|
| MaturityScoringService |80.00%|64.06%|
| AssessmentService |87.26%|69.96%|
| CampaignService |61.24%|46.38%|
| ScoringRepairTool |96.42%|78.45%|
| ScoringIdentity |93.88%|95.24%|

Large-service percentages also include authorization, metadata and campaign management; the report separately identifies scoring methods. Remaining decisions include defensive malformed/null legacy metadata and rule links, unsupported selector/operator branches, non-authorable one-level fallbacks, private compatibility conversions, and CLI transport/error branches not all exercised through the command line. Each missed decision's source text is retained. The accepted-input rules and high-risk interactions have direct assertions; finite cases do not prove all possible models.

Frontend normal coverage is94.76% lines/85.01% branches/94.26% functions; focused consumer source coverage94.94%/87.20%, with `assessmentResults.ts`100%/88.71%. Compiled TSX bundles are measured separately; browser branch coverage is not merged. Optional metadata/date/download wrappers and defensive malformed legacy-format branches remain documented in [consumers.md](consumers.md). Browser fixtures and consumer API-shaped fixtures do not establish database integration; the real PostgreSQL checks do.

## Historical and evidence identity

Final report hash: `fa0d243d12b7166e2b6eb951f47e2915d5798ba77bb8e7e3c86e57943c2356d5`; report-file SHA-256: `13137e3f8662b86583d3ecec22d531cb2974500759f234f447652530790e2db6`; executable fingerprint: `82c68a4e8c6eaf4d44cd2a68cdde4e810a4cecd816b51813b251139cd5e09659`. [Impact](impact.md) records all16 assessments/10 original model versions,14 eligible rows,9 changed global percentages and5 unchanged globals. Original894 inputs SHA-256 is `ed0f27d8242893aa4ab9a76aed462f7d56987990271da3c9669f8eb517df7e3f`; the private original capture remains `1dcb5db77034a6cd1530a7a2f9703b1387ef70d2f25f82822652605731652be7`.

Assessment21 lacks original required question68. Assessment26 has objective reviewer values3–5 whose historical units cannot be proved. Neither has a repair replacement. The report now also refuses contradictory completion indicators, if encountered. Frozen/public/downloaded historical reports remain historical copies. [The prepared recovery procedure](repair.md) covers explicit scope, stale code/input/result refusal, transactions/locks, atomic rollback, idempotency and recovery, tested only on disposable records. That review preceded application; the subsequently authorized local correction of all 14 eligible records is complete and verified in the execution evidence linked above.

The refreshed [evidence manifest](artifacts/evidence-manifest.json) binds final sources, original inputs, expectations, independent reviews and actual execution artifacts. Old logs remain historical evidence; current PASS claims refer to the fresh review runs above. There is no blanket claim that all optional repository integrations ran or that historical data has been repaired.
