# Member import operations and plan 07 handoff

V73 `reviewed_member_imports` is E3, following V68–V72. It adds batch/normalized-row history, consent/decision/revision/operation keys, an encrypted setup outbox and user import/admin-request provenance. Historical migrations are unchanged. Staging never creates accounts or sends mail. Reviewed normalized rows and terminal decisions are immutable; account/actor references in history are immutable ID snapshots without user FKs. Organizations retain their name reservation. Apply this migration only through the coordinated release procedure; implementing/testing it does not migrate the application database or deploy the application.

Acceptance reuses `AccountIdentityLock.registration`, sorted organization locks, the batch lock and sorted user locks. It refreshes actor/consent/identities before the all-or-nothing transaction. Normal registration shares the exclusive barrier. Closure/deletion callbacks run synchronously in the deletion transaction and cancel exact-account deliveries plus staged drafts initiated by deleted accounts; closure also cancels every pending batch/delivery for the destination. Callback failure rolls deletion back. A database trigger permanently cancels submitted consent when its active administrator is demoted, loses access or loses platform approval; later restoration does not revive that reviewed list. An active current organization admin can refresh/resubmit an organization-origin cancelled/rejected list as a new draft; old approval cannot revive it.

## Runtime configuration

| Environment variable | Default / meaning |
| --- | --- |
| `MEMBER_IMPORT_MAX_ROWS` | `1000`, nonblank source rows |
| `MEMBER_IMPORT_MAX_BYTES` | `5242880`, compressed XLSX bytes |
| `MEMBER_IMPORT_DELIVERY_KEYS` | Secret JSON object mapping key IDs to base64-encoded **32-byte** AES keys; no configured keys by default |
| `MEMBER_IMPORT_ACTIVE_KEY_ID` | `v1`, must exist in the keyring before acceptance |
| `MEMBER_IMPORT_WORKER_ENABLED` | `true`; disable during maintenance/restore |
| `MEMBER_IMPORT_WORKER_MS` | `60000`, initial delay and processing interval |
| `APP_MAIL_ENABLED`, existing mail/from/frontend settings | Existing mail transport configuration; disabled mail leaves valid work queued |

Generate keys through the deployment secret manager or cryptographically secure tooling and inject at runtime. Never write real keys to a workbook, API request, logs, git or rehearsal output. Invalid/missing active keys fail acceptance with `IMPORT_DELIVERY_CONFIGURATION` before any account/organization insert, even if SMTP is disabled. Local test keys are public fixture values and must never be used for deployment.

The outbox stores AES-256-GCM ciphertext with a fresh 96-bit nonce, key ID, credential version and 24-hour expiry. Authenticated context binds the payload to delivery UUID, exact account ID and password version. Only the account password hash persists outside the short-lived payload. Successful delivery, expiry or cancellation wipes ciphertext. The worker stores only generic failure codes; SMTP diagnostics and passwords must never be logged. Standard single-account creation retains its existing synchronous rollback-on-mail-failure wrapper using the extracted preparation helper.

## Worker and recovery

The worker claims committed queued work with an individual claim token, then rechecks the applied batch, exact live account, open organization, approval, password version, setup requirement and expiry in a short transaction. SMTP runs **outside** database/identity locks. A second worker cannot use the same live claim. A claim abandoned for five minutes is eligible for recovery using the same credentials. SMTP transport is at least once: a crash after sending and before recording success can repeat the identical message. Configure bounded SMTP timeouts below the claim lease (existing transport uses bounded connection/read/write timeouts).

Before dispatch there is a final identity/cancellation check; deletion after that check may overtake an in-flight SMTP message. It cannot be recalled. Cancellation wins the result update and cannot be overwritten by a late worker success/failure. Changed/completed setup cancels a stale delivery without resetting anything. Expired payloads are purged even while mail is disabled; request a normal explicit administrator password reset to issue new credentials. `retry-delivery` returns only failed unexpired deliveries to `QUEUED`; it never reruns provisioning. If the required old key is unavailable, the worker records `DELIVERY_KEY_UNAVAILABLE`; restore the key and explicitly retry those failed rows.

For key rotation, deploy the old and new keys together, select the new active ID, and retain every old key while nonterminal unexpired ciphertext references it. Stop workers for coordinated restore; restore the corresponding secret versions through the secret manager along with database/file backups. Re-enable delivery only after checking approvals and exact identities. Do not repair a queue by recreating accounts, resetting credentials implicitly or matching deleted accounts by email.

Read-only queue inventory (contains no ciphertext or keys):

```sql
SELECT status, key_id, count(*), min(expires_at), max(attempts)
FROM member_import_deliveries GROUP BY status, key_id ORDER BY status, key_id;
SELECT status, origin, count(*) FROM member_import_batches GROUP BY status, origin;
```

## Disposable verification

`MemberImportMigrationTest` uses `ORGANIZATIONS_TEST_DB_URL`/`ORGANIZATIONS_TEST_DB_USER`, transaction-local random schemas and rollback. It expands representative V67→V72 retained-content fixtures with actual V73 SQL, tests empty supported expansion, history/payload constraints and failed-migration rollback. It does **not** certify the unsupported full historical empty-database Flyway chain.

`MemberImportIntegrationTest` uses `MEMBER_IMPORT_TEST_DB_URL`/`MEMBER_IMPORT_TEST_DB_USER` (empty password), Hibernate create/drop plus actual V73 and deletion guards. Use a dedicated disposable database: the suite truncates fixture tables. It exercises provisioning, real HTTP authorization, late registration/duplicate acceptance, consent loss, insert rollback, actual deletion/closure and both barrier race outcomes, encrypted delivery, crash retry, expired/changed setup and callback rollback. No SMTP is sent by these tests.

Real Playwright approval journeys use the optional `MemberImportBrowserServerTest` on port 58086, with `MEMBER_IMPORT_BROWSER=true` and a separate disposable `MEMBER_IMPORT_TEST_DB_URL`. It writes ephemeral fixture tokens to `/tmp/member-import-browser.json` (never commit them), serves for up to ten minutes, and exits when `/tmp/member-import-browser.stop` exists. Run `MEMBER_IMPORT_BROWSER=true yarn test:browser tests/browser/memberImports.spec.ts`, then create that stop file. Browser requests proxy to the real backend with the configured development origin; workbook parsing, persisted review/acceptance and receiving-admin decisions use real PostgreSQL. Normal suites explicitly skip this opt-in harness/journeys. Backend mail is disabled throughout. Remove ephemeral files and stop the disposable cluster afterwards.

## Remaining plan 07 gates

Include V73, batch/row/result snapshots, consent decisions, outbox states/expiry/key IDs and all three background-worker shutdowns in the integrated preflight and paired recovery rehearsal. Verify the supported application baseline, full retained assessment/evidence/file/audit inventories, historical fresh-schema path, paired backup/restore and deployed smoke journeys. Keep mail disabled until outbox checks pass. The independent database/file backup and deployment/application migration remain separate authorized release steps. REL-01–08 are not completed by these feature tests.
