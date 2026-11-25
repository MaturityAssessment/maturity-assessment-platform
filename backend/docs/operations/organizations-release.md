# Organizations and membership release

The implementation adds V61 and requires coordinated backend/frontend release.
Do not use Hibernate `update` to upgrade populated databases. Do not replay V43;
its historical reset deletes campaign data. This change has not been deployed or
run against an application database by the implementation work.

## Existing database upgrade

1. Take the usual database/evidence-storage backup and rehearse on its disposable
   copy. Record user IDs/emails, assessment/evidence IDs/counts, lifecycle statuses
   and audit attribution for comparison.
2. Run [organization-preflight.sql](organization-preflight.sql), which is read-only.
   Reconcile missing legacy names with their account holders/platform administrator.
   Review spelling variants without fuzzy-merging them. Resolve duplicate normalized
   emails without moving accounts. Organizations with no approved members require
   legitimate administrator succession/reconciliation; do not automatically approve
   pending users or invent organization names merely to clear the report.
3. Keep the current application version in place until reconciliation is complete.
   Schedule the upgrade without concurrent old-version registration/provisioning.
   V61 repeats its missing-name/pending-only checks and fails transactionally with
   affected IDs/names if unresolved. A normalized-email conflict also aborts the
   transaction. Resolve findings in the legacy system and retry; do not skip V61.
4. Apply V61 through the application's normal Flyway-managed upgrade procedure.
   It groups exact trimmed, case-insensitive names and creates stable organization
   IDs. All existing approved accounts receive organization administrator privileges
   and active organization access. Pending accounts remain pending/requested.
   Separate assessments are retained. The legacy name column remains provenance;
   API organization names become derived from the referenced organization.
5. Verify the before/after IDs, instance counts, lifecycle states, evidence paths and
   audit actors. Check required organization references, generated normalized name/
   email uniqueness, fixed-affiliation trigger, and pending/approved member grants.
   Campaign membership user links and composite assessment ownership constraints
   remain; new email invitations may have a null user until the recipient registers.
6. Start the matching backend/frontend and verify founder approval, self-selection,
   membership invitation acceptance, restricted status, revocation/download denial
   and a retained campaign invitation link. Once organization-free account creation
   is disabled, all supported creation paths require affiliation.

The one-time legacy administrator/access promotion is confined to V61. It is not a
fallback for later signups. Existing emails/IDs, assessments, evidence and audit
attribution are preserved; no assessment instances are combined.

## Fresh database

Follow [Getting Started](../../../GETTING_STARTED.md) for the repository's explicit
fresh-schema bootstrap; historical migrations do not form an empty-database
baseline. Organization identity, required user affiliation and generated normalized
uniqueness are included in the entity schema. Register the first account using
**Create an organization**, then use the updated first-administrator bootstrap SQL.
Application profile/registration operations cannot reassign affiliation; V61 adds
the database trigger for migrated installations as an additional safeguard.

## Rehearsal and tests

Use a dedicated disposable PostgreSQL database, never an application database:

```bash
ORGANIZATIONS_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55439/organizations_test \
ORGANIZATIONS_TEST_DB_USER=postgres \
./mvnw -Dtest=OrganizationIntegrationTest,OrganizationMigrationTest test
```

Run from `backend/`. The integration test creates/drops its schema. Migration tests
use separate temporary schemas and roll their fixtures back. They exercise the
actual V61 script with approved/pending and missing/variant-name records, retained
assessment/evidence/audit identities, required/immutable affiliation and existing
campaign ownership constraints. Application tests include concurrent administrator
changes, competing registrations, independent approvals and retained-token access.
