# Shared assessments release (V62)

This upgrades the implemented V61 organization foundation. Deploy the matching
backend and frontend together. It does not enable new organization-mode campaigns,
assignment identities, deadline policies or creator reporting.

1. Back up the database and retain evidence storage. Complete the
   [V61 reconciliation/release](organizations-release.md) first. Run the read-only
   [V62 preflight](shared-assessments-preflight.sql). Reconcile every assessment
   without an actual owner/organization before proceeding; do not invent a subject
   or merge instances because their owners share an organization. Record ID/count
   inventories for assessments, answers, evidence and history.
2. Rehearse the upgrade on a disposable restored copy. Stop application writes
   before applying the normal Flyway migration `V62__shared_assessments.sql`.
   V62 backfills stable assessed organizations, adds collaboration/lease tables and
   audit context snapshots, and leaves every existing assessment individual.
   It never deletes evidence blobs or resets campaigns. Historical migrations must
   not be edited or replayed. Hibernate `update` cannot replace the backfill.
3. Start the matching backend with Flyway enabled and Hibernate validation. Use
   the matching frontend: shared work must never reach its old full-snapshot writer.
   Default lease timeout is 90 seconds; override `SHARED_ASSESSMENT_LEASE_SECONDS`
   if needed (minimum enforced by the service: 30 seconds). Browser heartbeat is
   every 25 seconds. Keep clocks synchronized. Existing mail settings deliver
   collaboration invitations asynchronously after commit; Dashboard acceptance
   remains available if delivery is disabled or fails.
4. Compare before/after IDs, counts, lifecycle and campaign links. Verify existing
   individual drafts, submitted work, corrections, evidence downloads and campaign
   invitations before enabling shared use. Check that personal setup never selects
   a shared draft by user/model.
5. Smoke test with separate signed-in sessions: a host administrator, two assigned
   contributors, a host reader, an external reader and an external administrator.
   Create/convert, accept personal/organization invitations, self-assign and assign
   modules, read via Dashboard and standard flow, compete for one practice and
   concurrently save different practices with evidence. Revoke an assignment and
   own-organization access; old tokens must fail after restoration too. Submit
   with active editors and confirm unsaved work is visibly excluded, then exercise
   manual return/correction/resubmission. Verify automatic completion too.
6. Confirm Dashboard deduplicates overlapping grants and exact same-model instances
   open independently. `/organization` must contain only organization/member
   administration; old `/organization/assessments/{id}` bookmarks must redirect to
   that exact assessment. Unauthorized readers must still be denied.

Migration SQL and server concurrency/authorization are covered by disposable
PostgreSQL tests. Frontend checks exercise production session logic, occupied/lost
states and exact routing without a browser. Browser smoke testing remains a release
check when browser automation is unavailable. No application database migration or
deployment is performed by the implementation task.

Rollback requires the database backup and a matching application version. Do not
drop shared tables or replace shared assessments with personal drafts to run an old
frontend after collaborators have contributed.
