# Authorized local historical correction — 13 December 2026

**PASS for all 14 authorized assessments.** Applied only **1,2,3,4,5,20,27,28,539,540,542,560,561,562** to local development `maturity-db@127.0.0.1/32:5432/public`. **21 and 26 remain excluded and unchanged.** No deployment, publication, lifecycle reopening or frozen/downloaded-report replacement occurred. No scoring production source or independent expected fixture was changed during this execution.

## Revalidation and execution

The existing evidence manifest initially passed for 985 source/input files and 158 evidence files. Offline compilation preserved executable fingerprint `82c68a4e8c6eaf4d44cd2a68cdde4e810a4cecd816b51813b251139cd5e09659` across all 392 classes. A fresh enforced-read-only capture matched the original private capture exactly except capture date. A new complete comparison report matched the reviewed report byte-for-byte, including report hash `fa0d243d12b7166e2b6eb951f47e2915d5798ba77bb8e7e3c86e57943c2356d5` and file SHA-256 `13137e3f8662b86583d3ecec22d531cb2974500759f234f447652530790e2db6`. The separate raw-input report verifier passed 934 numeric assertions plus exact-fraction/state/identity/profile/cohort checks. Neither blocked assessment exposed an `after` replacement.

A private full-database `pg_dump -Fc` and repeatable-read full-table capture preceded writes. The exact original data was restored into the task-owned disposable database `scoring_apply_rehearsal_20261213` on port 55439. Its report records/model groups/campaign comparisons matched the reviewed report; only environment/report hash differed. V75 ran twice there; the exact 14-record apply, repeat apply, rollback and repeat rollback passed. Every original table row and dimension row ID was restored, with 14 retained rolled-back audit records. The excluded assessments and unrelated tables remained unchanged throughout.

The local development schema lacked V75. Its additive SQL ran in one explicit transaction, preserving every existing table row and leaving Flyway history unchanged; no other migrations were applied. The reviewed launcher then applied the 14 IDs as one serializable batch, preserving old/new score fields, original dimension IDs, calculation/input identity and report hash in **14 active `assessment_scoring_repairs` rows**. The batch committed at **09:54:54 UTC (Lisbon)** on 13 December 2026. The identical apply command ran a second time. Full captures across all 48 resulting tables were identical after the rerun, including audit rows and timestamps. Production data was not rolled back; recovery was exercised on the disposable original-data copy.

## Actual before and after

`After stored/API %` is the authoritative one-decimal presentation field. Canonical exact fractions drive all aggregation; they retain more precision than that display. Five globals are numerically unchanged but now carry corrected snapshots and provenance; nine percentages change.

| Assessment | Before stored % | After stored/API % | Actual canonical exact | Before → after display | Actual award |
| --- | --- | --- | --- | --- | --- |
| 1 | 90% | 95% | 19/20 | 4.6 → 4.8 | 5 |
| 2 | 100% | 100% | 1/1 | 3.0 → 3.0 | 3 |
| 3 | 100% | 100% | 1/1 | 3.0 → 3.0 | 3 |
| 4 | 0% | 0% | 0/1 | 1.0 → 1.0 | 1 |
| 5 | 100% | 100% | 1/1 | 3.0 → 3.0 | 3 |
| 20 | 100% | 100% | 1/1 | 5.0 → 5.0 | 5 |
| 27 | 87.5% | 85.5% | 171/200 | 4.5 → 4.4 | 5 |
| 28 | 82.5% | 88.3% | 53/60 | 4.3 → 4.5 | 5 |
| 539 | 75% | 63% | 2269/3600 | 4.0 → 3.5 | 4 |
| 540 | 50% | 57% | 1367/2400 | 3.0 → 3.3 | 3 |
| 542 | 50% | 53.4% | 641/1200 | 3.0 → 3.1 | 3 |
| 560 | 92.5% | 81.3% | 13/16 | 4.7 → 4.3 | 5 |
| 561 | 17.5% | 24.3% | 35/144 | 1.7 → 2.0 | 2 |
| 562 | 57.5% | 51.4% | 37/72 | 3.3 → 3.1 | 3 |

Assessment 560 is canonically **81.25%**, presented as **81.3%**, with display **4.3 / 5**, awarded level **5**, and histogram **0,0,3,5,7** for 15 scored items. Assessments 561 and 562 are exactly `35/144` and `37/72`, presented as **24.3%** and **51.4%**, with awards 2 and 3. Their dimension item counts remain **5,6,4**.

Campaign 840's dynamic completed cohort is one result: `641/1200`, or **53.416666…%**, replacing the prior 50% completed mean. Campaign 864's three completed results average `113/216`, or **52.314814…%**, replacing 55.833333…%. Dynamic API results and both regenerated campaign workbooks agree. Assessment 539 remains target **NOT_MET** and 540 remains **MET**; 540's actual threshold-comparison values now retain canonical precision. Existing frozen summaries/publications and previously downloaded files remain preserved historical copies.

## Executed independent acceptance checks

| Check | Actual result | Evidence |
| --- | --- | --- |
| Source/report/current-input revalidation | PASS; identical reviewed report and executable; 934 numeric assertions plus exact/state/identity checks | [Preflight](preflight.json), [independent report audit](preflight-independent-audit.json) |
| Exact-data apply/recovery rehearsal | PASS; 14 apply, identical apply rerun, complete prior-state restoration, identical rollback rerun | [Recovery rehearsal](recovery-rehearsal.json) |
| Local V75 prerequisite | PASS; all existing rows preserved; new empty audit table; no Flyway-history rewrite | [Migration](migration.json) |
| Actual storage and rerun | PASS; all 254 eligible elements and every score/target/provenance/dimension field match; 14 complete recovery rows; full-database rerun equality | [Storage/idempotency](storage-and-idempotency.json) |
| Independent mathematical audit of actual storage | PASS; 934 numeric assertions plus exact fractions, states, original routing/thresholds, awards/counts, groups/cohorts | [Stored audit](stored-independent-audit.json), [actual stored fields](stored-results-for-independent-audit.json) |
| Actual result/model/campaign controller GETs | PASS; **28 GETs**, **442 strict assertions**, 14 corrected and two preserved excluded assessment responses | [API audit](api-independent-audit.json), [execution log](api-readback.log) |
| Real Chromium page and download checks | PASS; **14 tests**, zero failures/skips, 31.1 seconds; actual database-backed result/model requests, visible award/score/item count/units; 28 real downloads | [Browser log](browser.log), [560 chart](assessment-560-corrected-chart.png), per-assessment `browser-ID.json` |
| Separate actual-file mathematical/units readback | PASS; **2,650 assertions**, 14 actual PDFs, 14 actual assessment XLSX files, two actual campaign XLSX files | [Independent export audit](exports-independent-audit.json), [campaign generation](campaign-exports.log) |
| Final read-only production replay and preservation | PASS; all 14 original-input fingerprints unchanged; every corrected `before=after`, no changed fields; excluded 21/26 remain blocked; full database unchanged by API/UI/exports | [Postflight](postflight.json), [post-apply report](post-apply-comparison.json) |
| Retained reviewed executable | PASS; retained 392 classes reproduce the final report exactly in read-only mode | [Recovery preservation](recovery-preservation.json), [retained-code log](retained-code-report.log) |
| Verification-source typecheck | PASS, exit 0 | [Typecheck log](verification-typecheck.log) |

Canonical scores/ratios and authored thresholds are checked strictly. Only histogram presentation fractions permit one binary64 ULP. The actual storage audit constructs its comparison from PostgreSQL full-table captures, rather than copying the proposed replacement. The export auditor uses standard-library XLSX XML and `pdftotext`, independent expected fractions and raw hierarchy/response identities; it imports no scoring or consumer helpers.

The API harness uses real repositories, services, production controllers, persisted principals and access checks, with JDBC `default_transaction_read_only=on` and repeatable-read/read-only transactions. It has no application initializers, scheduler, mail, scoring writes or schema initialization. Standalone MockMvc exercises route binding/serialization; it does **not** retest the production JWT/filter chain. The temporary loopback bridge forwards those actual result/model GETs to Chromium unchanged. Identity, collaboration and navigation scaffolding are synthetic; no scoring result/model response is mocked. All unexpected requests, page errors and mutation requests fail the browser checks. Original model definitions, responses and reviewer decisions are unchanged. The earlier broad code-review suite/coverage remains prior reviewed evidence, not a newly rerun suite.

Verification-only setup corrections were resolved before final checks: controller constructor/progress-reader wiring, CommonJS-compatible Playwright loading, an async standalone TypeScript entry point, and independent-auditor handling of unanswered open-answer units/review-line absence. These did not change production code, expectations or database scoring results. Initial constructor/Playwright failures are retained in `api-initial-adapter-error.log` and `browser-initial-adapter-error.log`; final evidence above comes from successful executions.

## Preservation and recovery

The private durable recovery directory is **`backend/backups/scoring-correctness-2026-12-13/`**, already excluded by the repository's existing `/backend/backups/` ignore rule. Directories are mode 0700 and files 0600. It contains the original `before.dump`, private full-table captures, original-input/API responses, real screenshots/downloads, the exact reviewed report and all 392 executable classes plus dependency classpath. Backup SHA-256: `11196002a448da23e7e354037b871fffdd8810a1617df14244322b4fef0a75f2`. Prior score fields additionally remain durable in the14 database repair audit rows. No account data, original free text or private downloads were added to git; public artifacts contain numeric evidence, hashes and a chart-only screenshot.

The retained report/executable can run the tested scoped rollback if separately requested, using the same report/hash/environment/14 IDs. It refuses stale original inputs or changed corrected results. The historical original-data copy established complete restoration and rerun behavior; no rollback of the repaired development database was performed. [The operator procedure](../../repair.md) contains exact scoped commands. The final post-apply report hash is `7622a91982c4e4d54aa74d9fe66f911c4eb4cd50c596123958db20c81fc0fcf0`; this is the verification report after correction, **not** the apply/recovery report. Apply/recovery retain the original reviewed `fa0d…` report.

## Remaining exceptions

- **21 — preserved:** original model14/v6 lacks the visible required percentage-question68 response. No replacement answer or complete score is fabricated.
- **26 — preserved:** legacy adjusted objective manual values3–5 have unproven historical units. No clamping or guessed conversion is applied.
- Frozen/published/downloaded reports remain historical copies. New assessment downloads and dynamic campaign summaries were verified; no publication or deployment occurred.

These exceptions do not block or invalidate the verified14-record correction. The temporary read-only bridge has been stopped and the task-owned rehearsal database removed; the existing PostgreSQL cluster, corrected development database and private backup are preserved. [Cleanup evidence](cleanup.json). No user test design, approval or technical coordination is pending.
