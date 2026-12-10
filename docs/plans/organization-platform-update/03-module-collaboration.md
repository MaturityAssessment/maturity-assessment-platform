# Optional module assignments and contribution history

Status: ready for implementation after [01](01-data-ownership-and-access.md), integrating with [02](02-assessment-workflow.md). Covers roadmap P3. Shared permissions, revisions and locks are defined in [00](00-shared-contracts.md).

## Result and invariants

Assignments are off by default. Every active authorized collaborator can edit all visible/unlocked modules through the practice lease workflow. Host admins can enable strict assignments; every activation starts empty and immediately ends previous editing eligibility until explicit assignees are saved. Unassigned modules then deny editing to everyone, including admins. Disabling restores eligible open editing and does not restore old assignment sets on a later activation.

Team shows historical saved contributions in both modes. A contribution does not grant current access. An assignment does not prove that someone worked in a module.

## State and API contract

Add `moduleAssignmentsEnabled` and `collaborationRevision` to assessment/collaboration DTOs. Extend collaboration state with `contributors` grouped by module; keep active practice occupancy and manager-only eligiblePeople/invitations.

```ts
type ModuleContributor = {
  userId: number; // Historical identity; need not have a live account.
  name: string;
  organizationName: string;
  accountDeleted: boolean;
  firstContributedAt: string;
  lastContributedAt: string;
};
type ModuleContributions = {
  moduleId: number;
  people: ModuleContributor[];
  historicalAttributionIncomplete: boolean;
};
```

Do not expose contributor email merely because an ordinary reader can see the Team table. Eligible-member emails stay manager-only. A user rename updates live displays without rewriting prior audit events; retained projection snapshots supply the last reliable historical label after deletion.

| Mutation | Proposed contract |
| --- | --- |
| `PUT /api/v1/assessments/{id}/module-assignment-mode` | `{enabled, revision}` → canonical assessment + refreshed collaboration state |
| Existing `PUT /{id}/modules/{moduleId}/assignees` | Add `{userIds, revision}`; complete set for that module; enabled mode required |
| Existing `GET /{id}/collaboration` | Return mode/revision/contributors plus existing occupancy; do not infer mode from empty assignment arrays |

Only host admins in editable assessment lifecycle may change mode or assignments. Use `409 COLLABORATION_STALE` for stale revisions and `409 MODULE_ASSIGNMENTS_DISABLED` if assigning while off. Reject hidden/out-of-model modules and users without current assessment reading access or approved active accounts. Several assignees per module remain supported.

## Mode transitions

| Current → requested | Atomic behavior |
| --- | --- |
| Off → on | Close all respondent leases, clear active assignment rows, set enabled, increment revision, append mode-change audit. No assignees are implicit. |
| On → off | Close respondent leases, clear active assignments after recording the transition, set disabled, increment revision. Old assignments remain auditable rather than dormant authority. |
| Same mode → same mode | No change; do not clear a current enabled assignment set on a harmless repeated desired-state request. Enforce revision/operation replay semantics. |
| Enabled assignee set changes | Update only that module; close sessions whose editor loses eligibility; increment revision; record previous/next IDs. |

Lease acquisition, renewal and save call the same `canEditModule` policy. A mode change fences old tokens; turning off and back on does not revive them. Submission remains host-admin authority and is validated by saved content, not whether the admin has a module assignment.

## Contribution persistence

Create `assessment_module_contributors` with primary key `(assessment_id, module_id, actor_user_id_snapshot)`, first/last contribution timestamps, actor name/organization snapshots and source (`LIVE` or `AUDIT_BACKFILL`). Assessment/module references remain stable; actor snapshot is not a user FK. Add an assessment/module lookup index and preserve rows on account deletion.

Project only committed respondent changes to answers, justifications, or evidence. No-op snapshots, viewing, acquiring/renewing a lease, metadata edits, and evaluator-only changes do not count. Removing a saved answer/evidence is also saved work and retains the contributor. Evidence's owning practice determines its module; enforce existing practice/question boundaries before updating the projection.

Update the projection in the same transaction as the successful save/evidence mutation. Upsert min/max timestamps; do not maintain a change counter whose meaning depends on audit consolidation. Replay of a saved revision must not create new activity. Session renewal is not contribution activity.

Backfill from reliable answer/evidence audit events and their module mapping. Preserve original event timestamps and actor snapshots; never attribute work by current assignee or matching email. Records without reliable historical attribution set the module's incomplete-attribution marker without inventing a contributor. Check consumed/consolidated audit records so the backfill includes the historical interval once rather than dropping it.

## Ordered work packages

- [ ] **MOD-01 Mode storage/contracts.** Add fields/revision, migration initialization, DTO fixtures and common frontend eligibility helper. Existing shared work with explicit assignments migrates enabled; other work migrates open. Active runtime writes after cutover never infer mode from rows.
- [ ] **MOD-02 Server mode/assignment services.** Implement transitions, host authority, revision conflicts, audit and session fencing under 00's lock protocol.
- [ ] **MOD-03 Write-path enforcement.** Replace unconditional assignment checks in `SharedAssessmentService.editablePractice`, lease handling, evidence mutations and correction saves. Integrate canonical capabilities with 01/02.
- [ ] **MOD-04 Contributor projection.** Add transactionally maintained projection, indexed reader and backfill fixture. Ensure standalone evidence actions and practice saves share the same projection entry point.
- [ ] **MOD-05 Team UI.** Implement default contribution table, manager enable/disable confirmation, strict assignment controls and contributor history. Use contributor filters rather than assignee filters in default mode.
- [ ] **MOD-06 Workspace integration.** Update module navigation, “your modules,” next-practice, read-only states, top bars, help/tours, assistant context and current-editor labels. Hide assignment concepts when off.
- [ ] **MOD-07 Regression/concurrency proof.** Run/save actual results for the scenarios below; hand schema/backfill to 07 and the contributor-count reader to 05.

Existing sources: [SharedAssessmentService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/SharedAssessmentService.java), [SharedContracts](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/shared/SharedContracts.java), [AssessmentAuditService](../../../backend/src/main/java/com/master_thesis/maturity_assessment/assessments/services/AssessmentAuditService.java), [AssessmentTeamTab](../../../frontend/src/app/assessment/AssessmentTeamTab.tsx), [assessmentTeam](../../../frontend/src/app/assessment/assessmentTeam.ts), [useSharedAssessment](../../../frontend/src/app/assessment/useSharedAssessment.ts), `assessmentWorkspace.ts` and `AssessmentFlow.tsx`.

MOD-04 can be developed independently of the mode service after its event contract is fixed. Team layout can use fixtures. MOD-06 integrates after 02's single-engine workspace change.

## Page and design specification

Default Team layout:

```text
Team                                  [Invite people] [Enable assignments]
Module              Progress     Worked on this module       Editing now
Delivery            4/8          Ana, Rui                    Ana
Governance          0/6          No contributions yet         —
```

The two actions are host-admin controls and follow lifecycle restrictions. Default readers see contributors/progress/occupancy only. A module with saved work but incomplete historical attribution gets a plain explanation rather than an invented author.

Enable confirmation explains that editing pauses until people are assigned. After enabling, show a prominent empty-assignment setup state, all modules, eligible people selection, and per-module Save. Distinguish “Assigned people” from “Contributors.” Members see their eligible modules and a clear read-only reason elsewhere. Disable confirmation explains the return to all authorized collaborators.

On stale mode/assignment saves, preserve the draft selection locally, refresh current state, and require review before retrying. On lost editing eligibility, retain unsaved local input, show that it was not saved, and allow recovery only after new authorization/lease. Do not expose internal revision/token wording in product copy.

Provide a narrow-screen card/list alternative, keyboard-operable member selection, focus return after dialogs, and English/Portuguese variants. Update existing Team/workspace unit tests, tours and any stories describing mandatory assignments.

## Verification and completion

Extend `SharedAssessmentIntegrationTest`, audit/evidence workflow tests, `assessmentTeam.test.mts`, `assessmentWorkspace.test.mts`, `sharedAssessmentWorkflow.test.mts`, navigation/overview/tour tests and browser workspace coverage.

Required races: save versus activation; heartbeat versus reassignment/revocation; disabling/re-enabling while an old save is retried; access removed between member selection and saving assignments. Verify no partial content/projection write on validation failure.

Verify open editing with zero assignments, newly accepted external collaborators, newly approved members, strict zero-assignee denial, admin editing rules, prerequisites in both modes, former/deleted contributors, no-op/evaluator/heartbeat exclusion, evidence deletion attribution, incomplete backfill, and submission without an admin assignment.

Complete when all write paths enforce explicit mode, the default UI contains no assignment cues for ordinary users, historical Team data survives deletion, and current eligibility cannot be reconstructed from past assignments or contribution rows.
