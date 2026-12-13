# Historical correction procedure — authorized subset applied locally

**Executed 13 December 2026:** all 14 requested eligible IDs were applied to local development; 21 and 26 are preserved. [Full execution/evidence](artifacts/historical-apply-2026-12-13/execution.md) records exact report/code/input revalidation, migration preservation, original-data-copy recovery rehearsal, actual storage/API/UI/export verification and rerun idempotency. No deployment occurred.

The exact scoped apply command, executed twice with explicit connection variables populated privately from the local development configuration, was:

```bash
python3 backend/scripts/scoring-repair.py apply \
  docs/scoring-correctness/artifacts/historical-comparison.json \
  fa0d243d12b7166e2b6eb951f47e2915d5798ba77bb8e7e3c86e57943c2356d5 \
  'maturity-db@127.0.0.1/32:5432/public' \
  1,2,3,4,5,20,27,28,539,540,542,560,561,562
```

The 14 original results and dimension row IDs remain in `assessment_scoring_repairs`. The complete pre-write database backup, original reviewed report, reviewed 392 compiled classes, dependency classpath and private verification inputs/downloads are retained in `backend/backups/scoring-correctness-2026-12-13/` (existing git ignore, directories 0700/files 0600). The retained executable reproduced the final read-only report exactly. V75's additive SQL ran in one explicit local transaction before apply; every existing row and Flyway history was preserved. No other migrations ran.

Recovery uses the **original reviewed report**, hash and same 14 IDs above, with operation `rollback`; it must run the retained reviewed executable or an identical fingerprint. Recovery was exercised only on the exact-data disposable copy, where apply/rerun/rollback/rollback-rerun passed and every original table row was restored. The repaired local development database was not rolled back. Current input/result guards must still pass before any future rollback. The post-apply report is verification evidence, not the recovery report.

Read-only acceptance can be repeated from the retained private capture directory without writing the database:

```bash
python3 docs/scoring-correctness/reference/verify-applied-history.py \
  backend/backups/scoring-correctness-2026-12-13/execution \
  docs/scoring-correctness/artifacts/historical-apply-2026-12-13
python3 docs/scoring-correctness/reference/verify-applied-api.py \
  backend/backups/scoring-correctness-2026-12-13/execution \
  docs/scoring-correctness/artifacts/historical-apply-2026-12-13
python3 docs/scoring-correctness/reference/verify-applied-exports.py \
  backend/backups/scoring-correctness-2026-12-13/execution \
  docs/scoring-correctness/artifacts/historical-apply-2026-12-13
```

The API/export auditors read the retained private `execution/original-inputs.json`; it matches the reviewed original scoring content. The exact original reviewed capture is additionally retained as `execution/original-reviewed-capture.json` for the SHA-bound report verifier. The explicit local API/browser verifier is [ReadOnlyHistoricalApiCheck.java](reference/ReadOnlyHistoricalApiCheck.java), compiled outside production classes by [its runner](reference/run-read-only-history-api.py). Its standalone MockMvc/loopback bridge uses real read-only PostgreSQL results and persisted principals; it does not retest the JWT/filter chain. Browser identity/navigation scaffolding is synthetic; result/model GET values are unmodified. From `frontend/`, `SCORING_HISTORICAL_VERIFY=1` enables `yarn playwright test historicalCorrection.spec.ts --workers=1` and `node --no-warnings --experimental-strip-types scripts/verify-historical-campaign-exports.mts`. The installed Chromium path is recorded in the execution report/prior consumer instructions. Private inputs/downloads stay outside git.

The generic operator procedure and original tested guarantees follow.

The offline tool starts a JPA repository and the shared scoring replay only. It starts no application, schema initializer, scheduler, HTTP server or mail delivery. A report executes in a repeatable-read, read-only transaction and never writes assessment results. The launcher requires explicit `SCORING_DB_URL`, `SCORING_DB_USER` and optional `SCORING_DB_PASSWORD`; it does not read application credentials.

From the repository root, against the intended environment:

```bash
# Supply explicit connection variables without committing or logging credentials.
python3 backend/scripts/scoring-repair.py report /tmp/reviewed-scoring-report.json
# Optional final argument limits report scope, e.g. 560,561,562.
```

Keep the report and the exact reviewed compiled `backend/target/classes` artifact. The report hashes all executable backend classes, source definition, raw original answers/option identities, original reviewer decisions, profiling/frozen target inputs and old results. Numeric JSON 1 and 1.0 identify the same number without a scoring tolerance. Model-version groups and affected campaign cohorts are included; incomplete cohorts are explicitly identified. Read `status` and `reason`: blocked records have no proposed replacement. Default discovery includes either completion indicator (`is_completed OR status=COMPLETED`); contradictory indicators block replay and are retained in cohort counts. Assessments 21 and 26 in the captured local inventory are blocked; they cannot be included in an apply command.

For any future separately authorized repair, independently review its concrete report and apply only its eligible reviewed IDs:

```bash
python3 backend/scripts/scoring-repair.py apply /tmp/reviewed-scoring-report.json \
  REVIEWED_REPORT_HASH 'DATABASE@HOST:PORT/SCHEMA' 560,561,562
```

The command refuses an empty scope, wrong report/hash/database/schema, altered code, blocked record, changed original input or changed old result. A serializable transaction locks each assessment, original response rows and original model graph/FK parents before replay. New scores, explicit awards, exact snapshots, target comparisons and provenance replace only whitelisted score fields. Old and new results, original row IDs, version/input identity and report hash are retained in `assessment_scoring_repairs`. Every selected record commits together; any failure rolls back the batch and audit rows. A repeated apply with the same unchanged report is idempotent. A report already rolled back cannot be reapplied; generate and independently review a new report.

Recover using the retained report and executable artifact:

```bash
python3 backend/scripts/scoring-repair.py rollback /tmp/reviewed-scoring-report.json \
  REVIEWED_REPORT_HASH 'DATABASE@HOST:PORT/SCHEMA' 560,561,562
```

Rollback requires unchanged reviewed code, current repaired results and original inputs. It restores the complete old score fields and dimension row IDs from the audit record, and records rollback time. Repeated rollback is idempotent. A later input/result edit requires investigation and a new review, not overwriting that work.

V75 is additive and makes no historical score changes. It adds calculation identity, explicit global award and recovery storage, and permits absent legacy weighted diagnostics when arithmetic exceeds finite binary64. Migration rehearsal executes twice and checks old values remain unchanged. The repair command requires this schema before applying; report generation works against the older schema.

Dynamic campaign summaries read corrected canonical snapshots. Frozen/finalized and published campaign reports remain historical immutable records; the tool reports their affected numeric cohorts and preserves those snapshots. Regenerating/publishing such reports is a separate explicit campaign operation after authorized repair, review and any required lifecycle reopening. Previously downloaded PDF/XLSX files remain historical copies.

Real disposable PostgreSQL tests cover original-fixture replay, read-only reporting, scope/hash/environment checks, invalid/missing/ambiguous inputs, stale originals, atomic batch failure, concurrent input locks, apply/idempotence/rollback, exact prior-state restoration and refusal of changed inputs on rerun/recovery. See verification.md for executed counts and commands. The earlier tests did not apply historical application data; the separately authorized local 14-record execution is recorded above.
