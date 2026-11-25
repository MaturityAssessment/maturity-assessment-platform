package com.master_thesis.maturity_assessment.organizations;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

/** Uses temporary, rolled-back schemas in an explicitly supplied disposable database. */
@EnabledIfEnvironmentVariable(named = "ORGANIZATIONS_TEST_DB_URL", matches = ".+")
class OrganizationMigrationTest {
    private Connection connection() throws Exception {
        Connection connection = DriverManager.getConnection(System.getenv("ORGANIZATIONS_TEST_DB_URL"),
            System.getenv().getOrDefault("ORGANIZATIONS_TEST_DB_USER", "postgres"), "");
        connection.setAutoCommit(false);
        String schema = "org_upgrade_" + UUID.randomUUID().toString().replace("-", "");
        connection.createStatement().execute("CREATE SCHEMA " + schema + "; SET LOCAL search_path TO " + schema);
        connection.createStatement().execute("""
            CREATE TABLE users(id BIGINT PRIMARY KEY, email TEXT, organization_name TEXT, approval_status TEXT);
            CREATE TABLE campaign_participants(id BIGINT PRIMARY KEY, campaign_id BIGINT, user_id BIGINT NOT NULL REFERENCES users(id), UNIQUE(id,user_id), UNIQUE(campaign_id,user_id));
            CREATE TABLE assessments(id BIGINT PRIMARY KEY, user_id BIGINT REFERENCES users(id), campaign_participant_id BIGINT, status TEXT, answers JSONB,
              FOREIGN KEY(campaign_participant_id,user_id) REFERENCES campaign_participants(id,user_id));
            CREATE TABLE evidence(id BIGINT PRIMARY KEY, assessment_id BIGINT REFERENCES assessments(id), uploaded_by_user_id BIGINT REFERENCES users(id), file_path TEXT);
            CREATE TABLE assessment_logs(id BIGINT PRIMARY KEY, assessment_id BIGINT, actor_user_id BIGINT, action TEXT);
            """);
        return connection;
    }
    private String migration() throws Exception {
        try (var input = getClass().getResourceAsStream("/db/migration/V61__organizations_and_membership.sql")) {
            assertNotNull(input); return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
    private long number(Connection connection, String sql) throws Exception {
        try (var statement = connection.createStatement(); var result = statement.executeQuery(sql)) { result.next(); return result.getLong(1); }
    }
    private String value(Connection connection, String sql) throws Exception {
        try (var statement = connection.createStatement(); var result = statement.executeQuery(sql)) { result.next(); return result.getString(1); }
    }
    private void rejects(Connection connection, String sql, String sqlState) throws Exception {
        Savepoint savepoint = connection.setSavepoint();
        try { assertEquals(sqlState, assertThrows(SQLException.class, () -> connection.createStatement().execute(sql)).getSQLState()); }
        finally { connection.rollback(savepoint); }
    }
    @Test void backfillPreservesIdentityInstancesEvidenceStateAndAuditAndOnlyGrantsApprovedMembers() throws Exception {
        try (Connection connection = connection()) {
            try {
                connection.createStatement().execute("""
                    INSERT INTO users VALUES (11,'first@example.test',' ACME ','APPROVED'),(12,'second@example.test','acme','APPROVED'),
                      (13,'pending@example.test','Acme','PENDING'),(14,'variant@example.test','Acme Inc.','APPROVED');
                    INSERT INTO campaign_participants VALUES (301,201,11);
                    INSERT INTO assessments VALUES (101,11,NULL,'DRAFT','{"q":true}'),(102,12,NULL,'CHANGES_REQUESTED','{"q":false}'),(103,11,301,'COMPLETED','{"q":42}');
                    INSERT INTO evidence VALUES (501,101,11,'original/file.pdf'),(502,102,12,'original/second.pdf');
                    INSERT INTO assessment_logs VALUES (601,102,12,'ANSWER_UPDATED');
                    """);
                connection.createStatement().execute(migration());
                assertEquals(2, number(connection, "SELECT count(*) FROM organizations"));
                assertEquals(4, number(connection, "SELECT count(*) FROM users"));
                assertEquals(3, number(connection, "SELECT count(*) FROM users WHERE organization_administrator AND organization_access='ACTIVE'"));
                assertEquals(1, number(connection, "SELECT count(*) FROM users WHERE id=13 AND approval_status='PENDING' AND NOT organization_administrator AND organization_access='REQUESTED'"));
                assertEquals(1, number(connection, "SELECT count(DISTINCT organization_id) FROM users WHERE id IN (11,12,13)"));
                assertEquals(3, number(connection, "SELECT count(*) FROM assessments"));
                assertEquals("CHANGES_REQUESTED", value(connection, "SELECT status FROM assessments WHERE id=102"));
                assertEquals("false", value(connection, "SELECT answers->>'q' FROM assessments WHERE id=102"));
                assertEquals("original/file.pdf", value(connection, "SELECT file_path FROM evidence WHERE id=501"));
                assertEquals(12, number(connection, "SELECT actor_user_id FROM assessment_logs WHERE id=601"));
                assertEquals(11, number(connection, "SELECT user_id FROM campaign_participants WHERE id=301"));
                assertEquals("first@example.test", value(connection, "SELECT email FROM users WHERE id=11"));
                rejects(connection, "INSERT INTO users(id,email,approval_status) VALUES (20,'missing@example.test','PENDING')", "23502");
                rejects(connection, "UPDATE users SET organization_id=(SELECT organization_id FROM users WHERE id=14) WHERE id=11", "23514");
                rejects(connection, "INSERT INTO organizations(name) VALUES (' aCmE ')", "23505");
                rejects(connection, "INSERT INTO users(id,email,approval_status,organization_id) SELECT 20,' FIRST@EXAMPLE.TEST ','PENDING',organization_id FROM users WHERE id=11", "23505");
                // New campaign invitations can remain unclaimed, without creating a user.
                connection.createStatement().execute("INSERT INTO campaign_participants VALUES (302,201,NULL)");
                assertEquals(4, number(connection, "SELECT count(*) FROM users"));
                // Existing composite ownership constraints still reject wrong-account attachments.
                rejects(connection, "INSERT INTO assessments VALUES (104,12,301,'DRAFT','{}')", "23503");
                connection.createStatement().execute("INSERT INTO users(id,email,approval_status,organization_id) SELECT 21,'future@example.test','APPROVED',organization_id FROM users WHERE id=11");
                assertNull(value(connection, "SELECT organization_name FROM users WHERE id=21"));
                assertEquals("REQUESTED", value(connection, "SELECT organization_access FROM users WHERE id=21"));
                assertEquals(0, number(connection, "SELECT count(*) FROM users WHERE id=21 AND organization_administrator"));
            } finally { connection.rollback(); }
        }
    }
    @Test void unresolvedNamesAndOrganizationsWithoutApprovedMembersStopBeforeAnyBackfill() throws Exception {
        try (Connection connection = connection()) {
            try {
                connection.createStatement().execute("INSERT INTO users VALUES (21,'missing@example.test','  ','APPROVED'),(22,'pending@example.test','Pending only','PENDING')");
                Savepoint savepoint = connection.setSavepoint();
                SQLException failure = assertThrows(SQLException.class, () -> connection.createStatement().execute(migration()));
                assertTrue(failure.getMessage().contains("21")); assertTrue(failure.getMessage().contains("pending only"));
                connection.rollback(savepoint);
                assertNull(value(connection, "SELECT to_regclass(current_schema() || '.organizations')"));
                assertEquals(2, number(connection, "SELECT count(*) FROM users"));
                assertEquals("PENDING", value(connection, "SELECT approval_status FROM users WHERE id=22"));
            } finally { connection.rollback(); }
        }
    }
    @Test void freshEmptyDatabaseMigratesWithoutInventingOrganizations() throws Exception {
        try (Connection connection = connection()) {
            try { connection.createStatement().execute(migration()); assertEquals(0, number(connection, "SELECT count(*) FROM organizations")); }
            finally { connection.rollback(); }
        }
    }
}
