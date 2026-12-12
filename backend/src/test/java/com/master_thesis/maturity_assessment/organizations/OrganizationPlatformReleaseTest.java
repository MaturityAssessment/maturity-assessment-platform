package com.master_thesis.maturity_assessment.organizations;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.*;
import java.sql.*;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Real Flyway and pg_dump/pg_restore, confined to a random schema in a disposable DB.
 * This representative V67 surface is not a copy of the deployed baseline.
 */
@EnabledIfEnvironmentVariable(named = "ORGANIZATIONS_TEST_DB_URL", matches = ".+")
class OrganizationPlatformReleaseTest {
    @TempDir Path work;
    final OrganizationCampaignMigrationTest campaign = new OrganizationCampaignMigrationTest();
    final AssessmentWorkflowMigrationTest support = campaign.workflow;
    final String url = System.getenv("ORGANIZATIONS_TEST_DB_URL");
    final String user = System.getenv().getOrDefault("ORGANIZATIONS_TEST_DB_USER", "postgres");
    final List<String> migrations = List.of("V68__organization_ownership_foundation.sql",
        "V69__organization_assessment_workflow.sql", "V70__module_collaboration.sql",
        "V71__reviewed_account_deletion.sql", "V72__organization_campaign_lifecycle.sql",
        "V73__reviewed_member_imports.sql");

    Flyway flyway(String schema, String location, String target) {
        return Flyway.configure().dataSource(url, user, "").schemas(schema).defaultSchema(schema)
            .locations(location).target(target).baselineVersion("67").load();
    }

    // Exclude only documented cutover fields; retain every other assessment field,
    // response/review, score, profile, timestamp, file path and original audit event.
    String retained(Connection c) throws Exception {
        return support.value(c, """
            SELECT jsonb_build_object(
              'assessments',(SELECT jsonb_agg(to_jsonb(a)-ARRAY['name','shared','module_assignments_enabled',
                'collaboration_revision','creator_user_id_snapshot','creator_name_snapshot','creator_email_snapshot',
                'creator_organization_id_snapshot','creator_organization_name_snapshot'] ORDER BY id) FROM assessments a),
              'reviews',(SELECT jsonb_agg(to_jsonb(q) ORDER BY id) FROM question_evaluations q),
              'scores',(SELECT jsonb_agg(to_jsonb(d) ORDER BY id) FROM dimension_results d),
              'evidence',(SELECT jsonb_agg(to_jsonb(e)-ARRAY['uploader_user_id_snapshot','uploader_name_snapshot',
                'uploader_email_snapshot'] ORDER BY id) FROM evidence e),
              'audit',(SELECT jsonb_agg(to_jsonb(l) ORDER BY id) FROM assessment_logs l))::text
            """);
    }

    void command(String... args) throws Exception {
        Path log = work.resolve("postgres-tools.log");
        ProcessBuilder builder = new ProcessBuilder(args).redirectErrorStream(true).redirectOutput(log.toFile());
        builder.environment().put("PGPASSWORD", "");
        Process process = builder.start();
        assertTrue(process.waitFor(60, java.util.concurrent.TimeUnit.SECONDS), "PostgreSQL tool timed out");
        assertEquals(0, process.exitValue(), Files.readString(log));
    }

    void preflight(String schema) throws Exception {
        command("psql", "--dbname=" + url.substring(5), "--username=" + user, "--no-password",
            "-X", "-v", "ON_ERROR_STOP=1", "-c", "SET search_path TO " + schema,
            "-f", Path.of("docs/operations/organization-platform-update-preflight.sql").toAbsolutePath().toString());
    }

    @Test void populatedFlywayUpgradeFailureRetryAndPairedRecovery() throws Exception { rehearse(true); }
    @Test void emptySupportedSurfaceUpgradesThroughFlyway() throws Exception { rehearse(false); }

    void rehearse(boolean populated) throws Exception {
        String schema = null;
        try (Connection c = support.fixture(populated)) {
            schema = support.value(c, "SELECT current_schema()");
            // Reuse feature fixtures, assembling their legacy columns before any new SQL.
            support.extendFixture(c, populated);
            campaign.deletion.collaboration.extendFixture(c, populated);
            campaign.extendFixture(c, populated);
            new MemberImportMigrationTest().consentColumns(c);
            c.createStatement().execute("""
                ALTER TABLE organization_invitations ADD COLUMN status text DEFAULT 'PENDING';
                ALTER TABLE assessment_collaboration_grants ADD COLUMN status text DEFAULT 'ACCEPTED';
                """);
            String before = retained(c);
            c.commit();
            c.setAutoCommit(true);
            c.createStatement().execute("SET search_path TO " + schema);
            var original = flyway(schema, "classpath:db/migration", "73");
            original.baseline(); // Synthetic V67 marker, never a deployment baselining recipe.
            preflight(schema);
            Path backup = work.resolve("v67.dump");
            command("pg_dump", "--dbname=" + url.substring(5), "--username=" + user,
                "--no-password", "--format=custom", "--schema=" + schema, "--file=" + backup);
            Path files = Files.createDirectories(work.resolve("evidence/preserved"));
            Path evidence = files.resolve("original.pdf");
            byte[] bytes = "Disposable retained evidence\n".getBytes(java.nio.charset.StandardCharsets.UTF_8);
            Files.write(evidence, bytes);
            Path fileBackup = work.resolve("evidence.tar");
            command("tar", "-cf", fileBackup.toString(), "-C", work.resolve("evidence").toString(), ".");

            assertEquals(5, flyway(schema, "classpath:db/migration", "72").migrate().migrationsExecuted);
            Path broken = Files.createDirectory(work.resolve("broken"));
            for (String name : migrations) Files.writeString(broken.resolve(name), support.resource(name)
                + (name.startsWith("V73") ? "\nSELECT 1/0;\n" : ""));
            String failedSchema = schema;
            assertThrows(org.flywaydb.core.api.FlywayException.class,
                () -> flyway(failedSchema, "filesystem:" + broken, "73").migrate());
            assertNull(support.value(c, "SELECT to_regclass('member_import_batches')"));
            assertEquals("72", support.value(c, "SELECT max(version::int) FROM flyway_schema_history"));
            assertEquals(1, original.migrate().migrationsExecuted);
            original.validate();
            assertEquals(0, original.migrate().migrationsExecuted);
            preflight(schema);
            assertEquals(before, retained(c));
            assertEquals("0", support.value(c, "SELECT count(*) FROM assessment_practice_sessions WHERE token IS NOT NULL"));
            assertEquals("0", support.value(c, "SELECT count(*) FROM assessments WHERE user_id IS NOT NULL AND creator_user_id_snapshot IS DISTINCT FROM user_id"));
            if (populated) {
                assertEquals("8", support.value(c, "SELECT count(*) FROM assessment_name_migration_map"));
                assertEquals("2", support.value(c, "SELECT count(*) FROM assessment_module_contributors"));
                assertEquals("3", support.value(c, "SELECT frozen_summary#>>'{results,requestedAssignmentCount}' FROM campaigns WHERE id=20"));
                assertEquals("t", support.value(c, "SELECT historical_target_unresolved FROM campaign_participants WHERE id=32"));
                assertEquals("2", support.value(c, "SELECT count(*) FROM campaign_participants WHERE historical_organization_id=1"));
            }
            assertArrayEquals(bytes, Files.readAllBytes(evidence));

            // Restore the paired PRE-cutover schema/files, including the original lease.
            c.createStatement().execute("DROP SCHEMA " + schema + " CASCADE");
            Files.delete(evidence);
            command("pg_restore", "--dbname=" + url.substring(5), "--username=" + user,
                "--no-password", "--exit-on-error", "--no-owner", backup.toString());
            command("tar", "-xf", fileBackup.toString(), "-C", work.resolve("evidence").toString());
            assertEquals(before, retained(c));
            assertArrayEquals(bytes, Files.readAllBytes(evidence));
            assertEquals("67", support.value(c, "SELECT max(version::int) FROM flyway_schema_history"));
            assertNull(support.value(c, "SELECT to_regclass('member_import_batches')"));
            assertEquals(6, original.migrate().migrationsExecuted);
            original.validate();
            assertEquals(before, retained(c));
        } finally {
            if (schema != null) try (Connection cleanup = DriverManager.getConnection(url, user, "")) {
                cleanup.createStatement().execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
            }
        }
    }
}
