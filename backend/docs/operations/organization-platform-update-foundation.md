# Ownership/access foundation handoff

Plan 01 implementation, 10 December 2026. Source baseline: V67, starting revision `ae38822` (runtime code unchanged from `be3b589`; the intervening commit only added plans). Foundation migration: **V68__organization_ownership_foundation.sql** (E1 portion owned by 01). No historical migration was edited. This is implementation evidence, not deployment approval or evidence of an application-database migration.

## Reference and writer inventory (FND-01)

| Live reference / runtime dependency | Foundation replacement / required deletion action | Owner |
| --- | --- | --- |
| `users.organization_id`, fixed-affiliation trigger | Required immutable FK remains; closed organizations retain ID/name reservation. Directory, selection and management exclude closed rows. | 01; closure operation 04 |
| `assessments.user_id`; creator-based discovery and required-creator lock join | Organization/grant reads; scalar assessment lock; nullable SET NULL creator, immutable ID/name/email/org snapshots. Old personal draft-by-model discovery remains a compatibility selector until 02; it grants no read authority. | 01, compatibility retirement 02 |
| `evidence.uploaded_by_user_id` (V43 NOT NULL); uploader checks | Nullable SET NULL with uploader snapshots; detail/download and writes delegate to assessment access. Assessment/practice/question/file identities remain. | 01 |
| `campaigns.created_by_user_id` | Required live manager remains RESTRICT; original creator ID/name/email/org snapshots added. Transfer manager before removal, inside deletion transaction. | adapter 05; deletion 04 |
| `campaign_participants.user_id`; `fk_assessment_participant_user`; V64 assignment identity trigger | Drop composite creator dependency; nullable SET NULL acceptor, immutable snapshots. Trigger allows FK nulling only after live account removal and forbids rebinding. Account lookup/registration cannot claim a historically bound target by reused email. | 01; archive/roster 05 |
| `assessment_collaboration_grants.recipient_user_id` / `accepted_by`, `organization_invitations.recipient_user_id` | Historical scalar IDs without live-user FKs; retain V66 immutable-recipient triggers and identity-bound lookup. Never clear/reassign on removal. | 01; request cancellation 04 |
| `assessment_module_assignments.user_id` | Live FK CASCADE on actual deletion. Revocation remains separate. | 01; history 03, deletion 04 |
| `assessment_practice_sessions.editor_id` | Keep RESTRICT and all-or-none editor/token/expiry constraint. Close sessions and fence revisions before deletion; never SET NULL just the editor FK. | 03/04 |
| `maturity_models.created_by_user_id` | Existing SET NULL retained; immutable creator snapshots feed displayed attribution after deletion. | 01 |
| `assessment_logs.actor_user_id`, actor name/email/org; rejection actor IDs | Historical scalar snapshots remain independent of live users; no placeholder identity and no renaming historical actors. | 01/04 |
| `refresh_tokens.user_id`; `User.refreshTokens` cascade/orphan removal | Creation validates the exact current ID/credential version under the identity barrier. Delete all sessions/tokens before actual account removal. | 01/04 |
| Operation/preview actors and targets | V68 stores historical scalar IDs, digests and result/reviewed IDs; no user FKs, credential material or authority-bearing cached DTOs. Feature services supply validation/expiry/idempotency boundaries. | 02/04/06 |
| V66 retained rejection trigger | Unchanged: ordinary rejection reserves identity/email. Approved-account deletion endpoint now rejects before deleting any work. Reviewed deletion/closure must replace this guard and supply narrowly scoped rejected-account handling. | 01 guard; 04 operation |

Writer inventory: registration and admin provisioning take the exclusive `AccountIdentityLock`; rejection already does too. Profile completion, password change/reset, help/preferences, approval, role/email administration, refresh-token creation/revocation/expiry, organization details/member access/roles/invitations, assessment practice/metadata/submission/evaluation/evidence and campaign invitations use its shared form. Existing-account row writers reload by ID; profile/help/password/token code never merges a stale principal. Synchronous welcome/reset SMTP retains the existing configured connection/read/write timeouts and transaction rollback behavior. Bulk delivery remains plan 06 work.

Assessment mutations acquire shared locks on sorted host/actor organizations, then shared campaign/participant locks, exclusive assessment, current actor, and sessions. Membership changes retain exclusive organization locks. The integration suite includes actual save/revocation contention, reciprocal external actors, and a second assessment reaching authorization while the first holds its organization lock. Model-author and campaign-management teardown ordering must be re-audited with the destructive operation in 04/05; deletion stays disabled until that integration.

## Content entry points

`AssessmentAccess` plus `AssessmentAvailabilityPolicy` own content authorization. Exact details, organization/shared discovery, reviewer lists, logs, open answers, evidence/downloads, review mutations and agent-evaluation draft requests use this boundary. Assistant chat has no server assessment lookup and remains outside the restricted-account allowlist. Campaign administrative summaries keep their existing manager authority and retain included closed-host entries; plan 05 owns report-scope/finalization/archive semantics.

Closure and current campaign revocation are derived now. Enum/permission fixtures cover every future availability state; plan 05 must supply persisted removal rounds, finalization and archive facts in the same policy. Shared role-only review grants no respondent editing or host management. Deleted/unknown detail IDs return the established not-found/forbidden boundary. Snapshot organization/name/email never supplies a grant.

## Staging contracts for the next plans

- V68 defaults assignment mode to false, while mapping **existing strict shared work** to true. Legacy shared create/convert/launch retains strict mode. Plan 03's C1 must select mode from actual assignments, make unassigned/new organization work open, fence old leases, and replace the legacy controls with explicit activation. `canEditModule` consumes the canonical permission result; activation/history UI remains 03.
- Canonical assessment DTO adds creator `{userId,name,accountDeleted}`, assessed organization, availability, mode/revisions and `canRead`/`canEditAllModules`; `canDelete` is always false. Shared fixture: `tests/fixtures/organization-access.json`, consumed by Java and TypeScript tests.
- V68 covers **01's E1 portion only**. Contributor storage, deletion operation/audit, campaign state and imports remain owned by 03–06. C1 is **not allocated or executed**. Allocate the next free version after rechecking the migration directory.
- Plan 02 replaces personal draft-by-user/model selectors, old save/reset engines, creates retry-safe named organization work, and rewrites frontend discovery/creation. Do not infer this work is complete from 01's ownership/read change.
- Plan 04 closes sessions/tokens, cancels identity-bound requests, transfers managers through 05, reviews closure, then deletes accounts. No generic account-delete or assessment-delete path is enabled by 01.

## Preflight and release boundary

Run `organization-platform-update-preflight.sql` read-only on the release baseline; retain output outside source control. Resolve invalid ownership, identity conflicts and missing admins before cutover. Review creator-owner differences as attribution, without overwriting canonical organization IDs. Record snapshot coverage, exact assessment/content IDs and digests before/after. The SQL emits evidence paths; verifying file existence/digests and backing up/restoring database **and** evidence are separate release steps.

No application database was migrated, no application accounts were deleted, and nothing was deployed by this implementation. Migration tests operate only in disposable databases with temporary schemas. Release preflight, paired backup/restore rehearsal, C1 and rollout remain plan 07 gates.

## Verification record

See the completion evidence in plan 01 for commands, results and explicit skipped checks. Browser tests use the real Next app and coupled auth/catalog/version/password/deep-link flow with mocked HTTP responses; PostgreSQL HTTP/service tests independently cover server enforcement. This is not a production end-to-end rollout rehearsal.
