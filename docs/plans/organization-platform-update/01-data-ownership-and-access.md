# Organization ownership and access foundation

Status: ready for implementation after [00](00-shared-contracts.md). Covers roadmap P1 and the storage prerequisites for P2–P6. This plan prepares deletion safety; [04](04-account-deletion-and-organization-closure.md) owns the deletion operation and UI.

## Result and boundaries

Organization ID determines assessment ownership regardless of creator availability. Approved users waiting for organization approval can browse permitted models and manage their account. Existing fixed affiliation, platform approval, password/profile setup, role hierarchy, scores and assessment IDs remain.

This foundation does not enable account deletion, change campaign rosters, or expose the new assessment creation UI. Keep old destructive paths protected until 04 and the coordinated cutover are ready.

## Source entry points

| Concern | Existing source |
| --- | --- |
| Assessment owner/creator, DTO mapping and queries | `assessments/models/Assessment.java`, `assessments/dto/AssessmentResponse.java`, `assessments/repository/AssessmentRepository.java`, `assessments/services/AssessmentService.java` |
| Current grants and capabilities | `assessments/shared/AssessmentAccess.java`, `SharedContracts.java`, `CollaborationGrant.java` |
| Account/request gates | `auth/models/User.java`, `config/JwtAuthFilter.java`, `config/SecurityConfig.java`, `organizations/OrganizationAuthorization.java` |
| Attribution and references | `assessments/models/Evidence.java`, `AssessmentLog.java`, organization invitations, campaign participants, model creator references |
| Frontend shell and models | `frontend/src/context/AuthContext.tsx`, `components/auth/OrganizationAccessStatus.tsx`, `app/maturity-models`, `api/types.ts`, navigation helpers |

Java paths above are relative to `backend/src/main/java/com/master_thesis/maturity_assessment/`. Source links: [AssessmentAccess](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/AssessmentAccess.java), [repository](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/repository/AssessmentRepository.java), [authentication shell](../../../frontend/src/context/AuthContext.tsx).

## Storage contract

Prepare these fields in logical migration E1. Backfill snapshots before loosening references; do not enable deletion until every reference is safe.

| Storage | Target contract |
| --- | --- |
| `organizations` | Add nullable `closed_at`, `closed_by_user_id_snapshot`, and `closure_operation_id`. ID never changes. Active directory/registration/admin lookups exclude closed rows. |
| `assessments` | Keep required `assessed_organization_id`. Retain nullable live `user_id` as creator relation with `ON DELETE SET NULL`; add immutable creator ID/name/email/organization snapshots. Add `module_assignments_enabled=false` and `collaboration_revision=0`. |
| `evidence` | Make live uploader reference nullable with `ON DELETE SET NULL`; preserve uploader ID/name/email snapshots. Evidence remains assessment-owned and its practice/question references do not change. |
| Collaboration/organization invitations | Keep known `recipient_user_id` and `accepted_by` as immutable historical numeric IDs without a live-user FK. Preserve existing identity-binding triggers. A deleted recipient's ID is never set to null or rebound to a replacement account. |
| Module assignments | Live user FK can cascade on actual account deletion; grant/mode audit history is separate. Revocation does not imply account deletion. |
| Practice sessions | Deletion service must close sessions before user removal, keeping token/editor/expiry nullability consistent. Do not rely on an FK action to close a valid lease correctly. |
| Campaigns and participants | Add original-creator/acceptor snapshots. Keep current campaign manager as a required live user relation until 04 explicitly transfers it. Participant live user reference becomes nullable; remove participant-user composite ownership dependencies before deletion. |
| Model author attribution | Preserve existing `ON DELETE SET NULL` behavior; snapshot displayed creator identity before deletion where the UI depends on it. |
| Assessment logs | Keep existing immutable actor IDs/name/email/organization snapshots. Do not replace historical audit actors with current account names or a shared placeholder account. |
| Shared operation records | Add actor/route/target/operation-key uniqueness, request digest, recorded result IDs and timestamps for retry-safe commands. Add reviewed preview records with expiry and impact digest. Keep actor/target snapshots independent of live users; never cache credentials, tokens or an authority-bearing response. |

Keep normalized organization-name uniqueness unchanged in this update; a retained closed record still reserves its name. Reusing an account email does not reuse an organization identity. A later name-reuse policy can change directory uniqueness without changing ownership IDs.

Logical migration E1 adds storage; C1 backfills and activates new ownership behavior. Prepare the replacement direct-name index in 02 and archive-aware campaign constraints in 05 before final enforcement. Do not change historical V43/V61/V62/V64/V66/V67 files.

## Authorization and query changes

Create one assessment availability policy composed with `AssessmentAccess`. Plan 05 supplies campaign removal/finalization/archive rules. The policy checks host closure and campaign availability before granting content access, including reviewer bypasses. Reviewer permissions still grant only existing evaluation authority.

Replace `findByUserOrganizationId...` discovery and creator-based checks with assessed-organization/grant queries. Left-join optional creator relations: the current `findByIdForUpdate` inner join to `a.user` must not hide an assessment after its creator is deleted. Match the shared-contract lock protocol.

Inventory every read/write entry point in assessment, campaign-response, evidence, open-answer, logs, evaluation, exports, and assistant context. Return canonical permissions from visible lists and exact detail. A creator snapshot must never supply a fallback authorization path.

Keep account data access as a strict helper for assessments. Add a separate browsing capability for an approved account that completed setup and has a nonclosed fixed organization. Permit only catalog/detail/version reads already available to normal members, own profile/password/help/language settings, organization access status and existing invitation-status operations. Do not allow model editor endpoints, exports with authoring data, assessment discovery, team directories, assistant assessment context, or arbitrary `GET` routes through a broad whitelist.

## Frontend behavior

| State/page | Required behavior |
| --- | --- |
| Approved, organization approval requested | Show the normal browsing shell with an approval notice. Model catalog/details and account settings work. Assessment actions explain that organization approval is pending. |
| Denied/revoked | Same model/account boundary with accurate access-state text and existing status/restore guidance. No stale assessment cards or content remain in memory. |
| Platform pending or setup incomplete | Preserve existing platform approval/password/profile flow before the browsing shell. |
| Active organization access | Normal capabilities and navigation from canonical DTOs. |
| Closed/deleted account after an active session | Refresh/re-authentication clears protected state; show the existing sign-in/account-unavailable flow. No organization-free account page. |

Refactor the global `AuthContext` organization-status takeover into a capability-aware shell plus route guard. Apply guards to deep links, not just navigation visibility. Preserve safe return destinations. Keep settings accessible without accidentally loading assessment counters through `useNavigationCounts`.

## Ordered work packages

- [ ] **FND-01 Reference inventory.** List every FK/trigger/runtime join involving users, including invitation recipient triggers, campaign owner/acceptor references and evidence uploader constraints. Inventory account profile/password/approval/role/email/settings/refresh-token writers that need the shared identity barrier so a stale request cannot resurrect a deleted account. Record the replacement action and owning feature for each.
- [ ] **FND-02 Expand schema and snapshots.** Add E1 columns and nullable mappings; test snapshot backfill on representative V67 data. Keep rejected-account protection until the explicit deletion service is introduced.
- [ ] **FND-03 Canonical ownership/read policy.** Update repository discovery/detail/locking and compose host/campaign availability. Implement canonical DTOs with creator snapshots and capabilities.
- [ ] **FND-04 Browsing boundary.** Split backend account/browse/data gates and update `AuthContext`, model pages, settings, navigation counters and return URLs.
- [ ] **FND-05 Reference-safe adapters.** Replace direct ownership assumptions in evidence, evaluation, logs and campaign-response delegates. Remove no data; hand deletion hooks and snapshot fields to 04.
- [ ] **FND-06 Contract verification.** Extend the suites below and provide fixtures to 02–06. Register the E1/C1 changes with 07.

FND-01/02 are sequential. The browsing shell can be developed against fixtures while FND-03 is implemented. Coordinate `AssessmentAccess` changes from 03/05 through this plan's owner.

## Verification

Extend `OrganizationIntegrationTest`, `OrganizationEntryErrorContractTest`, `SharedAssessmentIntegrationTest`, and relevant assessment/evidence/controller tests. Add a foundation migration fixture and frontend approval-browsing guard tests.

Required cases: creator relation null; creator in another historical snapshot; own/external/overlapping grants; role-only evaluator; pending/revoked tokens; permitted model reads versus forbidden editor/assessment/evidence reads; closed host versus included campaign summaries; exact detail and dashboard discovery agreement; unknown/deleted IDs; current and historical invitations retaining recipient identity.

Exercise a real PostgreSQL save-versus-revocation race under the shared lock protocol. Prove an absent live creator does not remove the assessment from queries. Do not delete application accounts or run create/drop fixtures against an application database.

## Completion evidence

E1 migration and entity schema are consistent; all actor permission fixtures pass; permitted model/account browsing works in both languages; no creator-based owner or required-creator join remains on supported assessment paths. Account deletion stays guarded pending 04. Record actual test commands/results and hand off DTO fixtures, reference inventory and migration requests.
