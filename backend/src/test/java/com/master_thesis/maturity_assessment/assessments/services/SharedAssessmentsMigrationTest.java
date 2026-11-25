package com.master_thesis.maturity_assessment.assessments.services;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.*;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

/** Executes the shipped SQL against representative populated V61 tables in a rolled-back schema. */
@EnabledIfEnvironmentVariable(named = "SHARED_MIGRATION_DB_URL", matches = ".+")
class SharedAssessmentsMigrationTest {
    Connection fixture() throws Exception {
        Connection connection = DriverManager.getConnection(System.getenv("SHARED_MIGRATION_DB_URL"),
            System.getenv().getOrDefault("SHARED_TEST_DB_USER", "renato-desktop"), "");
        connection.setAutoCommit(false); var sql = connection.createStatement();
        String schema = "shared_migration_" + UUID.randomUUID().toString().replace("-", "");
        sql.execute("CREATE SCHEMA " + schema); sql.execute("SET search_path TO " + schema);
        sql.execute("""
            CREATE TABLE organizations(id bigint PRIMARY KEY);
            CREATE TABLE users(id bigint PRIMARY KEY, organization_id bigint NOT NULL REFERENCES organizations(id));
            CREATE TABLE modules(id bigint PRIMARY KEY);
            CREATE TABLE practices(id bigint PRIMARY KEY);
            CREATE TABLE assessments(id bigint PRIMARY KEY, user_id bigint REFERENCES users(id), campaign_id bigint, status text);
            CREATE TABLE answers(id bigint PRIMARY KEY, assessment_id bigint REFERENCES assessments(id), value jsonb);
            CREATE TABLE evidence(id bigint PRIMARY KEY, assessment_id bigint REFERENCES assessments(id), path text);
            CREATE TABLE assessment_logs(id bigint PRIMARY KEY, assessment_id bigint, actor_user_id bigint, action text);
            INSERT INTO organizations VALUES (10), (20);
            INSERT INTO users VALUES (1,10), (2,10), (3,20);
            INSERT INTO modules VALUES (100);
            INSERT INTO practices VALUES (200), (201);
            INSERT INTO assessments VALUES (40,1,null,'DRAFT'), (41,2,99,'CHANGES_REQUESTED'), (42,3,null,'COMPLETED');
            INSERT INTO answers VALUES (50,40,'{"answer":"retained"}'), (51,41,'{"answer":"campaign"}');
            INSERT INTO evidence VALUES (60,40,'retained/blob.pdf'), (61,41,'campaign/blob.pdf');
            INSERT INTO assessment_logs VALUES (70,40,2,'ANSWER_CHANGED'), (71,41,2,'ASSESSMENT_SUBMITTED');
            """);
        sql.execute("ALTER TABLE assessment_logs ADD COLUMN occurred_at timestamptz DEFAULT now()");
        return connection;
    }
    void migrate(Connection connection) throws Exception {
        try (var input = getClass().getResourceAsStream("/db/migration/V62__shared_assessments.sql")) {
            assertNotNull(input); connection.createStatement().execute(new String(input.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        }
        try (var input = getClass().getResourceAsStream("/db/migration/V63__consolidate_consecutive_audit_edits.sql")) {
            assertNotNull(input); connection.createStatement().execute(new String(input.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        }
    }
    long number(Connection c, String query) throws Exception { try (var result = c.createStatement().executeQuery(query)) { assertTrue(result.next()); return result.getLong(1); } }
    @Test void backfillPreservesSeparateAssessmentsContentHistoryAndCampaignIdentity() throws Exception {
        try (Connection c = fixture()) {
            migrate(c);
            assertEquals(3, number(c, "SELECT count(*) FROM assessments WHERE shared = false AND metadata_revision = 0"));
            assertEquals(10, number(c, "SELECT assessed_organization_id FROM assessments WHERE id=40"));
            assertEquals(10, number(c, "SELECT assessed_organization_id FROM assessments WHERE id=41"));
            assertEquals(20, number(c, "SELECT assessed_organization_id FROM assessments WHERE id=42"));
            assertEquals(99, number(c, "SELECT campaign_id FROM assessments WHERE id=41 AND status='CHANGES_REQUESTED'"));
            assertEquals(2, number(c, "SELECT count(*) FROM answers WHERE id IN (50,51)"));
            assertEquals(1, number(c, "SELECT count(*) FROM evidence WHERE id=60 AND path='retained/blob.pdf'"));
            assertEquals(2, number(c, "SELECT actor_user_id FROM assessment_logs WHERE id=70"));
            assertEquals(10, number(c, "SELECT actor_organization_id FROM assessment_logs WHERE id=70"));
            assertEquals(99, number(c, "SELECT campaign_id FROM assessment_logs WHERE id=71"));
            assertEquals(0, number(c, "SELECT count(*) FROM assessment_module_assignments"));
            c.rollback();
        }
    }
    @Test void databaseConstraintsEnforceOneEditorPerPracticeAndOnePracticePerUser() throws Exception {
        try (Connection c = fixture()) {
            migrate(c); var sql = c.createStatement();
            sql.execute("INSERT INTO assessment_practice_sessions(assessment_id,practice_id,editor_id,token,expires_at) VALUES (40,200,1,'one',now()+interval '90 seconds')");
            Savepoint before = c.setSavepoint();
            assertThrows(SQLException.class, () -> sql.execute("INSERT INTO assessment_practice_sessions(assessment_id,practice_id,editor_id,token,expires_at) VALUES (40,200,2,'two',now()+interval '90 seconds')"));
            c.rollback(before); before = c.setSavepoint();
            assertThrows(SQLException.class, () -> sql.execute("INSERT INTO assessment_practice_sessions(assessment_id,practice_id,editor_id,token,expires_at) VALUES (41,201,1,'two',now()+interval '90 seconds')"));
            c.rollback(before); before = c.setSavepoint();
            assertThrows(SQLException.class, () -> sql.execute("INSERT INTO assessment_collaboration_grants(assessment_id,email,organization_id,status,expires_at,created_at) VALUES (40,'person@example.test',20,'PENDING',now(),now())"));
            c.rollback(before); before = c.setSavepoint();
            assertThrows(SQLException.class, () -> sql.execute("INSERT INTO assessments(id,user_id,status) VALUES (43,1,'DRAFT')"));
            c.rollback(before); c.rollback();
        }
    }
    @Test void ownerlessLegacyDataRequiresReconciliationInsteadOfInventingASubject() throws Exception {
        try (Connection c = fixture()) {
            c.createStatement().execute("INSERT INTO assessments VALUES (43,null,null,'DRAFT')");
            assertThrows(SQLException.class, () -> migrate(c)); c.rollback();
        }
    }
}
