# Account deletion and organization closure

Status: ready for implementation after [01](01-data-ownership-and-access.md), with the manager-transfer adapter from [05](05-organization-campaigns.md). Covers roadmap P4. Follows the identity/lock/revision contracts in [00](00-shared-contracts.md).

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

- [ ] **DEL-01 Preview/service contracts.** Implement impact reader, expiry/digest, immutable operation/target storage, blockers and candidate search using existing platform-admin user visibility.
- [ ] **DEL-02 Manager succession.** Integrate 05's transactional adapter, including campaigns managed by swept accounts and stale management revisions.
- [ ] **DEL-03 Deletion and closure transaction.** Implement the ordered service, snapshot preservation, reference detachment, token/session/grant invalidation and closure hook. Apply the narrow trigger change through the migration ledger.
- [ ] **DEL-04 Controller hardening.** Route every explicit delete action through the service. Keep ordinary reject separate and last-admin access/demotion protection unchanged.
- [ ] **DEL-05 UI.** Build both review variants and replacement selection; update People access-removal copy and admin list after success.
- [ ] **DEL-06 Integration/concurrency/migration tests.** Prove the cases below and supply data fixtures to 07.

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
