# Organization assessment workflow implementation and release handoff

Plan 02, prepared 11 December 2026. Source implementation is separate from application-database migration and deployment. The agreed roadmap and plans 00/01/07 remain the authority for release coordination.

## Prerequisites and scope

The starting source revision is `48c69a5`, with the plan 01 foundation and Flyway through V68. Canonical organization/grant access, nullable creator snapshots, metadata/mode/revision fields, identity locks and durable operation envelopes are present. No product-rule amendment was needed.

V69 is the **direct-assessment portion** of C1. It can be reviewed/tested in isolation but must ship with the matching frontend/backend in the coordinated release. It does not convert campaign engine flags, merge legacy participants, or claim full C1/release completion. Plan 05 must prepare archives before its campaign conversion; plan 03 supplies final existing-shared mode defaults and contribution history.

## Database changes

`V69__organization_assessment_workflow.sql`:

1. Reserves all valid existing direct names before processing assessment IDs in ascending order. Keeps the earliest valid normalized name, trims retained names and generates model-name/assessment-ID suffixes for missing/duplicate names. Checks generated names against all reservations, with deterministic numbered suffixes and 255-character truncation.
2. Writes every direct before/after name to `assessment_name_migration_map`, keyed by immutable assessment ID. Campaign names are unchanged.
3. Drops `ux_assessments_user_model_draft`, adds nonblank direct-name validation and the partial `assessments_direct_org_name` unique index. No model/version draft limit replaces it.
4. Converts direct individual engine flags to organization practice editing with open assignments. Leaves existing shared modes for plan 03 and campaign flags for plan 05. Fences pre-cutover lease tokens without resetting practice revisions.
5. Preserves IDs, lifecycle/completion, pinned versions, reference/creation/update dates, responses, evidence/files, profiling/comparison, scores, evaluation feedback and audit actors. SQL does not invoke scoring or JPA timestamp callbacks.

Creation uses V68's operation table; V69 adds no second assessment identity. The operation record binds actor/canonical route/organization/key to a SHA-256 request digest and created ID. Assessment, audit and outcome commit together. Authorization is rechecked on retry; aliases use the same canonical operation scope. Do not retain tokens, passwords or cached permission-bearing responses there.

## Release procedure for plan 07

Do not apply these instructions to an application database as part of feature implementation.

- Capture the real Flyway head, current source revision and read-only foundation preflight, including UTF-8 database encoding. Non-UTF8 is a release blocker for the Unicode name contract. Resolve missing organization identity and other blocking ownership findings before cutover.
- Stop old clients/writers/workers and back up the database and evidence together. Verify restoration on a disposable target.
- Apply V68/V69 and later allocated feature migrations in their actual ledger order. Generate names before constraints; archive legacy campaigns before converting their flags in 05; apply 03's final mode/contributor initialization before declaring C1 complete. V69 touches only direct engine flags, so it does not depend on unallocated campaign archive columns.
- Export the naming map and reconcile assessment/content ID inventories and digests before reopening traffic. Example after migration:

```sql
SELECT assessment_id_snapshot, organization_id_snapshot, previous_name, assigned_name
FROM assessment_name_migration_map ORDER BY assessment_id_snapshot;
SELECT assessed_organization_id, lower(btrim(name)), count(*)
FROM assessments WHERE campaign_id IS NULL
GROUP BY assessed_organization_id, lower(btrim(name)) HAVING count(*) > 1;
```

- Start matching application versions. Verify new named creation and retry, duplicate create/rename, two independently saved same-model instances, exact bookmarks, member/external edits, host-admin submission, evaluator boundaries and archived read-only content.
- Keep campaign/import/deletion/finalization rollout gates open until plans 03–06 and the integrated release matrix pass. Existing campaign UI/service individual-target controls are still plan 05 work; personal respondent writes already return 410 and cannot create work as a side effect of GET.

A previous creator-owned application cannot safely write this schema/workflow. Before new work commits, restore the paired database/file backup and matching old application if necessary. After cutover traffic, prefer a forward fix or a separately rehearsed reverse transformation. Never rerun historical V43's destructive reset or edit old migration checksums.

## Next-plan integration

Plan 03 can build on `AssessmentFlow`, `useSharedAssessment`, required `useAssessmentAutosave.saveSnapshot` and `canEditModule`. Every live route now uses the practice engine; no personal autosave/submission/reset branch remains. A module's read-only navigation is independent from assignment badge display. New creation defaults open; strict legacy fixtures remain strict. Team currently provides open-mode progress/access and strict-mode assignments; contributor projection, mode activation/deactivation, collaboration revision enforcement and historical default backfill remain 03 deliverables.

Plan 05 extends `AssessmentAvailabilityPolicy`. The existing immutable `INDIVIDUAL` campaign mode currently marks retained content `LEGACY_ARCHIVE`, including evaluator/profile-adapter write denials. This is a conservative compatibility guard, not the persisted archive/report/roster representation. Preserve its precedence under closed/removed content denial. Legacy campaign GETs read retained exact work only; pending/unclaimed recipients are never bound or converted through reading.

Plans 04/06 retain their deletion/closure/import responsibilities. No new assessment deletion operation, account deletion, bulk approval/email behavior or deployment operation was added here.

## Verification boundaries

The recorded checks in [plan 02](../../../docs/plans/organization-platform-update/02-assessment-workflow.md#verified-implementation-and-handoff--11-december-2026) are authoritative for commands/counts. SQL tests use only the disposable PostgreSQL instance at `127.0.0.1:55440` in `/tmp/assessment-workflow-pg` and the `assessment_workflow_{org,shared,migrations,other}_utf8` databases. Migration fixtures create rollback-isolated schemas; integration fixtures use create/drop schemas only in those dedicated databases. Application configuration credentials/data were not used. PostgreSQL 18.7/UTF8/`C.UTF-8` was confirmed directly and the disposable instance was stopped after verification.

Supported empty expansion and representative populated V68→V69 SQL are tested, including preserved row digests and name collisions. This is not a replay of every historical Flyway migration from an empty database. Browser tests exercise coupled UI journeys with mocked HTTP; backend HTTP, SQL constraints and races are independently tested on PostgreSQL. No live SMTP, real-account browser run, application-data preflight/file-existence audit, paired backup restoration, full C1 conversion or deployment is claimed.
