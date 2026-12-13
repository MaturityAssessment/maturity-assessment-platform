# Read-only historical impact and repair preparation

**Historical writes and deployment have not been performed.** The comparison scope is the local PostgreSQL database on 12 December 2026: all rows with `is_completed=true` or `status=COMPLETED`. The independent inventory contains 16 completed assessments across 10 original model versions, with 132 original response rows, 84 authored questions, 51 practices, 25 modules and 15 dimensions. All referenced question IDs resolve to the original model hierarchy; all answered open questions retain manual scores.

The private local original-input capture is `/tmp/scoring-history-raw.json` (mode0600), SHA-256 `1dcb5db77034a6cd1530a7a2f9703b1387ef70d2f25f82822652605731652be7`. It contains no account/organization identities or reviewer notes; original free-text responses remain private and uncommitted. The public [inventory](reference/historical-inventory.json) and [independent exact expected values](reference/historical-exact-expected.json) contain numerical results/IDs only. Original 894/560–562 scoring inputs are separately committed and sanitized in the regression fixture.

## Model/version inventory

| Original model/version | Completed assessment IDs | Count | Repair eligibility after independent input audit |
| --- | --- | --- | --- |
| 2/v2 | 1 | 1 | 1 |
| 3/v1 | 2 | 1 | 1 |
| 4/v2 | 3,4,5 | 3 | 3 |
| 5/v1 | 26 | 1 | **Blocked: legacy objective reviewer-score units** |
| 6/v1 | 20 | 1 | 1 |
| 14/v6 | 21 | 1 | **Blocked: visible required response absent** |
| 16/v7 | 27 | 1 | 1 |
| 17/v1 | 28 | 1 | 1 |
| 893/v4 | 539,540,542 | 3 | 3 |
| 894/v1 | 560,561,562 | 3 | 3 |

No captured completed model has active completion minima, state/conditional gates, score limits or hidden modules. Captured branching is limited to boolean dependencies and boolean parent `in`/`answered` clauses. The bounded independent [historical calculator](reference/history-exact.py) asserts these encountered shapes rather than inventing general semantics. It uses exact fractions from raw answers, authored normalization/weights/hierarchy and applicable reviewer values. Poisoning all old overall/dimension/element results, target comparisons and stored initial scores leaves its expected results unchanged.

## Independent before/after numeric expectation

These are independently calculated expectations from original inputs. Executed production replay and repair-tool checks are reported in [verification.md](verification.md); this table alone does not claim that a database has been corrected. Every expected intermediate question/practice/module/dimension value is retained in the linked exact fixture.

| Assessment | Prior overall percentage | Independently expected canonical score | Expected percentage | Prior → expected one-decimal display | Expected global level |
| --- | --- | --- | --- | --- | --- |
| 1 | 90% | 19/20 | 95% | 4.6 → 4.8 | 5 |
| 2 | 100% | 1 | 100% | 3.0 → 3.0 | 3 |
| 3 | 100% | 1 | 100% | 3.0 → 3.0 | 3 |
| 4 | 0% | 0 | 0% | 1.0 → 1.0 | 1 |
| 5 | 100% | 1 | 100% | 3.0 → 3.0 | 3 |
| 20 | 100% | 1 | 100% | 5.0 → 5.0 | 5 |
| 21 | 50% | 1/2, partial known-input candidate only | 50%, candidate only | 3.0 → blocked | Candidate 3, not repair eligible |
| 26 | 77.5% | **Unavailable** | **Unavailable** | 4.1 → blocked | Unavailable |
| 27 | 87.5% | 171/200 | 85.5% | 4.5 → 4.4 | 5 |
| 28 | 82.5% | 53/60 | 88.333333…% | 4.3 → 4.5 | 5 |
| 539 | 75% | 2269/3600 | 63.027777…% | 4.0 → 3.5 | 4 |
| 540 | 50% | 1367/2400 | 56.958333…% | 3.0 → 3.3 | 3 |
| 542 | 50% | 641/1200 | 53.416666…% | 3.0 → 3.1 | 3 |
| 560 | 92.5% | 13/16 | 81.25% | 4.7 → 4.3 | 5 |
| 561 | 17.5% | 35/144 | 24.305555…% | 1.7 → 2.0 | 2 |
| 562 | 57.5% | 37/72 | 51.388888…% | 3.3 → 3.1 | 3 |

Fourteen rows are eligible for reviewed repair: nine have a changed global percentage and five retain their global numeric values. A fifteenth mathematical derivation, assessment 21, is a partial known-input candidate only and is blocked from repair. Even unchanged globals can receive canonical snapshots/calculation provenance in a future explicitly reviewed repair. All numeric differences are explained by using canonical direct-child scores instead of awarded dimension levels and eliminating intermediate rounding. Display projection is derived after canonical aggregation, not fed back into percentages or levels. The named overall levels in these existing examples remain consistent with the expected awarded levels; no label inference was needed to calculate numeric values.

Assessment 21 is also blocked from historical repair. In original model 14/v6, percentage question 68 (`Q4_H`) is visible and required, has no dependency/default, and has no original response row. The only persisted answer is numeric question 67 = 50. Optional Boolean 65 is unanswered, and its required open dependent 66 is correctly hidden. The known inputs mathematically produce score 1/2 and direct-child completion 100/3%, but the absent required answer prevents establishing a valid complete original input set. The tool preserves the prior result and does not publish an `after` replacement for this row. No answer is inferred from its previous 50% overall.

Assessment 26 is intentionally excluded from automatic repair eligibility. It stores `ADJUSTED` Boolean manual scores 3/4 and scale manual scores 5, although the present editor/API require normalized 0–1 objective review scores. Those may be older maturity-scale decisions, but their meaning/calculation version is not preserved sufficiently to reinterpret them safely. Clamping to 1 or converting every objective number as a maturity score would invent a decision. Preserve this assessment's prior results and flag it for original legacy provenance; this is a historical data blocker, not a request to change current authoring semantics.

## Targets and campaigns

Only two captured completed rows have stored target comparisons. Assessment 539's selected target compares module 2 score 1/2 against 0.9 and overall level 4 against 5: it remains **NOT_MET**. Assessment 540 compares dimension 1367/2400≈.5695833 against 0.3, module 1 score 767/1200≈.6391667 against 0.2, and overall level 3 against 3: it remains **MET**. Its previously rounded actual values 0.57/0.64 must be replaced with canonical values if repaired. A selected model profile is resolved from the original assessment/profile configuration, not from a guessed target.

Campaign 840 contains completed assessment 542 in this capture: expected completed mean 53.416666…% versus prior 50%. Campaign 864 contains 560–562: expected canonical mean `(13/16+35/144+37/72)/3 = 113/216`, or **52.314814…%**, versus the old completed-score mean 55.833333…%. Existing downloaded reports remain historical copies. No campaign publication or snapshot has been overwritten.

## Correction tool acceptance and recovery

The offline correction tool is implemented with read-only report generation and explicit scoped apply/recovery commands. It validates the reviewed report hash, database/host/port/schema identity, executable fingerprint, original response/reviewer/profile input fingerprint and unchanged before/after results. A serializable batch locks the assessment, original responses and original definition graph, preserves old results in recoverable audit rows, and either updates the complete reviewed subset or rolls back. Idempotent application/recovery and stale-input rejection were tested only on disposable records. The [operator procedure](repair.md) contains the concrete commands; [executed PostgreSQL workflow/tool and migration checks](artifacts/backend-integration-final-results.json) report 13 passed, 0 failures/errors/skips. Preparation remains distinct from historical application.

The independent reviewer separately rederived all fifteen mathematically calculable cases’ intermediate scores, states and completion values using expanded coefficient polynomials; assessment 21 is a partial candidate and assessment 26 has unproven manual units. The final concrete production report was independently checked against all fourteen eligible cases: 254 participating element scores/states/completion/source fields, dimension/global levels and names, one-decimal projections and both target comparisons agreed. This executed 909 numeric assertions (907 strict, plus two old display-mean diagnostics bounded to one binary64 ULP), exact-fraction and state/discovery assertions, both campaign completed-scope/mean checks, and all ten model-group counts. No historical application is implied.


## Final read-only report identity

The [production comparison](artifacts/historical-comparison.json) and [independent verification](artifacts/historical-report-independent-audit.json) agree for all 14 eligible records, all 254 participating elements and both campaign cohorts. Report hash: `b799ee694ed10ed1bfecda8a2c982b398b21d0bbafaea7737a0ad4b0e81de59b`. Report-file SHA-256: `b0b44a2a014cc9d826b6b9e50e8bfe1fa20217712711369659e6e249a544f170`. Executable class fingerprint: `75b660aa349d9156f860ecfed9775056b821001084e0cd7a6d3afa7d0bc65594`. Independent expected fixture SHA-256: `aa97a329f71ef73fb4038f2575856c2ed8ec154183e742c8910ef935e0bffed8`. Original-input capture fingerprint remains the private capture SHA-256 above.

Reproduce the independent comparison without database access or production scoring helpers:

```sh
python3 docs/scoring-correctness/reference/verify-historical-report.py /tmp/scoring-history-raw.json docs/scoring-correctness/artifacts/historical-comparison.json --output docs/scoring-correctness/artifacts/historical-report-independent-audit.json
```

Campaign 840 completed scope is exactly 1 record, mean 641/1200 and projected 1–5 mean 941/300. Campaign 864 completed scope is exactly 3 records, mean 113/216 and projected 1–5 mean 167/54. Both report `completeScope=true`; stored campaign snapshots are preserved. Before means 3 and 97/30 are means of the historical reported display scores and are explicitly distinct from the corrected canonical means.
