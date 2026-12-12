# Organization platform update execution plans

Prepared on 10 December 2026. Status: plans 01–06 implementation and plan 07 representative migration/recovery rehearsal verified; actual-backup rehearsal, application migration and deployment remain pending.

Source baseline: commit `be3b589`, with Flyway migrations through V67. Recheck the affected source and migration head when implementation begins.

These plans turn the [agreed roadmap](../organization-owned-assessments-and-member-provisioning.md) into bounded implementation work. The roadmap remains the authority for product decisions. [Shared contracts](00-shared-contracts.md) define the technical interfaces used by every workstream; each feature plan supplies its own implementation sequence, page behavior, migration inputs, and verification requirements.

## Execution order

| Plan | Deliverable | Implementation prerequisites | Can start independently |
| --- | --- | --- | --- |
| [00 Shared contracts](00-shared-contracts.md) | Permissions, DTO conventions, revisions, locks, errors, migration ownership | Agreed roadmap | Contract fixtures and screen specifications |
| [01 Data ownership and access](01-data-ownership-and-access.md) | Organization ownership, safe historical identity, account approval browsing | 00 | Schema inventory, client types, model-browsing shell |
| [02 Assessment workflow](02-assessment-workflow.md) | One creation/discovery/editing workflow; unique names | 01 storage/access contracts | Creation UI against 00 fixtures |
| [03 Module collaboration](03-module-collaboration.md) | Optional strict assignments and saved contribution history | 01; integrates with 02 workspace | Team UI, contribution projection, mode tests |
| [04 Account deletion](04-account-deletion-and-organization-closure.md) | Reviewed deletion, campaign succession, organization closure | 01 identity changes; 05 campaign manager adapter | Deletion dialog and impact DTO fixtures |
| [05 Organization campaigns](05-organization-campaigns.md) | Organization-only targets, removal/restoration, finalization, legacy archives | 01; integrates with 02 and 03 | Campaign UI and report-scope tests |
| [06 Member imports](06-member-imports.md) | Excel validation, whole-list review, provisioning, email delivery | 01 identity/access; 04 closure contract | Parser, preview, admin queue, delivery worker |
| [07 Migration and release](07-migration-and-release.md) | Ordered migrations, rehearsal, checks, rollout and recovery | Integration of 01–06 | Preflight, fixtures and backup rehearsal design |

Implement 01 before enabling new destructive operations. Develop 02, 03, and 05 as separate workstreams against the same contracts; integrate their changes to `AssessmentFlow.tsx` in that order. Plan 04 consumes the small manager-transfer interface from 05, not its complete UI. Plan 06 depends on the closure contract so pending lists cannot recreate accounts in a closed organization; its parser and review UI can be built earlier.

All feature migrations join the ordered ledger in 07. These are coordinated application changes: a feature being ready to merge does not make an old-client/new-schema deployment safe.

```mermaid
flowchart TD
  C[00 Shared contracts] --> F[01 Ownership and access]
  F --> A[02 Assessment workflow]
  F --> M[03 Module collaboration]
  F --> G[05 Organization campaigns]
  G --> D[04 Account deletion]
  F --> D
  F --> I[06 Member imports]
  D --> I
  A --> R[07 Integrated migration and release]
  M --> R
  G --> R
  D --> R
  I --> R
```

## Work ownership and handoff

| Shared surface | Owning plan | Handoff requirement |
| --- | --- | --- |
| Database migrations and deployment sequence | 07 coordinates; feature plan supplies SQL requirements | Allocate the next free Flyway version when merging; never reserve conflicting numbers in separate branches. |
| `AssessmentAccess`, creator identity and canonical DTOs | 01 | 03 supplies edit-mode logic; 05 supplies campaign availability logic. Keep one permission computation. |
| `AssessmentFlow.tsx`, route context and autosave selection | 02 | 03 adds explicit mode eligibility; 05 adds campaign/archive availability. Do not retain competing individual/shared save engines. |
| Team contributor projection and collaboration state | 03 | 05 consumes contributor counts; 04 preserves snapshots while deleting account references. |
| Campaign availability, reporting and manager transfer | 05 | 04 calls the transfer adapter within the deletion transaction. |
| Account deletion and closure service | 04 | 06 cancels pending lists/deliveries through its closure hook. |
| Account creation and email setup | 06 | Reuse existing registration/setup rules; do not make a submitted list call the current immediate-mail provisioning helper. |
| English/Portuguese messages and tours | Each feature plan for its own keys | Run the common message checks; integrate navigation/tour changes once per release. |

## Definition of implementation ready

Each plan states the target behavior, exact existing source entry points, proposed new interfaces, schema and backfill requirements, ordered work packages, page states, and behavioral tests. Proposed endpoints and field names are technical choices for implementation, not claims that those APIs already exist.

Complete the unchecked tasks during implementation and attach actual test/rehearsal results. Do not mark a plan complete because its documentation exists. Visual layout can be refined within the specified controls and states without reopening product rules. If a new implementation finding changes data retention or user permissions, amend the shared contract and affected plans before coding the conflicting behavior.

## Suggested first implementation slice

Start with 01: add safe attribution fields, replace creator-dependent reads, and expose model browsing while organization approval is pending. Keep account deletion disabled under its current restrictions until 04 is integrated. Then implement the named organization creation path in 02 and assignment-mode enforcement in 03 before exposing the new creation controls.

The contract fixtures, parser, page layouts, and read-only preflight can be developed concurrently. The final cutover remains the integrated operation described in 07.

## Implementation handoff — 01 (10 December 2026)

Plan 01 supplies V68 (its E1 portion), canonical organization/grant content access, safe attribution and restricted-account model/account browsing. See its completion evidence and the [reference inventory](../../../backend/docs/operations/organization-platform-update-foundation.md). Plan 02 can consume those storage/DTO/access contracts; plan 03 owns the final assignment-mode defaults and contributor history, and plan 05 supplies persisted campaign availability facts. Actual application migration/deployment, account deletion and C1 remain separate unfinished work.

## Implementation handoff — 02 (11 December 2026)

Plan 02 supplies canonical retry-safe named creation, exact organization/grant discovery, one practice save engine and coded retirement of personal writes. V69 is its direct-assessment C1 portion, preserving saved content and recording the deterministic naming map. See [02's verified checklist/results](02-assessment-workflow.md#verified-implementation-and-handoff--11-december-2026) and [operations handoff](../../../backend/docs/operations/organization-assessment-workflow.md). New creation starts open; 03 owns the final existing-shared mode defaults, activation/history and collaboration revisions. Legacy individual campaign content is read-only through a compatibility guard; 05 owns persisted archives/reporting and remaining campaign controls. No application-database migration/deployment was performed.


## Implementation handoff — 03 (11 December 2026)

Plan 03 supplies V70, revision-checked explicit assignment modes, lease fencing and transactionally saved contributor history/backfill. Team and open-mode organization/dashboard views use saved contributions separately from current assignees. See [03's verified checklist/results](03-module-collaboration.md#verified-implementation-and-handoff--11-december-2026) and [operations handoff](../../../backend/docs/operations/module-collaboration.md). Plan 04 must preserve contributor snapshot IDs and close/delete live references under the shared lock order; plan 05 can consume `ModuleContributionService.count` for historical saved contributors, keeping access counts separate. Campaign availability/archive/reporting and actual application migration/deployment remain later work.


## Implementation handoff — 04 (11 December 2026)

Plan 04 supplies V71, actor-bound reviewed account deletion, explicit final-active-admin closure/all-account sweep, manager succession with revision/audit storage, identity-bound invitation suppression and transactional import cancellation callbacks. Historical content/files/contributors/recipient identities and accepted included campaign results remain retained. See [04's verified checklist/results](04-account-deletion-and-organization-closure.md#verified-implementation-and-handoff--11-december-2026), [API](../../../backend/docs/api/reference/account-deletion.md) and [operations handoff](../../../backend/docs/operations/account-deletion-and-organization-closure.md). 05 reuses `CampaignManagerTransfer`/management revision and adds actual archive/finalization scopes; 06 implements the cancellation callbacks against its new batch/outbox storage and real import races. No application-database migration or deployment occurred; REL-01–08 remain pending.


## Implementation handoff — 05 (11 December 2026)

Plan 05 supplies **V72 `organization_campaign_lifecycle`**, organization-only authoring, retained inclusion/round history, same-ID restoration, common reporting scope, immutable final/legacy summaries and separate reviewed cleanup with durable file work. It reuses 04's management revisions/transfer adapter and 03's saved-contributor projection. See [verified evidence](05-organization-campaigns.md#verified-implementation-and-handoff--11-december-2026), [API](../../../backend/docs/api/reference/campaigns.md) and [operations handoff](../../../backend/docs/operations/organization-campaigns.md). Unknown historical recipients never bind to later registrations. Plan 06 must share identity/closure and delivery contracts; plan 07 must include archive mappings, frozen snapshots and cleanup worker state in its integrated preflight/restore. No application-database migration or deployment occurred; REL-01–08 remain pending.


## Implementation handoff — 06 (11 December 2026)

Plan 06 supplies **V73 `reviewed_member_imports`**, strict XLSX previews, immutable linked review revisions, whole-list atomic acceptance for all three approval paths, receiving-admin request consent and encrypted durable setup delivery. Both deletion/closure callbacks cancel staged work and exact-account payloads under the shared identity protocol. Organization People and Admin Users expose distinct submission, approval, membership and delivery states in English/Portuguese. See [verified evidence](06-member-imports.md#verified-implementation-and-handoff--11-december-2026), [API](../../../backend/docs/api/reference/member-imports.md) and [operations/key rotation](../../../backend/docs/operations/member-imports.md). Plan 07 must carry V68–V73, worker/keyring state and retained-content/file inventory into coordinated preflight and paired restore. No application-database migration or deployment occurred; REL-01–08 remain pending.

## Release-readiness handoff — 07 (11 December 2026)

[07's evidence](07-migration-and-release.md#executed-release-readiness-evidence--11-december-2026) verifies current source, V68–V73 order/backfills/retention, read-only SQL/file preflight, actual Flyway failure/retry and paired disposable schema/file restore. Integrated checks: 768 backend passed / 36 explicit skips, 88 frontend unit files, 44 Chromium journeys (eight using real HTTP/PostgreSQL), messages/types/build; separate browser harness and fresh bootstrap/validation passed. No feature prerequisite from 01–06 was missing. The [deployment/recovery runbook](../../../backend/docs/operations/organization-platform-update-release.md) retains actual-backup/target-engine rehearsal, actual preflight, persistent evidence storage, runtime keys and deployed smoke as pending gates. No application migration/deployment, real email or application cleanup occurred; REL-01–08 remain unchecked.
