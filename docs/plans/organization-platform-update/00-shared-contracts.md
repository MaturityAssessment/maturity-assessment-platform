# Shared contracts for the organization platform update

Status: implementation contract. Covers roadmap P0 and the interfaces shared by P1–P7. Product rules come from the [agreed roadmap](../organization-owned-assessments-and-member-provisioning.md).

## Identity and ownership invariants

1. `users.organization_id` stays required and immutable. No transfer or organization-free account flow is introduced.
2. `assessments.assessed_organization_id` is the authoritative owner. A nullable live creator relation and immutable creator snapshots are attribution only.
3. Authorization uses the current account ID, current approval/access, organization status, accepted grants, campaign availability, and module mode. Never infer authority from a name, email, creator snapshot, or historical contribution.
4. Account IDs are never reused. Actual deletion frees the account email; a subsequent registration gets a new ID and approvals. Historical recipient IDs remain bound to the old identity even after their login row is removed.
5. Ordinary registration rejection retains identity/email. Explicit account deletion and the confirmed organization-closure operation are separate from rejection. Closure covers all remaining account states.
6. Only platform admins delete accounts. Demoting/revoking the last active organization admin remains blocked. Only confirmed deletion of that admin closes the organization and deletes its remaining accounts.

## Permission matrix

All rows assume completed required password/profile setup. Platform approval and own-organization access are independent prerequisites.

| Viewer | Browse permitted models/account | Read host assessment | Edit open modules | Edit strict modules | Manage/submit host work | Delete accounts |
| --- | --- | --- | --- | --- | --- | --- |
| Platform-approved, organization access requested/denied/revoked | Yes | No | No | No | No | No through this restricted account state |
| Active host organization member | Yes | Yes | Yes | Assigned modules only | No | No |
| Active host organization admin | Yes | Yes | Yes | Assigned modules only | Yes, in permitted lifecycle states | No unless separately platform admin |
| Active external person with accepted assessment grant | Yes | Granted assessment | Yes | Assigned modules only | No | No |
| Active member covered by an accepted external organization grant | Yes | Granted assessment | Yes | Assigned modules only | No | No |
| Campaign manager with no independent assessment grant | Yes | Campaign summaries only | No | No | Campaign roster/settings only | No unless separately platform admin |
| Active evaluator through existing reviewer authority | Yes | Existing review scope | No through evaluator authority | No through evaluator authority | Evaluation only | No unless separately platform admin |

An actor can hold several roles; compute capabilities without converting review authority into respondent editing. A removed/reinvitation-pending campaign assessment denies assessment content access through every grant, including reviewer routes. Authorized campaign managers can still see administrative retention/status summaries. Legacy archives and finalized assessments are read-only; active grants can permit reading. Closed host organizations deny ordinary assessment content access, while their included results remain visible through authorized campaign summaries.

## Canonical response contract

Extend the existing assessment response rather than introducing a second assessment identity:

```ts
type AssessmentAvailability =
  | "AVAILABLE" | "CAMPAIGN_REMOVED" | "CAMPAIGN_REACCEPTANCE_REQUIRED"
  | "CAMPAIGN_FINALIZED" | "LEGACY_ARCHIVE" | "ORGANIZATION_CLOSED";

type AssessmentPermissions = {
  canRead: boolean;
  canManage: boolean;
  canSubmit: boolean;
  canEditResponses: boolean; // Some module is eligible; a lease is still required.
  canEditAllModules: boolean;
  assignedModuleIds: number[]; // Strict mode only, never a read grant.
  canDelete: false; // No replacement organization-assessment deletion feature in this update.
};
```

Also return `moduleAssignmentsEnabled`, `collaborationRevision`, `availability`, stable assessed-organization ID/name, and a `creator` snapshot with `userId`, `name`, and `accountDeleted`. Preserve metadata/practice revision fields. `canRead` is viewer-specific; unauthorized detail endpoints still return an error rather than a full DTO with `canRead=false`. Administrative campaign summaries can expose availability without exposing content.

When assignments are off, `canEditAllModules=true` for eligible respondents and `assignedModuleIds=[]`. When on, `canEditAllModules=false` and the explicit IDs control eligibility. A common frontend `canEditModule` helper is the only module-eligibility calculation. Server checks remain authoritative.

Continue existing assessment lifecycle values and scoring/profile snapshots. Do not invent a new assessment status for campaign removal, account deletion, or finalization. Availability is derived separately; preserve every underlying lifecycle state.

Apply all denial/write restrictions even when several conditions overlap. For the single display value, use precedence `ORGANIZATION_CLOSED`, `CAMPAIGN_REMOVED`, `CAMPAIGN_REACCEPTANCE_REQUIRED`, `LEGACY_ARCHIVE`, `CAMPAIGN_FINALIZED`, then `AVAILABLE`. An archive/finalized label never overrides a closed/removed content denial.

## Revisions and repeat requests

Use the existing metadata revision for metadata changes. Add a collaboration revision for assignment mode, assignments and access-affecting grant changes. Campaigns get a management revision for roster/deadline/profile/finalization changes. Import batches get their own revision; deletion/cleanup previews bind to a reviewed impact digest.

Mutations require the expected revision. A stale mutation changes nothing and returns `409` with a stable error code. Repeating an already committed action with its original operation key returns the recorded outcome; it does not apply the old request to a later state. In particular, an old campaign acceptance cannot accept a newer invitation round.

Use server-generated operation IDs for destructive previews and a client-generated UUID `operationKey` for import approval and assessment creation retries. Bind keys to actor, route, target, request digest, and result. A reused key with a different body returns `409 OPERATION_KEY_CONFLICT`. Do not store credentials or practice lease tokens in these records.

## Transaction and lock protocol

Extend the current `AccountIdentityLock` convention rather than adding unrelated locking schemes. The implementation must apply this protocol to all affected writers, including compatibility routes:

1. Acquire the identity barrier first. Account creation/deletion and import provisioning use the exclusive barrier. Invitation/access/content and existing-account profile/password/approval/role/email/settings/token writers acquire its shared form. Bulk email and file deletion occur after commit outside the barrier. A writer must not recreate a deleted user through a stale entity merge.
2. Acquire involved organization rows in ascending ID order, using shared row locks for normal assessment writes and exclusive locks for membership/closure changes.
3. Acquire campaign rows, assignment rows, and assessment rows in that order, each collection sorted by ID. Normal campaign-content writes use shared campaign/assignment locks; roster/finalization use exclusive locks. Assessment saves retain their existing exclusive assessment lock.
4. Refresh/lock actor and other user rows in ascending ID order, then practice session rows. Revalidate authority and lifecycle after locks are held.
5. Apply mutations and persist audit/outbox records in one transaction. Publish asynchronous work only after commit. Existing synchronous single-account welcome/reset email paths may retain their current rollback-on-mail-failure behavior; their bounded SMTP call holds the barrier and needs timeout/delete-race coverage. Do not copy that behavior into bulk provisioning.

Pre-read stable target IDs to establish lock order, then recheck them inside the transaction. Retry a rolled-back database deadlock only through an idempotent service boundary. Account deletion must not lock users first and then wait for an assessment that is already waiting for those users.

The organization shared-lock path permits unrelated saves to proceed together. Verify actual PostgreSQL lock behavior in concurrency tests; JPA lock names alone are not evidence. The existing identity barrier is transaction scoped and must be obtained before nested service calls acquire row locks.

## Error contract

Use the repository's coded error response; add localized frontend mappings instead of displaying raw codes.

| Condition | HTTP and code |
| --- | --- |
| Invalid/blank name, malformed workbook or incompatible target fields | `400`, feature-specific validation code and field/row details |
| Organization approval/access missing | `403 ORGANIZATION_ACCESS_REQUIRED` |
| Platform role or host management authority missing | `403`, existing authority error or `ACTION_NOT_ALLOWED` |
| Name conflict | `409 ASSESSMENT_NAME_EXISTS` |
| Selected version no longer active | `409 MODEL_VERSION_NOT_ACTIVE` |
| Revision/preview changed | `409 ASSESSMENT_DETAILS_STALE`, `COLLABORATION_STALE`, `CAMPAIGN_STALE`, `IMPORT_STALE`, or `DELETION_PREVIEW_STALE` |
| Removed/reacceptance-pending campaign content | `403 CAMPAIGN_PARTICIPATION_INACTIVE` |
| Finalized/archive write | `409 CAMPAIGN_FINALIZED` or `LEGACY_CAMPAIGN_READ_ONLY` |
| New work after campaign deadline | `410 CAMPAIGN_ENDED`; restoring retained work remains a separate operation |
| Last active admin demotion/revocation | `409 ORGANIZATION_LAST_ADMINISTRATOR` |
| Import conflicts/admin nominations not permitted | `400 IMPORT_VALIDATION_FAILED` with row errors |

Preserve established lease, prerequisite, missing-profile, evidence, and correction error codes. An inaccessible unrelated identifier should keep the existing concealed not-found/forbidden behavior instead of revealing organization or user details.

## API naming and compatibility

Keep the existing `/api/v1` prefix and exact assessment/practice IDs. Feature plans identify new canonical routes and temporary aliases. Retired personal write routes return `410 INDIVIDUAL_ASSESSMENTS_REMOVED` after cutover and never create or convert an assessment implicitly. Old exact-assessment links continue to resolve subject to current permissions. Old campaign-token authentication stays rejected.

Use existing `Cache-Control: no-store` conventions for private state and error responses. Return only eligible people/invitations to host managers; the default Team contributor table may show historical contributors but must not expose the organization's entire member directory.

## Migration and design ownership

Plan 07 owns the migration ledger. The current source ends at V67; assign actual new versions after checking again at implementation time. Plans 01–06 specify their fields, backfills and constraints using logical migration labels, not reserved Flyway numbers.

Each feature plan's screen-state specification is its minimum design deliverable. Use existing modal, table, notification and navigation components. Provide English and Portuguese text, mobile table alternatives, keyboard/focus behavior, and accurate loading/empty/error states. Implementation details such as leases/revisions remain outside ordinary product copy; describe saved work, access changes, and next actions.

## Contract completion

- [x] Add shared backend/frontend contract fixtures covering every permission row and availability state. Verified by `OwnershipAccessContractTest` and `accountAccess.test.mts` using `tests/fixtures/organization-access.json`.
- [ ] Confirm every feature uses the same revision, error, idempotency, and lock conventions.
- [ ] Register migration requests and shared-file ownership in the index/ledger.
- [ ] Keep roadmap product rules unchanged; record technical contract amendments here and update consumers together.

## Foundation implementation amendments (10 December 2026)

V68 implements 01's E1 portion; see the ledger in 07. The mode column defaults false, but existing/legacy shared work is explicitly represented as strict during expansion so stored permissions match the still-supported engine. Plan 02 creates new organization work open and fences pre-cutover leases in V69; plan 03's remaining C1 work makes previously unassigned shared work open and supplies explicit mode transitions. The agreed final rules are unchanged. The frontend common `canEditModule` consumes canonical permissions. Client fields remain additive during compatibility; new server detail/list DTOs supply the complete contract.

`AssessmentAvailabilityPolicy` is composed before reviewer/respondent authority. Closure/current revocation are backed by existing facts now; plan 05 must add removal-round/finalization/archive facts here, preserving precedence and included campaign summaries. Contract fixtures exercise all availability values before their later storage is enabled. Account/assessment deletion stays guarded pending reviewed feature operations. No C1 or application-database migration is implied by implementing the foundation.

## Workflow implementation amendments (11 December 2026)

Plan 02 allocates V69 for direct names/engine conversion and lease fencing, leaving campaign flags to 05 and existing-shared mode defaults to 03. Canonical creation and `/shared` share the same operation-record route/organization scope; the digest includes the supplied typed request fields so changing a request body conflicts even when a trimmed name would be equal. The name limit follows PostgreSQL Unicode character semantics; release preflight requires UTF-8. Canonical details/submission aliases share checks, while all personal mutations return 410. Model-only compatibility reads never choose among several instances; they return `ASSESSMENT_SELECTION_REQUIRED` for the picker. `INDIVIDUAL` campaign mode currently supplies the read-only archive guard until 05's persisted representation is integrated.


## Collaboration implementation amendments (11 December 2026)

Plan 03 allocates V70 for contribution storage/backfill, final existing-work modes and lease fencing. Mode and complete-set assignment writes require a nonnegative expected collaboration revision. Same-state requests with the current revision are no-ops; an old expected revision returns `COLLABORATION_STALE`, never reapplies a previous desired state. These desired-state commands use revision semantics; they introduce no operation-key replay record. Grant decisions/revocations increment collaboration revision, while repeated decisions/revocations do not.

The mode endpoint returns `{assessment, collaboration}`; collaboration state includes explicit mode/revision and email-free contributor groups. Ordinary readers receive no eligible directory/invitations or assignee emails. Contributions are projected from actual respondent content diffs in the audit/content transaction before consolidation; original consumed events remain part of the backfill interval. Standalone personal evidence mutation aliases remain retired under 02, so evidence changes use the same leased practice boundary and common projection. Selected external organizations are locked before the assessment; selected users and actor are refreshed in ascending ID order. Plan 04 preserves contributor snapshots/IDs; 05 consumes saved-contributor counts separately from current-access counts.


## Deletion implementation amendments (11 December 2026)

Plan 04 allocates V71, following V68–V70. Reviewed deletion uses private `account_deletion_operations` / `account_deletion_targets` journals rather than duplicating the generic platform preview envelope. Actor-bound previews expire after ten minutes; the immutable actor/operation key and full request digest bind replay to the original route/target/body. Current platform authority is rechecked even for committed replay. PostgreSQL's transaction-local marker authorizes rejected-row deletion only for the executing operation's exact target set and transaction ID. Rejection/email-edit protections remain.

The narrow campaign-manager adapter is supplied early by 04 as `CampaignManagerTransfer`. V71's `management_revision` advances for campaign/roster changes and must be reused by 05. Original creator attribution remains immutable. Replacement conflicts include `campaignIds` for localized per-campaign remedies. All account-deletion routes follow the coded error/no-store contract; legacy DELETE returns `409 DELETION_PREVIEW_REQUIRED` for every approval state.

`OrganizationClosureParticipant.deleteAccounts` and `.closeOrganization` are synchronous database-only callbacks within the deletion transaction/exclusive identity barrier. Plan 06 must implement cancellation for both deleted IDs and closed organizations, and share the barrier in approval/provisioning. Actual import storage/delivery race tests belong to 06. Existing invitation delivery now checks the exact invitation and original account ID after commit; mailbox reuse cannot redirect queued messages. Model-author and model mutation writers join the shared barrier and revalidate current authenticated identity after waiting. Historical contributor/recipient/acceptor/creator snapshots remain independent of live users.


## Campaign implementation amendments (11 December 2026)

Plan 05 allocates V72 after V68–V71 and reuses V71's management revision/manager adapter. Live target requests omit mode/email lists and require current management revision; decisions require current invitation round. Common scope uses inclusion plus current-round acceptance, independent of closure/lifecycle. Persisted availability feeds the existing canonical access boundary; practice/reviewer writers refresh campaign/assignment facts after waiting on their shared locks. Deadline lease cleanup follows that lock order too.

Finalization/cleanup use private actor-bound `campaign_review_operations` previews (ten-minute expiry), content/result digests, UUID operation keys and immutable completed outcomes. Exact committed replay returns the recorded outcome under current manager authority. Final summaries use `schemaVersion:1`; their stored result metrics never depend on mutable live-user joins. Administrative cleanup timestamps can be projected over frozen roster detail without changing results. The legacy `mode` remains private/output provenance; no personal target or registration-claim writer remains active. Archives retain separate immutable attribution/result records and reject rebinding before snapshot capture. Physical cleanup runs after commit through its durable queue and checks remaining file references/storage confinement.


## Member-import implementation amendments (11 December 2026)

Plan 06 allocates V73 `reviewed_member_imports` for E3. Corrections create a new UUID draft linked by `previousBatchId`, carrying a later revision; pending predecessors are cancelled, while terminal decisions and normalized rows remain immutable. `/refresh` explicitly revalidates/reconfirms instead of mutating the old review. Each state transition advances the revision. Acceptance keys bind globally to batch, current platform actor and original reviewed revision (the complete accept body); changed replay conflicts. Stale/invalid import errors include a normalized preview without applying it.

The multipart `origin` selects the authorized workflow; a dual-role platform/organization admin can use Organization People as an organization admin. Organization-origin imports always require own current active administrator consent and forbid nominations. V73 permanently cancels submitted consent on administrator/access/approval loss; restoring the same account cannot revive the old list, and a linked fresh submission is required. Private admin-import routes authenticate at the security filter and recheck platform authority inside the identity/organization/batch/user lock boundary, preserving the coded 403 contract even after role changes.

The delivery worker uses short claim/identity transactions followed by SMTP outside locks, a five-minute claim lease, authenticated AES-GCM payloads, exact account/password-version checks and conditional completion. Closure/deletion callbacks wipe pending payloads in the deletion transaction; in-flight dispatch can still finish, with cancellation winning its persisted state. Keyring rotation retains old queued-payload keys until sent/expired/cancelled. See [API](../../../backend/docs/api/reference/member-imports.md) and [operations](../../../backend/docs/operations/member-imports.md). Product rules remain unchanged.
