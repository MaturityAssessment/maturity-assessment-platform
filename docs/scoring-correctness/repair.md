# Historical correction procedure (prepared, not applied)

The offline tool starts a JPA repository and the shared scoring replay only. It starts no application, schema initializer, scheduler, HTTP server or mail delivery. A report executes in a repeatable-read, read-only transaction and never writes assessment results. The launcher requires explicit `SCORING_DB_URL`, `SCORING_DB_USER` and optional `SCORING_DB_PASSWORD`; it does not read application credentials.

From the repository root, against the intended environment:

```bash
# Supply explicit connection variables without committing or logging credentials.
python3 backend/scripts/scoring-repair.py report /tmp/reviewed-scoring-report.json
# Optional final argument limits report scope, e.g. 560,561,562.
```

Keep the report and the exact reviewed compiled `backend/target/classes` artifact. The report hashes all executable backend classes, source definition, raw original answers/option identities, original reviewer decisions, profiling/frozen target inputs and old results. Numeric JSON 1 and 1.0 identify the same number without a scoring tolerance. Model-version groups and affected campaign cohorts are included; incomplete cohorts are explicitly identified. Read `status` and `reason`: blocked records have no proposed replacement. Assessments 21 and 26 in the captured local inventory are blocked; they cannot be included in an apply command.

After an independent review of the concrete report and separate authorization for historical writes, apply only the reviewed IDs:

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

Real disposable PostgreSQL tests cover original-fixture replay, read-only reporting, scope/hash/environment checks, invalid/missing/ambiguous inputs, stale originals, atomic batch failure, concurrent input locks, apply/idempotence/rollback, exact prior-state restoration and refusal of changed inputs on rerun/recovery. See verification.md for executed counts and commands. No apply/rollback was run against historical application data.
