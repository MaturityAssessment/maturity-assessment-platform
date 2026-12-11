# Reviewed Excel member imports

Status: implemented and verified in source on 11 December 2026 after [01](01-data-ownership-and-access.md), using the closure contract from [04](04-account-deletion-and-organization-closure.md). Application-database migration/deployment remain separate plan 07 work. Covers roadmap P6. Shared identity, revisions, locks and errors follow [00](00-shared-contracts.md).

## Result and approval matrix

Both platform admins and organization admins can prepare member lists. Validate and review the whole list before provisioning. An organization-admin submission sends no email and creates no account; a platform admin must accept that exact list first.

| Origin/destination | State after platform acceptance | Organization-admin requests |
| --- | --- | --- |
| Platform admin → existing organization | New accounts platform-approved; organization access requested until receiving admin approves | Excel flags allowed; apply only through explicit receiving-admin consent |
| Platform admin → new organization | Organization and full initial roster created/activated atomically | At least one valid newly created `is_admin=true` row |
| Organization admin → own organization | Submission supplies organization consent; platform acceptance creates/activates new members | Every `is_admin=true` row is a validation error |

Platform `USER` is the account role for all imported accounts. Excel cannot grant platform curator/admin rights. Existing accounts are never modified by importing a row.

## Workbook contract

Use a `.xlsx` template with one `Members` sheet and required header columns `name`, `email`, `is_admin`. Headers are trimmed/case-normalized to those names; reject duplicate/missing required headers. Ignore wholly blank rows and preserve original row numbers in errors. Do not evaluate formulas or external workbook references; reject formula cells in imported fields.

Trim name/email, reuse existing name/email validation and normalized email uniqueness. `is_admin` accepts blank, `false`, `true`, `0`, or `1` without case sensitivity; blank is false. Reject ambiguous values instead of coercing arbitrary text. Technical defaults: maximum 1,000 nonblank rows and 5 MiB compressed upload, configurable for this importer without changing evidence-upload limits. Use POI's archive protections and validate content as well as file extension.

| Row condition | Result |
| --- | --- |
| New valid email | `CREATE`, with intended membership/admin request from matrix |
| Existing same-organization account | `SKIP_EXISTING`; show current approval/access and explain that no state/credentials/permissions change, including pending/rejected/revoked accounts |
| Existing other-organization account | Error; delete/re-register is a separate platform-admin operation, never an import transfer |
| Duplicate normalized email within workbook | Mark all conflicting row numbers as errors; require correction |
| Invalid/blank name/email or invalid boolean | Field/row error |
| Organization-admin row with `is_admin=true` | Error even if another field would make it a skipped row |
| New organization with no valid new admin row | Batch error; no organization created |
| All rows skipped | Valid preview explaining no new members; no submission/provisioning/email operation |

Existing same-org Excel flags never update permissions. Provide explicit guidance to use member management for that change. A rejected account's email remains occupied unless actually deleted through 04.

## Persistence and state

Create `member_import_batches`, normalized `member_import_rows`, and `member_import_deliveries` in logical migration E3.

Batch fields: UUID, origin (`PLATFORM_ADMIN`/`ORGANIZATION_ADMIN`), destination organization or proposed new organization name, initiator snapshot, revision, status, organization-consent actor/time, platform decision actor/time/reason, source digest, applied operation key and timestamps. Row fields include row number, normalized data, requested admin flag, action, error codes, expected existing account ID/state, and resulting new account ID snapshot. Retain decision/provisioning history without a live-user FK.

Statuses are `DRAFT`, `SUBMITTED`, `REJECTED`, `CANCELLED`, `APPLIED`. Validation is attached to the draft/revision, not a second contradictory state machine. Acceptance/provisioning commits as `APPLIED` atomically; email delivery and organization membership approval have their own states. Do not display “Email sent” merely because the batch was accepted.

`DRAFT → SUBMITTED` is organization-admin submission. Platform-originated valid drafts can be explicitly accepted directly after preview. `SUBMITTED → APPLIED|REJECTED|CANCELLED` is terminal for that reviewed revision. Correction creates a new revision/draft linked to the prior decision; old acceptance cannot apply edited data. Support cancellation before acceptance.

Organization-admin consent is valid only while that account remains an active admin of the destination. If it is removed/demoted before platform acceptance, require current organization-admin reconfirmation/resubmission; a platform admin cannot silently supply missing organization consent for that origin.

## Proposed API contract

| Route | Contract and access |
| --- | --- |
| `GET /api/v1/member-imports/template` | Authorized platform/organization admin; downloadable XLSX template |
| `POST /api/v1/member-imports` multipart | Workbook plus existing organization ID or proposed new organization name; organization admins are forced to own org and cannot create an org; returns normalized draft preview |
| `GET /api/v1/member-imports/{id}` | Initiator/current admin of destination or platform admin; row details, decisions and delivery/membership summaries |
| `POST /api/v1/member-imports/{id}/submit` | Organization admin, `{revision}`; whole-list validation required |
| `GET /api/v1/admin/member-imports?status=SUBMITTED` | Platform-admin review queue |
| `POST /api/v1/admin/member-imports/{id}/accept` | Platform admin, `{revision, operationKey}`; whole-list atomic provisioning |
| `POST /api/v1/admin/member-imports/{id}/reject` | Platform admin, `{revision, reason}`; no account/email effects |
| `POST /api/v1/member-imports/{id}/cancel` | Authorized initiator/destination admin before acceptance, `{revision}` |
| `POST /api/v1/admin/member-imports/{id}/retry-delivery` | Retry eligible failed deliveries only; no membership/account replay |

Do not expose another organization's row emails through predictable batch IDs. Source uploads are temporary; retain normalized reviewed data/digests and decision provenance needed for history, not an unrestricted public upload URL.

## Atomic acceptance and provisioning

1. Acquire exclusive identity barrier, organization locks and batch/account locks using 00. Re-read platform authority, batch revision/state and org-admin consent. Closed destination organizations fail without effects.
2. Revalidate every normalized identity and expected row action. A user registered since preview can change `CREATE` to a conflict/skip; return `409 IMPORT_STALE` with a refreshed diff for review rather than silently changing the approved list. Normal registration/import races serialize at the identity barrier.
3. Validate all rows, new-org normalized-name availability and initial-admin requirement before inserting anything. No partial accept or row-by-row rollback workaround.
4. Create new accounts through a reusable provisioning service with platform approval, fixed organization, informative defaults, normal required password/profile setup and organization states from the matrix. New-org initial admins become active admins together with the roster; existing-org requested admin privileges remain a pending request, not active user authority.
5. Bind outstanding identity-safe invitations only to the new account's immutable ID through the established registration binding rules. Never reactivate an existing account or claim closed old-account invitations by email.
6. Prepare new-account setup delivery records, record applied row IDs and decision provenance, mark the batch applied and commit. Operation-key replay returns the same row/result identities after authorization; it never creates another account or issues new credentials.

Provide a pending-import/admin-request field in organization member DTOs for platform-originated additions. Receiving admins explicitly approve access and requested administrator privilege through normal member management; do not make a request flag itself authorize the user. Organization-admin-originated accepted lists need no second organization approval.

## Email delivery contract

Extract credential preparation from the current immediate-SMTP `AccountProvisioningService.issueWelcomeCredentials` path. A submitted/rejected/cancelled batch cannot invoke it. Prepare setup credentials only for new accounts of an accepted transaction; persist a durable delivery event after approval, not an in-memory-only callback.

To retain the current temporary-password flow without regenerating credentials on every mail retry, store only a short-lived encrypted delivery payload, its credential version and expiry. Keep the password hash on the account; keep the delivery encryption key in runtime secret configuration, never the workbook, API, logs or repository. Delete the encrypted payload after successful delivery/expiry/cancellation. Document key availability for queued deliveries and key rotation in the release runbook.

The worker claims a delivery, rechecks applied batch/account/organization/credential version, sends outside database/identity locks, then records success/failure. Retry the same valid payload; if the user has completed setup or credentials changed, cancel the stale delivery instead of resetting their password. Expired setup uses an explicit resend/reset operation, not a hidden replay of account creation. A crash can cause duplicate delivery of the same setup message; no claim of exactly-once SMTP delivery is made.

When mail is disabled, leave accepted deliveries queued and display that state accurately. Missing delivery-key configuration must fail acceptance before any account creation with a coded service-configuration error; it must not create undeliverable plaintext payloads. Queue processing resumes only with valid key/mail configuration.

Closure/deletion cancels pending deliveries and invalidates their payloads through 04's hook. A message already dispatched cannot be recalled. Single-account provisioning can retain its current wrapper while sharing extracted validation/preparation helpers; this project does not replace authentication with a new token system.

## Ordered work packages and source

- [x] **IMP-01 Parser/template.** Implement member-specific parsing/limits/validation and deterministic row preview; reuse POI dependencies, not maturity-model workbook semantics.
- [x] **IMP-02 Batch storage/APIs.** Draft/submission/review visibility, revisions, consent, row actions, rejection/cancellation and state fixtures.
- [x] **IMP-03 Acceptance service.** Atomic account creation, new-org roster/admin invariant, existing-org approval requests and conflict revalidation. Integrate `AccountIdentityLock` and 01 attribution rules.
- [x] **IMP-04 Delivery.** Extract credential preparation, add durable encrypted delivery/retries/expiry, closure cancellation and runtime configuration documentation.
- [x] **IMP-05 Organization UI.** Template/upload/preview/submit/status and platform-originated member/admin-request acceptance.
- [x] **IMP-06 Platform UI.** Existing/new destination choice, own upload/preview/accept, submitted-list queue, complete review/reject and delivery results.
- [x] **IMP-07 Integration evidence.** Parser/security/approval/race/delivery tests and E3 migration fixtures for 07.

Existing sources: [AdminUserService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AdminUserService.java), [AccountProvisioningService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountProvisioningService.java), `PasswordService`, `PasswordEmailService`, organization service/contracts, [Admin Users](../../../frontend/src/app/admin/users/page.tsx), [Organization People](../../../frontend/src/app/organization/people/page.tsx) and `frontend/src/api/organizations.ts`.

IMP-01/02/UI fixture work can proceed independently. Acceptance and delivery integrate only after the fixed approval/closure contracts are available.

## Frontend design and tests

Organization People: “Import members” → template/upload → normalized row preview → validation correction → “Submit for platform approval” → pending/rejected/applied status. Hide new-org and admin-grant controls for this origin; explain `is_admin=true` errors rather than silently stripping the value.

Admin Users: choose existing/create organization before upload; preview row actions and requested admin privileges; accept the complete list. A separate submitted-list tab shows organization/initiator/date/new/skip/error counts. Review displays all rows with new-member/admin flags and platform accept/reject actions. Show existing-org memberships awaiting org approval separately from delivery success.

Preserve upload errors and source row numbers; prevent submit with any errors; keep the normalized preview after network errors. Replaced/stale data needs refreshed review. On narrow screens use row detail cards or a usable horizontal table with visible actions. Localize field/row/server errors and focus the first error summary.

Extend admin provisioning/security, organization integration, account identity and frontend admin/organization/i18n tests. Add parser and batch service tests with minimal real workbook fixtures, plus both browser approval journeys.

Test blank/missing/formula/oversized/malformed workbooks; boolean defaults; duplicates/cross-org identities; unchanged same-org pending/rejected users; disallowed org-admin nominations; no valid new-org admin; failure halfway through inserts; registration during review; double acceptance; consent lost; organization closed; outbox crash/failure/expiry; password changed before retry; approved existing-org import without org consent; absence of email before platform acceptance.

Complete when the three approval paths, whole-list atomicity, fixed affiliation, existing-account skips and post-approval delivery are enforced by the service and visible accurately in both interfaces.


## Plan 04 cancellation handoff (11 December 2026)

Implement both `OrganizationClosureParticipant` callbacks: `deleteAccounts(Set<Long>,UUID)` cancels exact-account deliveries/provisioning for every reviewed deletion, while `closeOrganization(long,Set<Long>,UUID)` also cancels all pending batches/provisioning/delivery for a closed host, including staged future accounts. They run in the deletion transaction under the exclusive identity barrier and must perform database changes only. Callback failure rolls the entire deletion back. Approval/provisioning must take the same barrier and recheck `closed_at`; after-commit delivery must verify exact identities and cancellation. The callback contract/rollback is verified by 04; real import approval/delivery races remain this plan's work because its storage/worker does not yet exist. See the [operations handoff](../../../backend/docs/operations/account-deletion-and-organization-closure.md#import-cancellation-contract-for-plan-06).


## Verified implementation and handoff — 11 December 2026

Prerequisites were verified against the current source: plans 01–05, fixed required affiliation, safe invitation/account identities, the shared identity barrier, explicit organization consent and both `OrganizationClosureParticipant` callbacks were present. The migration head was V72; this plan adds **V73 `reviewed_member_imports`**, logical E3. No historical migration was edited, application database migrated or application deployed. The agreed roadmap/product rules remain unchanged.

**IMP-01–07 are verified implementation work.** The source includes strict POI template/parsing/limits; complete normalized previews with original row numbers and all conflicting duplicates; immutable batch/row history and linked correction drafts; current-authority/revision/consent checks; atomic acceptance and actor/target/revision-bound operation replay; fixed `USER` roles and invitation binding; explicit receiving-admin member/admin-request consent; encrypted durable setup delivery; retry/expiry/crash recovery; both transactional deletion/closure cancellations; English/Portuguese Organization People and Admin Users workflows. Dual-role platform/organization administrators can explicitly choose the organization-origin workflow from Organization People. Existing accounts are always skips and never receive changed credentials/permissions from an import.

### Backend and disposable migration evidence

The integrated selected suite passed from a clean build with the organization/shared/migration/password/import environment contracts configured:

```sh
./mvnw -q clean '-Dtest=*Test,!MaturityAssessmentApplicationTests,!CampaignPersistenceIntegrationTest,!MaturityModelActivationPersistenceIntegrationTest' -Dapp.member-imports.worker-ms=3600000 test
```

**802 checks: 766 passed, 36 explicitly skipped, zero failures/errors.** This includes 21 `MemberImportIntegrationTest`, four `MemberWorkbookParserTest`, one `DeliveryCipherTest` and two `MemberImportMigrationTest` cases. The final clean run includes the single-account provisioning regression and permanent consent invalidation after demotion/restoration. A prior focused stream-resource cleanup rerun passed 28/28. The optional real HTTP browser harness passed separately below. The new read-only import preflight fragment also passed on disposable databases both with and without V73 tables; the full integrated preflight remains a plan 07 gate. An initial incremental regression run failed because pre-existing generated enum-switch classes were missing from `target/classes`; a clean compilation restored them and the integrated run passed without changing unrelated source.

Disposable PostgreSQL 18 ran from `/tmp/member-import-pg`, localhost port 55486. Separate databases were `member_import_service`, `member_import_organizations`, `member_import_regression`, `member_import_migrations`, `member_import_password` and `member_import_browser`. Environment contracts were `MEMBER_IMPORT_TEST_DB_URL`/`MEMBER_IMPORT_TEST_DB_USER`, `ORGANIZATIONS_TEST_DB_URL`/`ORGANIZATIONS_TEST_DB_USER`, `SHARED_TEST_DB_URL`/`SHARED_TEST_DB_USER`, `SHARED_MIGRATION_DB_URL` and `PASSWORD_TEST_DB_URL`/`PASSWORD_TEST_DB_USER`. No application data or actual SMTP delivery was used.

V73 SQL tests cover representative populated V67→V72 expansion with retained IDs/content/digests, empty supported expansion, failed-migration transactional rollback, immutable reviewed rows/terminal decisions, actor/result identity surviving deletion and terminal ciphertext constraints. These fixtures do not certify the full historical empty-database Flyway path. Service/HTTP tests cover all three approval paths, no effects before acceptance, invalid admin nominations and every duplicate row, unchanged same-org pending/rejected/revoked accounts, cross-org concealment, no-new-admin/no-new-members, failure during the second insertion, late registration/stale diff, concurrent double acceptance and changed-key-body replay, consent loss/current-admin resubmission, demotion/restoration never reviving old consent, rejection/cancellation, missing-key pre-insert failure, dual roles, disabled-mail queuing, same-payload retry with SMTP outside identity locks, abandoned claims, expiry/password-version changes, actual deletion/email reuse, both acceptance/closure barrier outcomes and callback failure rolling back deletion.

The **36 skips** are the 35 separately configured opt-in cases from earlier plans: `AssessmentAuditIntegrationTest` (9), `MaturityModelExcelPersistenceIntegrationTest` (2), `BranchingPersistenceIntegrationTest` (3), `ElementIdentityMigrationTest` (1), `NamedEvidenceRequirementsMigrationTest` (1), `EvidenceQuestionReferencesIntegrationTest` (6), `TargetProfilesPersistenceIntegrationTest` (4), `EvidenceQuestionReferencesMigrationTest` (1), `GatingPersistenceIntegrationTest` (1), `PracticeEvidenceMigrationTest` (6), `EvidenceLifecycleMigrationTest` (1); plus the browser harness (1), which was subsequently run explicitly. The same three legacy application-schema suites remain excluded: `MaturityAssessmentApplicationTests` (1), `CampaignPersistenceIntegrationTest` (18), `MaturityModelActivationPersistenceIntegrationTest` (2). They were not pointed at an application database.

### Frontend and real browser evidence

`yarn check:messages`, `yarn typecheck`, `yarn test` (**88 unit files**, zero failures/skips), and production `yarn build` passed. The integrated Chromium selection passed **44/44 journeys** across assessment workspace, organization creation, collaboration, deletion, restricted browsing, campaigns and member imports.

Eight new import journeys used **real backend HTTP and disposable PostgreSQL**, including actual XLSX parsing/persistence, organization submission → platform whole-list review → applied active membership, platform existing-org import → explicit receiving-admin administrator consent, invalid new-org roster → linked corrected workbook → atomic active new-org roster, row-error focus/source numbers → correction → submission → cancellation, and demotion → restoration → permanently cancelled old consent → fresh linked submission. They run in English at 1440px and Portuguese at 375px. They use the optional `MemberImportBrowserServerTest` harness with `MEMBER_IMPORT_BROWSER=true`; other regression journeys retain their established stateful API fixtures. An initial proxy Origin mismatch was corrected in the test transport before these successful runs. Mail stayed disabled and accurately displayed queued/unqueued status. The 375px applied-import view was inspected from `/tmp/member-import-mobile.png`; the table scrolls within its region, actions remain outside it, and the page has no horizontal overflow. No separate Storybook build, unrelated model-editor browser suite, real SMTP provider or deployed production smoke was run.

### Migration versions, remaining gaps and next-plan handoff

- **V73** follows V68–V72 and contains only E3 schema/provenance/history/queue changes. Staging cannot dispatch email or provision accounts. Account references in history survive actual deletion. Neither deployment nor application migration was performed.
- No plan 06 feature gap remains from this evidence. Full historical fresh-schema validation, integrated retained-content/file inventory, paired database/evidence backup-and-restore, deployment secrets and deployed smoke remain **plan 07** gates; REL-01–08 remain unchecked.
- **Plan 07:** include V68–V73, normalized batch/row/result identities, decision/consent journals, outbox states/expiry/key IDs, and `ImportDeliveryWorker` shutdown/resume alongside both campaign workers. Provision the runtime AES keyring before allowing acceptance, keep old queued-payload keys during rotation/restore, and leave mail disabled until approval/outbox checks pass. Never replay account creation to repair delivery; expired setup uses explicit normal password reset. Closure/deletion cancellation is now implemented and exercised under actual import races.

See the [API reference](../../../backend/docs/api/reference/member-imports.md), [operations/key-rotation runbook](../../../backend/docs/operations/member-imports.md), updated [schema](../../../DATABASE_SCHEMA.md), [product features](../../../CORE_FEATURES.md) and [migration ledger](07-migration-and-release.md).
