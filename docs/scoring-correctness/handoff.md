# Scoring correctness handoff

Completed 13 December 2026. Authorized implementation, independent verification and preparation of the historical comparison/correction tool are complete. No historical apply/rollback, live migration, deployment or publication was performed.

## Demonstrated outcome

- Exact canonical scores through every hierarchy; current editor capabilities preserved; projections/awards/completion remain distinct. Calculation version: `exact-normalized-hierarchy-v2`.
- Original model894 and responses560–562 independently yield13/16,35/144,37/72. Every independently calculated original element agrees with production. API projections81.3%,24.3%,51.4%; awards5,2,3. Zero/default participation, flags, bounds, raw option identities and precise boundaries are covered.
- Independent focused backend run:1,250 passed (including1,155 audited vectors); nine seeded defects fail assertions and all seven core source hashes remain restored/matched.
- Real original-fixture PostgreSQL/HTTP/workflow/tool checks:13 passed; real persisted definition/version/workbook checks:11 passed. Actual PDF/XLSX readback and Chromium download checks pass.
- Frontend:727 passed, zero skips; build/typecheck/lint/message checks pass. Three consumer mutations killed/restored. Legacy duplicate/case-colliding labels do not invent numeric awards.
- Broad backend:2,092 discovered,1,847 passed,0 assertion failures,11 errors,234 skipped. The exact11 errors reproduce in the unchanged HEAD campaign persistence fixture before scoring. No constraints or old standalone assertions were weakened. No whole-repository PASS is claimed.

## Historical preparation

Final report: [artifacts/historical-comparison.json](artifacts/historical-comparison.json). Sixteen completed records/ten original model versions:14 reviewable,21 blocked for missing original required response,26 blocked for unproven legacy manual units. Independent verification checks254 exact element results,909 numeric assertions, awards/states/completion, both target comparisons, model groups and campaign scopes/means.

Report hash: `b799ee694ed10ed1bfecda8a2c982b398b21d0bbafaea7737a0ad4b0e81de59b`.
Executable fingerprint: `75b660aa349d9156f860ecfed9775056b821001084e0cd7a6d3afa7d0bc65594`.

Tool: `python3 backend/scripts/scoring-repair.py report OUTPUT [ids]`. Apply/recovery require an explicitly reviewed report/hash/environment/schema/record scope and unchanged originals/code/results. Transactions, locks, stale refusal, atomic rollback, idempotence and exact recovery were tested only on disposable records. [repair.md](repair.md) contains the concrete commands and migration dependency. Frozen/published/downloaded reports remain historical copies.

## Evidence and resumability

[verification.md](verification.md) is the consolidated report; [matrix.md](matrix.md), [contract.md](contract.md), [decisions.md](decisions.md), [reference-cases.md](reference-cases.md), [independent-review.md](independent-review.md), [impact.md](impact.md) and [consumers.md](consumers.md) contain the supporting contract, derivations, review and limitations. Exact commands/counts/source hashes are retained in artifacts. Run `python3 docs/scoring-correctness/verify-evidence.py` to detect source/input/evidence changes; this is identity verification, not a substitute for rerunning tests.

All database writes were restricted to the task-owned disposable PostgreSQL cluster `/tmp/scoring-correctness-pg` at127.0.0.1:55439, databases scoring_test/scoring_full/scoring_definitions. It was stopped after verification. The original application database was accessed read-only; its scores and schema remain unchanged. The private broad original-input capture remains outside Git at `/tmp/scoring-history-raw.json`, SHA `1dcb5db77034a6cd1530a7a2f9703b1387ef70d2f25f82822652605731652be7`. Do not commit that capture. The sanitized original894 fixtures and all bounded expectations/audit scripts are committed-ready under reference/. Personal prompt-guide content was never added.

No authorized implementation phase remains pending. Future historical application/deployment or resolving the unrelated old campaign-fixture suite is separate work. Recalculate/review evidence if its fingerprints change.
