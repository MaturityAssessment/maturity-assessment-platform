# Independent backend review, 13 December 2026

Outcome: **PASS for the reviewed backend correction and historical report safeguards**. No deployment or historical correction was applied. All database writes used the existing disposable cluster on `127.0.0.1:55439`, databases `scoring_test`, `scoring_full`, and `scoring_definitions`. The parent reviewer separately owns the final read-only original-database report and its independent audit.

This reviewer inspected the actual `1a2ed0e` versus `56c9441` source diff, the current calculation/replay path, editor aggregation/mapping/gating/question controls, evaluation controls, original model 894 inputs, lifecycle services, API conversion, campaign/target calculations, persistence associations, and the repair tool. Prior documentation and passing logs were treated as claims to recheck.

## Independent numerical and lifecycle checks

The engine must aggregate numeric direct children. For authored child scores `1/5,7/10` and weights `1,3`, expected arithmetic mean/median are `9/20`, weighted mean is `23/40`, minimum `1/5`, maximum `7/10`, and SUM `9/10`. SUM of `.8,.7` saturates at one at the authored parent. An unequal hierarchy containing practices `1/3` and mean(`1,0`)=`1/2` gives module `5/12`; flattening produces `4/9`, which is a different calculation. Exact dimension minima are inclusive, while global equal-width bands preserve their authored legacy upper-inclusive boundary. Snapshot rounding cannot decide either boundary.

The original assessment 560's first question (original ID 536) is a Yes/No question, authored Yes=1. Its direct hierarchy coefficient in the global arithmetic mean is `1/(3 dimensions * 2 modules * 3 practices)=1/18`. The independently derived original global `13/16` must be restored when a saved adjustment of zero is changed to ACCEPTED. Retaining that stale zero instead gives `13/16-1/18=109/144`, or 75.7%, versus the correct 81.3%. The separate oracle reviewer confirmed the calculation and editor action: ACCEPTED objective decisions clear the manual score.

Ten real PostgreSQL transition cases now cover all objective types (choice, Boolean, scale, numeric, percentage, multiple selection), configured N/A, accepted open-answer level 5, and retained ADJUSTED-zero controls. The raw maximum restores canonical one; a retained adjustment remains zero; open level 5 on a five-level scale normalizes to one. Each case checks the actual persisted decision, exact question score, canonical global, percentage, three persisted dimension rows, and a fresh repair report with **no changed fields**.

## Findings and resolutions

1. **Stale saved adjustment survived ACCEPTED.** `evaluateAssessment` calculated from the old adopted ADJUSTED decision before merging the current ACCEPTED decision. The new PostgreSQL regression failed with expected `.8125`, actual `.7569444444444444` ([baseline](review-adjusted-baseline.log)). The calculation now replaces submitted question decisions before adopting scores, matching precisely the rows subsequently persisted. No expected numeric fixture was changed.
2. **Manual completion duplicated stored dimension rows.** Deleting result rows while leaving them in the assessment's `cascade=ALL` inverse collection allowed Hibernate to resurrect old rows beside the three new ones. Ten explicit database cardinality assertions failed with expected three, actual six ([baseline](review-dimension-duplicate-baseline.log)); an exploratory run also exposed stale coverage and stale numeric rows through the independent replay comparison. All three replacement sites now clear the inverse collection before deletion and assign the new collection after saving. Immediate review, saved-review finish, saved-review completion, correction/resubmission, and completion with no answered optional questions now assert real row cardinality. The no-answer case also checks null score/percentage/award, withheld state, and zero coverage.
3. **Historical report could omit inconsistent legacy completion indicators.** The original input inventory includes `is_completed OR status='COMPLETED'`, but the tool only selected the status. The report now inventories the same union, including campaign scope counts, and refuses replay when completion indicators disagree. Two PostgreSQL cases seed the opposite inconsistencies, then assert discovery, BLOCKED/no `after`, and an explicitly blocked complete campaign cohort. This changes neither original numerical expectations nor any original database record.
4. **Existing campaign persistence fixtures used retired email/individual semantics.** The broad suite's old eleven setup errors prevented real campaign constraints from being tested. The fixtures now create organization targets with null legacy email, shared assessments, and the matching assessed organization, as required by V72. Existing invariants were expressed using current ownership: duplicate organization within one campaign is rejected; the same organization can join different campaigns; an ordinary draft and two campaign drafts coexist with three distinct IDs and explicit campaign/participant/owner/model/status/shared assertions; wrong assessed-organization binding is rejected. No production constraint was weakened. All eighteen campaign persistence tests now pass.

The parent reviewer and separate oracle reviewer independently inspected the fixes. Exploratory harness failures (an initially null-unboxing ternary and an incorrect fixture setter during modernization) were corrected without weakening mathematical assertions. They are not passing evidence and are excluded from final measured coverage.

## Fresh execution and discovery

[review-backend-execution.json](review-backend-execution.json) records every discovered test name, skip/failure/error status, source SHA-256, and final log SHA-256 from the newly generated Surefire XML.

| Final run | Result |
| --- | --- |
| Broad backend repository suite, 87 suites | 2,095 discovered; **1,858 passed**, zero failures/errors; 237 conditional skips |
| Real scoring workflow/API/storage/repair checks plus V75 | **27 passed**, zero failures/errors/skips (26 workflow/tool invocations plus one migration) |
| Real definition fidelity: gating/limits, branching, targets | **9 passed**, zero failures/errors/skips |
| Real persisted Excel import/export and version/identity fidelity | **2 passed**, zero failures/errors/skips |

The broad run includes 1,228 scoring-contract invocations, including all 1,155 generated vectors and their discovery-count assertion, seven campaign-contract cases, three original-model regressions, 136 lifecycle tests, and all eighteen campaign persistence tests. The real conditional scoring/definition suites were explicitly enabled separately; they are not falsely counted as executed in the broad run. Other unrelated conditional skips remain disclosed.

Reproduce the broad run from repository root (the URL must remain disposable):

```bash
DB_URL=jdbc:postgresql://127.0.0.1:55439/scoring_full DB_USERNAME=renato-desktop DB_PASSWORD='' HIBERNATE_DDL_AUTO=validate \
mvn -o -q -f backend/pom.xml \
  -Dspring.datasource.url=jdbc:postgresql://127.0.0.1:55439/scoring_full \
  -Dspring.datasource.username=renato-desktop -Dspring.datasource.password= \
  -Dspring.jpa.hibernate.ddl-auto=validate -Dspring.jpa.show-sql=false -Dlogging.level.root=WARN \
  -Dsurefire.reportNameSuffix=review-full \
  -Djacoco.destFile=/tmp/review-backend-final.exec -Djacoco.dataFile=/tmp/review-backend-final.exec \
  -Dscoring.coverage.directory=/tmp/review-backend-jacoco test
```

The real scoring run uses `SCORING_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55439/scoring_test SCORING_TEST_DB_USER=renato-desktop`, test selection `ScoringPersistenceIntegrationTest,ScoringIdentityMigrationTest`, suffix `review-integration-final`, and the same final coverage arguments. Definitions use database `scoring_definitions`, environment switches `GATING_PERSISTENCE_TEST=true BRANCHING_PERSISTENCE_TEST=true TARGET_PROFILES_PERSISTENCE_TEST=true`, selection `GatingPersistenceIntegrationTest,BranchingPersistenceIntegrationTest,TargetProfilesPersistenceIntegrationTest`, and suffix `review-definitions`. After the create-drop suites, run the retained `reference/ScoringDefinitionBootstrap.java` against its hardcoded disposable database; then enable `MODEL_EXCEL_INTEGRATION_TEST=true`, selection `MaturityModelExcelPersistenceIntegrationTest`, suffix `review-excel`. The bootstrap starts no application initializers.

Final coverage uses only final passing runs in `/tmp/review-backend-final.exec` plus the final instrumented read-only historical replay `/tmp/review-history-final.exec`. Their JaCoCo streams are concatenated into `/tmp/review-backend-merged.exec`; `mvn -o -q -f backend/pom.xml jacoco:report -Djacoco.dataFile=/tmp/review-backend-merged.exec -Dscoring.coverage.directory=/tmp/review-backend-jacoco` and `python3 docs/scoring-correctness/collect-coverage.py /tmp/review-backend-jacoco/jacoco.xml` retain measured counters and uncovered decisions. Exploratory failures and isolated seeded defects are excluded. This measures execution; the independent rule/interaction matrix and mutation assertions establish separate correctness evidence.

Reviewed final source SHA-256:

- `AssessmentService.java`: `0427df8271829c45d02819a9b18fe6402d9a799e7fff8fbbcde38cdbc0a67c35`
- `ScoringRepairTool.java`: `de394138fc92bf3ed65a459714f42278bb723c3db50d08c1cee67bfc397b9e38`
- `ScoringPersistenceIntegrationTest.java`: `6aa5364b8f3e6ee2e446475c2c7fb548b6d751cf0ce763e9c35f9577f1a72dec`

Original input fingerprints and final tool executable/report fingerprints are linked by the parent review's historical identity artifact. The scope qualification is deliberate: this backend review does not claim that unrelated disabled account/organization integration suites executed, nor that historical writes, deployment, frozen publication replacement, or frontend export rendering were performed by this reviewer.
