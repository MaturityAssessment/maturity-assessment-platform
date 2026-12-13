# Scoring correctness handoff — 13 December 2026 independent re-review

**PASS: the reviewed historical correction is complete for all 14 authorized local assessments. IDs 21 and 26 remain excluded and unchanged. No deployment or publication occurred.**

Applied only **1,2,3,4,5,20,27,28,539,540,542,560,561,562** to local development, after exact code/report/current-input revalidation and an exact-original-data apply/rerun/rollback/rerun rehearsal. V75 was applied locally as an additive prerequisite, with all prior rows preserved. Fourteen recoverable audit rows preserve old/new results. Actual storage (254 elements), 28 controller GETs (442 strict assertions), all 14 Chromium pages/downloads, and 30 generated files (2,650 independent assertions) pass. Identical apply rerun changed no database rows; final replay proposes zero changes for all 14. A private backup and reviewed executable are retained under the existing git-ignored `backend/backups/scoring-correctness-2026-12-13/`.

[Execution report](artifacts/historical-apply-2026-12-13/execution.md) contains actual before/after values, commands, recovery, evidence and limits. It supersedes the unapplied preparation status in the review history below. No further user action is pending.

The review started at clean commit `1a2ed0e`, inspected the full prior correction against `56c9441`, and independently rederived expected values using three separate reviewing agents. Additional in-scope production and evidence defects were resolved: stale ADJUSTED→ACCEPTED scores, duplicated stored dimension rows, radar percent units, campaign XLSX scale labels, native scale input range, incomplete historical discovery, vector input precision/choice assertions, and incorrect export-fixture dimension counts. Original mathematical expected fixtures were preserved; no assertion was weakened.

## Verified final state

- Original 894/560–562 give exact globals13/16,35/144,37/72; API81.3%,24.3%,51.4%; awards5,2,3. Each has40 calculated elements,15 questions and dimension item counts5,6,4. Zero/default/absent/withheld, all supported rule families and high-risk interactions are mapped in [matrix.md](matrix.md).
- Broad backend:2,095 discovered,**1,858 passed**,0 failures/errors,237 conditional skips. All18 campaign persistence tests now pass. Explicit real PostgreSQL workflow/API/tool/migration checks:**27 passed**; persisted definition/version/Excel fidelity:**11 passed**, no skips. Final passing backend invocations total1,896. Root parsed actual Surefire XML and matched all source/log hashes.
- Contract/campaign mutation baseline and restoration:**1,250 passed** each, including1,155 vectors with exact rational assertions. **Nine isolated backend and five isolated consumer defects rejected by assertions**; restored source hashes agree with final checkout.
- Frontend:**727 passed**; focused42, compiled renderer4, Chromium2 pass; build/types/lint/messages pass. Actual generated PDF/XLSX files are independently checked against raw inputs with**1,983 assertions**, including numeric values, states, units, awards, counts, exact completion rows and histograms. Browser APIs are mocked; database/API evidence comes from real PostgreSQL/MockMvc checks.
- Measured coverage: CanonicalScore100%lines/85.11%branches; AssessmentService87.26%/69.96%; ScoringRepairTool96.42%/78.45%. Focused consumer source94.94%/87.20%, item transform100%/88.71%. Full per-method counters/uncovered source decisions are retained; this is not full branch coverage or a proof over all possible models.

## Historical report and blockers

The fresh enforced-read-only database capture matches original inputs/results except capture date. Sixteen completed records/ten original model versions:14 reviewable; 21 lacks original required question68; 26 has legacy objective manual scores3–5 with unknown units. Neither has a replacement. Nine eligible global percentages change, five remain numerically unchanged. A new independent coefficient derivation checks261 elements/1,365 exact assertions. The final concrete replay audit checks254 eligible elements/934 numeric assertions, strict fractions/states, original-profile routing/thresholds, dimension awards/counts, model groups and campaign cohorts.

- Report: [historical-comparison.json](artifacts/historical-comparison.json).
- Report hash: `fa0d243d12b7166e2b6eb951f47e2915d5798ba77bb8e7e3c86e57943c2356d5`.
- Executable fingerprint: `82c68a4e8c6eaf4d44cd2a68cdde4e810a4cecd816b51813b251139cd5e09659`.
- Original input fixture SHA-256: `ed0f27d8242893aa4ab9a76aed462f7d56987990271da3c9669f8eb517df7e3f`.
- Private original capture SHA-256: `1dcb5db77034a6cd1530a7a2f9703b1387ef70d2f25f82822652605731652be7`; 13December recapture:`41108c79be4b41a55dcac4a395fdb2abd9f8f1c15c1565fe8cd051b286b26b40`.

The tool now inventories either completion indicator and refuses contradictory flags. It retains explicit scope/environment/code/input/result checks, transactions/locks, atomic recovery and idempotency; these were rehearsed only on disposable records. [repair.md](repair.md) describes the prepared command. The requested 14-record local correction is authorized and complete. Any additional historical write or rollback requires its own applicable scope/authorization. Frozen/public/downloaded reports remain historical copies.

## Evidence and resumption

[verification.md](verification.md) contains reproducible commands, actual pass/fail/skip counts, measured coverage and material limits. [independent-review.md](independent-review.md) links findings, failed regressions, independent derivations and their resolutions. [impact.md](impact.md) records the historical comparison and original-input blockers. The three reviewers' detailed evidence is under `artifacts/review-2026-12-13-*.md`; root's execution cross-check is [review-root-execution-check.json](artifacts/review-root-execution-check.json).

Run `python3 docs/scoring-correctness/verify-evidence.py` to check final source/input/artifact identities. This verifies hashes only. The [manifest](artifacts/evidence-manifest.json) and consumer manifest bind the current sources and actual artifacts. Historical full-scope reproduction additionally needs the private capture/local original database; committed sanitized894 fixtures remain independently reproducible. Optional unrelated account/organization integration suites were not executed, and frontend browser checks do not claim a browser connected to the real database.

No known material defect remains in the reviewed available-input code matrix. The two provenance/input blockers above cannot be resolved by inventing answers or guessing old score units. No user test design, calculation audit or coordination is pending.
