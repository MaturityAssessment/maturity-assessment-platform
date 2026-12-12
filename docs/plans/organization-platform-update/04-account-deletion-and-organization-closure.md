# Account deletion and organization closure

Status: implemented in source on 11 December 2026; current-schema and downstream 05/06 integration checks verified; see [07’s integrated evidence](07-migration-and-release.md#executed-release-readiness-evidence--11-december-2026). [01](01-data-ownership-and-access.md)–[03](03-module-collaboration.md) prerequisites are present; the narrow manager-transfer adapter for [05](05-organization-campaigns.md) is supplied here. Application migration/deployment remain separate. Covers roadmap P4. Follows the identity/lock/revision contracts in [00](00-shared-contracts.md).

## Result

Organization admins keep access removal/restoration, with fixed account affiliation. Platform admins can explicitly delete accounts and free their emails without erasing organization assessments or transferring historical identity. Deleting the final active organization admin requires reviewed closure of that organization and deletion of all its remaining accounts, across approved/pending/rejected states.

Ordinary registration rejection is still a retained decision with a reserved email. Use the existing reject action for that behavior. Do not silently interpret an explicit permanent-deletion request as registration rejection, or a rejection as permanent deletion.

## Existing source and changes

| Source | Required change |
| --- | --- |
| [AdminController](../../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/controllers/AdminController.java) | Remove orchestration that deletes assessments by `user_id`; delegate explicit deletion to a new service. Preserve separate approve/reject actions. |
| [OrganizationService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/organizations/OrganizationService.java) | Keep last-active-admin demotion/revocation protection. Add closure preview/recheck support; do not make ordinary revoke close an organization. |
| [AccountIdentityLock](../../../backend/src/main/java/com/master_thesis/maturity_assessment/auth/services/AccountIdentityLock.java) | Use exclusive identity barrier across deletion and related invitation closure. |
| V66 rejected-account/recipient triggers | Permit narrowly authorized actual deletion while preserving normal rejection and immutable old invitation recipient IDs. |
| [Admin Users](../../../frontend/src/app/admin/users/page.tsx) | Impact review, replacement campaign managers, normal delete versus organization closure confirmation, stale-preview handling. |
| Organization People/MemberPanel | Retain access controls and accurate explanation; never expose platform account deletion to organization admins. |

Introduce `AccountDeletionService` and a private operation repository. Do not hide this multi-entity transaction inside controller callbacks or JPA cascading removal.

## Proposed API contract

`POST /api/v1/admin/users/{id}/deletion-preview` returns a persisted, actor-bound preview valid for 10 minutes:

```ts
type DeletionPreview = {
  previewId: string;
  expiresAt: string;
  impactDigest: string;
  target: { userId: number; name: string; email: string };
  closesOrganization: boolean;
  organization: { id: number; name: string };
  accountsToDelete: { userId: number; name: string; email: string; approval: string }[];
  retained: { assessments: number; evidence: number; campaignResults: number };
  campaignsRequiringReplacement: { campaignId: number; name: string; currentManagerId: number }[];
  blockers: { code: string; messageKey: string }[];
};
```

`POST /api/v1/admin/users/{id}/delete` takes `{previewId, impactDigest, confirmOrganizationClosure, replacements:[{campaignId, managerUserId}], operationKey}` and returns operation ID, deleted-account count and whether the organization closed. Only current platform admins may preview/execute. Keep the existing self-deletion safeguard; validate it against the complete closure set, not just the named target.

The legacy `DELETE /admin/users/{id}` must require the same reviewed operation or return `409 DELETION_PREVIEW_REQUIRED` after cutover. It cannot retain a creator-assessment cascade as an alternate route. Reject and permanent delete have distinct UI actions and endpoints.

## Impact and replacement rules

Count active admins using approved accounts with active organization access and administrator privilege. Under the organization lock, deleting the last such admin computes the full organization account set. A changed admin/member/account/campaign set invalidates the preview; return `409 DELETION_PREVIEW_STALE` with no partial mutation.

Validate each replacement account exists, is approved, has completed the required setup, has active access in a nonclosed organization, satisfies existing campaign-management eligibility, and is outside the deletion set. Include campaigns managed by every swept account, including finalized campaigns and legacy archives. Preserve original creator attribution while transferring current management.

Missing/ineligible replacements block execution and are shown per campaign. Replacement choice must not grant the old or new manager automatic access to another organization's assessment content.

Use a digest of reviewed account IDs, organization/admin authority, managed campaign IDs and their management revisions, plus retained-data counts. Recompute under locks before execution. Routine unrelated saved work can make a preview stale; the user reviews refreshed counts instead of confirming an outdated impact.

## Transaction sequence

1. Authenticate current platform authority and acquire 00's exclusive identity barrier.
2. Lock the target organization and all replacement organizations in sorted order, then affected campaigns/assignments/assessments/users/sessions in the shared hierarchy. Lock the preview/operation consistently before consuming it; use a stable operation lock order across retries.
3. Recompute target set, last-admin status, digest, self-deletion blockers and replacement eligibility. A missing target after a committed replay returns the stored successful outcome to the original authorized operation, not a second deletion.
4. Transfer campaign managers through 05's adapter. Append manager-change audit snapshots with the acting platform admin.
5. Revoke tokens; close sessions correctly; remove live module assignments. Revoke pending and accepted personal collaboration grants to deleted IDs, close pending membership invitations, and close unbound invitations addressed to each deleted email. Keep known recipient/acceptor historical IDs intact. Suppress queued deliveries for deleted accounts and closed-host invitations.
6. Preserve creator/uploader/acceptor snapshots, detach nullable live attribution references, and retain every assessment, evidence item, score, feedback and audit event. Explicitly ensure there is no `assessmentRepository.deleteAll(userAssessments)` behavior.
7. For closure, set organization closure fields, cancel pending import submissions/provisioning/delivery through 06's hook, and deny host content through the common availability policy. Keep campaign inclusion and final/archived summaries unchanged.
8. Delete the reviewed accounts, including all remaining approval states for closure. Record the immutable deletion operation and commit. Email reservation ends only when actual deletion commits.

No email, network call, or file deletion occurs inside this transaction. Retained evidence files are not cleanup candidates merely because their uploader/account/organization was deleted.

## Narrow database authorization for retained rejected rows

Add deletion operation/target records containing actor snapshot, reviewed target IDs, status, digest and execution metadata. Preserve those records without live-user FKs.

Amend the rejected-account trigger in a new migration to allow `DELETE` only for an executing, explicitly authorized operation containing that account ID. The service sets a transaction-local operation marker after validation; the trigger verifies the persisted executing operation/target. Do not globally disable triggers or permit ordinary email edits/rejection updates to release reserved identities.

Invitation recipient IDs remain historical scalar IDs with immutable-binding checks from 01. Removing a user FK must not make an old invitation unbound/claimable. Reusing the email produces a different user ID and cannot satisfy the old invitation identity.

## Work packages

- [x] **DEL-01 Preview/service contracts.** Implement impact reader, expiry/digest, immutable operation/target storage, blockers and candidate search using existing platform-admin user visibility.
- [x] **DEL-02 Manager succession.** Integrate 05's transactional adapter, including campaigns managed by swept accounts and stale management revisions.
- [x] **DEL-03 Deletion and closure transaction.** Implement the ordered service, snapshot preservation, reference detachment, token/session/grant invalidation and closure hook. Apply the narrow trigger change through the migration ledger.
- [x] **DEL-04 Controller hardening.** Route every explicit delete action through the service. Keep ordinary reject separate and last-admin access/demotion protection unchanged.
- [x] **DEL-05 UI.** Build both review variants and replacement selection; update People access-removal copy and admin list after success.
- [x] **DEL-06 Integration/concurrency/migration tests.** Current-schema checks below and the later [07 integrated run](07-migration-and-release.md#executed-release-readiness-evidence--11-december-2026) pass, including 05 finalized/archive retention/manager succession and 06 actual import/closure/delivery races and callback rollback. Actual deployment/recovery gates remain in 07.

Preview and UI can use fixtures before DEL-03. Actual deletion cannot be enabled before 01 safe references and 05 succession are integrated.

## Design and page states

Normal deletion review shows target identity, organization, retained-work explanation, required replacement managers and the permanent-delete action. Organization closure review additionally lists the other accounts/emails to delete and states that included campaign results remain available. Require an explicit closure checkbox and display the organization name beside the final action. There is one final execution action, not an unexplained extra permission prompt.

Keep destructive action disabled for blockers or missing replacements. Do not preselect a replacement manager. On stale/expired preview, refresh impact and require a new explicit review; preserve eligible selections but do not automatically execute. On success, close the modal, refresh lists/counts and show deleted-account/closure outcome. On transaction failure, report that deletion did not complete and retain the review state.

Provide searchable replacement selectors, accessible target lists, keyboard focus management and responsive layouts. English/Portuguese wording must distinguish access removal, registration rejection, account deletion and organization closure.

## Verification and completion

Extend admin controller security, account identity/rejection, organization integration/migration and shared-assessment integration tests. Add focused deletion-service and browser coverage.

Required fixtures: deleted assessment creator; deleted evidence uploader; accepted personal/organization invitations; campaign acceptor and manager; rejected/pending members swept during closure; model creator; removed external collaborator; multiple active admins; platform admin inside the closure set; replacement inside deletion set; unavailable replacement; stale preview; same-email new account.

Required races: delete versus registration/invitation issuance/save; two admin deletes; revoke/demote versus delete; new member or campaign management transfer after preview; repeated commit key; closure versus import approval/delivery. Verify all-or-nothing outcomes, retained files/results and old-token/old-link denial.

Complete when only platform admins can delete through a current review, every swept account email is released, no historical content/identity is transferred or erased, managers are replaced, and org closure leaves included campaign results readable through authorized summary routes.


## Verified implementation and handoff — 11 December 2026

### Prerequisites and implementation

Verified the agreed roadmap, execution index, shared contract, release ledger, current reference inventory and V68–V70 code/migrations before enabling reviewed deletion. No product rule changed. Plan 05's complete workstream is pending; its required transactional manager adapter was implemented as the bounded prerequisite here. No import tables/worker exist; both transactional cancellation callbacks are available for 06.

`AccountDeletionService` and its private operation repository implement actor-bound ten-minute previews, complete closure account sets, retained counts, self-sweep blockers, eligible manager search, locked digest rechecks and immutable replay outcomes. The controller delegates explicit reviewed POSTs and retires legacy DELETE with `409 DELETION_PREVIEW_REQUIRED` for all states; reject remains separate. `CampaignManagerTransfer` handles all modes/deadlines, preserves original creator snapshots and records acting/old/new manager attribution. V71 adds management/roster revision fencing, deletion journals and narrowly authorized rejected-row deletion without changing historical migrations.

Deletion closes leases/revisions, tokens, assignments, personal grants, pending membership/unbound invitations, detaches nullable live attribution and deletes exactly the reviewed accounts. Accepted organization grants keep historical acceptors unless closure affects their organization/host; accepted campaign inclusion is preserved. Closure sets V68 metadata, invokes database-only cancellation hooks and denies ordinary retained content through the common policy. Model mutation/author writers participate in the identity barrier and revalidate stale principals. After-commit invitation workers check exact request/recipient identity. No mail/network/file deletion occurs in the deletion transaction.

Admin Users supplies normal/closure reviews, searchable unselected campaign successors, full accessible account lists, retained-work copy, explicit closure consent, blockers, per-campaign errors, expiry/stale refresh with eligible selections retained, retry-safe keys and refreshed counts/results. Pending/rejected account rows expose permanent deletion separately from rejection. People explains access removal versus permanent platform-admin deletion. Campaign results mark closed organizations. English/Portuguese and narrow/focus behavior are covered.

### Executed verification

PostgreSQL **18.7**, UTF-8 / `C`, isolated `/tmp/account-deletion-pg` server at `127.0.0.1:55474`. Disposable databases: `deletion_service`, `deletion_migration`, `deletion_shared_migrations`, `deletion_password`. Migration fixtures create private rollback-isolated schemas; runtime suites create/drop schema only in these disposable databases. No application database, deployed service or real email delivery was used. The disposable PostgreSQL server was stopped after verification.

From `backend/`, with explicit disposable `SHARED_TEST_DB_URL`, `ORGANIZATIONS_TEST_DB_URL`, `SHARED_MIGRATION_DB_URL`, `PASSWORD_TEST_DB_URL`, their user settings and `SPRING_DATASOURCE_*` overrides:

```sh
./mvnw -q '-Dtest=*Test,!MaturityAssessmentApplicationTests,!CampaignPersistenceIntegrationTest,!MaturityModelActivationPersistenceIntegrationTest' test
```

**761 selected: 726 passed, 35 skipped, zero failures/errors.** Includes **18** `AccountDeletionIntegrationTest` cases and **3** `AccountDeletionMigrationTest` cases, plus existing organization/shared/password/campaign/migration/model/security regressions. Final controller-cleanup verification separately passed all **34** deletion/migration/admin/password security checks with zero skips/failures/errors. Earlier runs exposed legacy tests expecting DELETE to reject a registration and missing security mocks; these were updated to the new reviewed contract and rerun successfully.

Migration coverage rehearses representative populated V67 → V68 → V69 → V70 → V71 and supported empty expansion. It compares retained assessment/answer/review/score/evidence-path/audit content, tests unauthorized/preview-only/wrong-transaction rejected deletion, authorized exact-target deletion and email release, immutable history/recipient binding, campaign revision, and rollback after an injected post-expansion SQL failure followed by retry. Historical V43 reset is not replayed.

Runtime coverage proves creator/uploader/model/contributor/acceptor history, physical evidence-byte retention, accepted organization/personal grants, pending/rejected sweeps and standalone deletion, current platform authority and actor binding, full-set self protection, invalid/inside-set successors, legacy/expired manager succession, membership/roster/saved-work staleness, expiry, retry-key conflicts/replays, two concurrent deletes, atomic rollback after manager transfer, last-admin revoke/demotion protection, old bearer/lease denial and fresh-ID email registration. Barrier races cover deletion versus save, registration, invitation issuance, demotion and authenticated model mutation; queued delivery checks cover deletion/email reuse/host closure. Cancellation callback participation/rollback is verified with a test participant.

From `frontend/`:

```sh
yarn check:messages
yarn typecheck
yarn test
yarn test:browser accountDeletion.spec.ts moduleCollaboration.spec.ts assessmentWorkspace.spec.ts organizationAssessmentWorkflow.spec.ts organizationBrowsing.spec.ts guidedTourOptOut.spec.ts
yarn build
```

**Passed:** message key/ICU parity, TypeScript, **87 reported unit-test files**, **34 Chromium journeys** and production build. Six new deletion journeys cover English/Portuguese at desktop/375px, successors/explicit consent, fresh review after stale response, retained eligible selections, pending/rejected actions, blockers, same-body/key network retry and cancel focus return. Browser tests run the actual Next application with mocked HTTP; PostgreSQL service/HTTP/race tests independently verify server behavior. Final dialog loading cleanup passed those six journeys again and the production build with no new lint warning. The initial browser selector expected a button instead of the existing tab; it was corrected. A hook-dependency lint warning was fixed before final build.

### Skips and remaining release work

The **35 opt-in skips** are `AssessmentAuditIntegrationTest` (9), `MaturityModelExcelPersistenceIntegrationTest` (2), `BranchingPersistenceIntegrationTest` (3), `ElementIdentityMigrationTest` (1), `NamedEvidenceRequirementsMigrationTest` (1), `EvidenceQuestionReferencesIntegrationTest` (6), `TargetProfilesPersistenceIntegrationTest` (4), `EvidenceQuestionReferencesMigrationTest` (1), `GatingPersistenceIntegrationTest` (1), `PracticeEvidenceMigrationTest` (6), `EvidenceLifecycleMigrationTest` (1). Their separate environment contracts were not configured. Three older default-application-schema suites were explicitly excluded: `MaturityAssessmentApplicationTests` (1), `CampaignPersistenceIntegrationTest` (18), `MaturityModelActivationPersistenceIntegrationTest` (2). No separate Storybook bundle or unrelated model-editor browser suites were run.

No known plan-04 implementation gap remains within the current schema. DEL-06 remains unchecked for its unperformed downstream integration cases; the verified portions above are complete. **05** must test succession against its actual finalized/archive representation when added, reusing the adapter/revision. **06** must implement the provided cancellation callbacks against real batch/delivery storage and add closure-versus-import approval/delivery races. Hook simulation is not evidence that import functionality exists. Full historical fresh-schema replay, actual-data preflight/content/file inventories, paired DB/file backup restore, complete 05–06 integration and release/recovery remain unperformed under **07**. REL-01–08 remain unchecked. Source readiness does not establish old-client/new-schema compatibility.

### Next-plan handoff

**05:** Reuse `CampaignManagerTransfer`, `campaigns.management_revision`, immutable `original_creator_*`, `campaign_manager_changes`, and `organizationClosed` result labels. Preserve accepted included results after closure; integrate finalized/archive/report-scope facts into the same availability policy. Do not duplicate revision/manager storage or rebind acceptors by email.

**06:** Implement both `OrganizationClosureParticipant.deleteAccounts` and `.closeOrganization` in the same transaction, cancel all affected pending provisioning/submissions/deliveries and recheck closure under the exclusive identity barrier during approval. Bind deliveries to exact current identity; cancellation failure must roll back deletion. See the [operations handoff](../../../backend/docs/operations/account-deletion-and-organization-closure.md).

**07:** V71 is 04's E1 portion. Apply it only after V68–V70 during the coordinated migration, preserve all content/file inventories and test the paired recovery procedure. No application-database migration or deployment occurred.

### Integrated verification follow-up — plan 07

The later integrated release-readiness run closes the downstream DEL-06 dependency noted in this historical handoff: `OrganizationCampaignIntegrationTest` (14), `OrganizationCampaignMigrationTest` (2) and `MemberImportIntegrationTest` (21) passed with their actual final/archive/import storage, alongside all 18 deletion integration cases. Plan 07 records the combined migration/failure/recovery checks and the remaining actual-data/deployment gates; no application operation was executed.
