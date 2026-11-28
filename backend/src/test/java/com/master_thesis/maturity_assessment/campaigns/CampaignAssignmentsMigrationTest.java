package com.master_thesis.maturity_assessment.campaigns;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

/** Actual V64 SQL, preserving representative V63 records and composite foreign keys. */
@EnabledIfEnvironmentVariable(named="SHARED_MIGRATION_DB_URL", matches=".+")
class CampaignAssignmentsMigrationTest {
    Connection fixture() throws Exception {
        Connection c = DriverManager.getConnection(System.getenv("SHARED_MIGRATION_DB_URL"), System.getenv().getOrDefault("SHARED_TEST_DB_USER", "renato-desktop"), "");
        c.setAutoCommit(false); var sql = c.createStatement();
        String schema = "campaign_migration_" + UUID.randomUUID().toString().replace("-", "");
        sql.execute("CREATE SCHEMA " + schema); sql.execute("SET search_path TO " + schema);
        sql.execute("""
            CREATE TABLE organizations(id bigint PRIMARY KEY);
            CREATE TABLE users(id bigint PRIMARY KEY, organization_id bigint REFERENCES organizations(id));
            CREATE TABLE maturity_models(id bigint PRIMARY KEY);
            CREATE TABLE campaigns(id bigint PRIMARY KEY, name text, maturity_model_id bigint REFERENCES maturity_models(id),
                ends_at timestamptz NOT NULL, created_at timestamptz DEFAULT now(), UNIQUE(id,maturity_model_id));
            CREATE TABLE campaign_participants(id bigint PRIMARY KEY, campaign_id bigint NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
                email varchar(255) NOT NULL, user_id bigint REFERENCES users(id), revoked_at timestamptz, updated_at timestamptz DEFAULT now(),
                UNIQUE(campaign_id,user_id), UNIQUE(id,user_id), UNIQUE(id,campaign_id));
            CREATE UNIQUE INDEX campaign_email ON campaign_participants(campaign_id,lower(email));
            CREATE TABLE assessments(id bigint PRIMARY KEY, user_id bigint REFERENCES users(id), campaign_id bigint,
                campaign_participant_id bigint UNIQUE, maturity_model_id bigint, shared boolean NOT NULL DEFAULT false,
                assessed_organization_id bigint REFERENCES organizations(id), status text,
                FOREIGN KEY(campaign_id,maturity_model_id) REFERENCES campaigns(id,maturity_model_id),
                FOREIGN KEY(campaign_participant_id,campaign_id) REFERENCES campaign_participants(id,campaign_id),
                FOREIGN KEY(campaign_participant_id,user_id) REFERENCES campaign_participants(id,user_id));
            CREATE TABLE answers(id bigint PRIMARY KEY, assessment_id bigint REFERENCES assessments(id), value text);
            CREATE TABLE evidence(id bigint PRIMARY KEY, assessment_id bigint REFERENCES assessments(id), path text);
            CREATE TABLE assessment_logs(id bigint PRIMARY KEY, assessment_id bigint REFERENCES assessments(id), actor_user_id bigint, action text);
            INSERT INTO organizations VALUES (10),(20);
            INSERT INTO users VALUES (1,10),(2,10),(3,20),(4,20);
            INSERT INTO maturity_models VALUES (100),(101);
            INSERT INTO campaigns(id,name,maturity_model_id,ends_at) VALUES (5,'Existing',100,now()+interval '1 day'), (6,'Other',100,now()+interval '1 day');
            INSERT INTO campaign_participants(id,campaign_id,email,user_id,revoked_at) VALUES
                (11,5,'one@example.test',1,null),(12,5,'two@example.test',2,null),(13,5,'unregistered@example.test',null,null),(14,5,'revoked@example.test',3,now());
            INSERT INTO assessments VALUES (21,1,5,11,100,false,10,'COMPLETED'),(22,2,5,12,100,false,10,'CHANGES_REQUESTED'),(23,3,null,null,100,false,20,'DRAFT');
            INSERT INTO answers VALUES (31,21,'Retained'),(32,22,'Separate');
            INSERT INTO evidence VALUES (41,21,'retained.pdf'),(42,22,'separate.pdf');
            INSERT INTO assessment_logs VALUES (51,21,1,'SUBMITTED'),(52,22,2,'RETURNED');
            """);
        try(var input = getClass().getResourceAsStream("/db/migration/V64__campaign_assignments.sql")) { assertNotNull(input); sql.execute(new String(input.readAllBytes(), StandardCharsets.UTF_8)); }
        return c;
    }
    long number(Connection c, String query) throws Exception { try(var rows=c.createStatement().executeQuery(query)) { assertTrue(rows.next()); return rows.getLong(1); } }
    void rejects(Connection c, String command) throws Exception {
        var before = c.setSavepoint(); SQLException failure = assertThrows(SQLException.class, () -> c.createStatement().execute(command));
        assertTrue(failure.getSQLState().startsWith("23"), failure.toString()); c.rollback(before);
    }
    @Test void campaignProfileMigrationPreservesExistingIdentitiesAndResults() throws Exception {
        try(Connection c=fixture()) {
            try(var input=getClass().getResourceAsStream("/db/migration/V65__campaign_target_profiles.sql")) { assertNotNull(input); c.createStatement().execute(new String(input.readAllBytes(),StandardCharsets.UTF_8)); }
            assertEquals(2,number(c,"SELECT count(*) FROM campaigns WHERE target_profile IS NULL AND profile_revision=0"));
            assertEquals(3,number(c,"SELECT count(*) FROM assessments WHERE target_profile IS NULL"));
            assertEquals(1,number(c,"SELECT count(*) FROM assessments WHERE id=21 AND status='COMPLETED'"));
            c.createStatement().execute("UPDATE campaigns SET target_profile='{\"id\":\"custom\",\"name\":\"Target\",\"requirements\":[]}',profile_revision=1 WHERE id=5");
            assertEquals(1,number(c,"SELECT profile_revision FROM campaigns WHERE id=5"));assertEquals(2,number(c,"SELECT count(*) FROM evidence"));assertEquals(2,number(c,"SELECT count(*) FROM assessment_logs"));c.rollback();
        }
    }
    @Test void existingCampaignsRetainIdsSeparateInstancesContentAndUnstartedInvitations() throws Exception {
        try(Connection c=fixture()) {
            assertEquals(2,number(c,"SELECT count(*) FROM campaigns WHERE mode='INDIVIDUAL'"));
            assertEquals(2,number(c,"SELECT count(*) FROM campaign_participants WHERE invitation_status='ACCEPTED' AND id IN (11,12)"));
            assertEquals(1,number(c,"SELECT count(*) FROM campaign_participants WHERE id=13 AND user_id IS NULL AND invitation_status='PENDING'"));
            assertEquals(1,number(c,"SELECT count(*) FROM campaign_participants WHERE id=14 AND invitation_status='REVOKED'"));
            assertEquals(4,number(c,"SELECT count(*) FROM campaign_invitation_recipients"));
            assertEquals(2,number(c,"SELECT count(*) FROM assessments WHERE campaign_id=5 AND assessed_organization_id=10"));
            assertEquals(2,number(c,"SELECT count(*) FROM answers WHERE id IN (31,32)")); assertEquals(2,number(c,"SELECT count(*) FROM evidence WHERE id IN (41,42)"));
            assertEquals(2,number(c,"SELECT actor_user_id FROM assessment_logs WHERE id=52")); c.rollback();
        }
    }
    @Test void sharedOrganizationTargetsAndFreshAssessmentsKeepExistingCompositeConstraints() throws Exception {
        try(Connection c=fixture()) { var sql=c.createStatement();
            sql.execute("INSERT INTO campaigns(id,name,maturity_model_id,ends_at,mode) VALUES(7,'Shared',100,now()+interval '1 day','SHARED_ORGANIZATION')");
            sql.execute("INSERT INTO campaign_participants(id,campaign_id,organization_id,user_id,invitation_status) VALUES(15,7,20,3,'ACCEPTED')");
            sql.execute("INSERT INTO assessments VALUES(24,3,7,15,100,true,20,'DRAFT')");
            rejects(c,"INSERT INTO campaign_participants(id,campaign_id,organization_id) VALUES(16,7,20)");
            rejects(c,"INSERT INTO assessments VALUES(25,3,7,15,100,true,20,'DRAFT')");
            rejects(c,"INSERT INTO assessments VALUES(25,4,7,15,100,true,20,'DRAFT')");
            rejects(c,"UPDATE assessments SET assessed_organization_id=10 WHERE id=24");
            rejects(c,"UPDATE assessments SET shared=false WHERE id=24");
            rejects(c,"UPDATE assessments SET maturity_model_id=101 WHERE id=24"); c.rollback();
        }
    }
    @Test void fixedConfigurationMixedTargetsAndReusingExistingWorkAreRejected() throws Exception {
        try(Connection c=fixture()) {
            rejects(c,"UPDATE campaigns SET mode='SHARED_ORGANIZATION' WHERE id=5");
            rejects(c,"UPDATE campaigns SET maturity_model_id=101 WHERE id=5");
            rejects(c,"UPDATE campaigns SET ends_at=ends_at-interval '1 hour' WHERE id=5");
            rejects(c,"INSERT INTO campaign_participants(id,campaign_id,organization_id) VALUES(15,5,20)");
            rejects(c,"UPDATE campaign_participants SET email='replacement@example.test' WHERE id=13");
            rejects(c,"UPDATE assessments SET campaign_id=5,campaign_participant_id=13 WHERE id=23");
            rejects(c,"UPDATE assessments SET campaign_id=null,campaign_participant_id=null WHERE id=21");
            c.createStatement().execute("UPDATE campaigns SET ends_at=ends_at+interval '1 day' WHERE id=5"); c.rollback();
        }
    }

    @Test void retainedRejectionMigrationPreservesHistoryAndPreventsIdentityRelease() throws Exception {
        try (Connection c=fixture()) {
            c.createStatement().execute("""
                ALTER TABLE users ADD COLUMN email varchar(255);
                ALTER TABLE users ADD COLUMN normalized_email varchar(255) GENERATED ALWAYS AS (lower(btrim(email))) STORED UNIQUE;
                ALTER TABLE users ADD COLUMN approval_status varchar(255) NOT NULL DEFAULT 'APPROVED';
                ALTER TABLE users ADD CONSTRAINT legacy_approval_check CHECK (approval_status IN ('PENDING','APPROVED'));
                UPDATE users SET email=CASE id WHEN 1 THEN 'one@example.test' WHEN 2 THEN 'two@example.test' WHEN 3 THEN 'three@example.test' ELSE 'four@example.test' END;
                CREATE TABLE organization_invitations(id bigint PRIMARY KEY,status varchar(16) CHECK(status IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED')));
                CREATE TABLE assessment_collaboration_grants(id bigint PRIMARY KEY,status varchar(20) CHECK(status IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED')));
                """);
            for(String migration: java.util.List.of("V65__campaign_target_profiles.sql","V66__retained_account_rejection.sql")) {
                try(var input=getClass().getResourceAsStream("/db/migration/"+migration)) { assertNotNull(input); c.createStatement().execute(new String(input.readAllBytes(),StandardCharsets.UTF_8)); }
            }
            assertEquals(4,number(c,"SELECT count(*) FROM users WHERE rejected_at IS NULL AND approval_status='APPROVED'"));
            assertEquals(4,number(c,"SELECT count(*) FROM campaign_participants WHERE recipient_rejected=false"));
            assertEquals(2,number(c,"SELECT count(*) FROM evidence")); assertEquals(2,number(c,"SELECT count(*) FROM assessment_logs"));
            c.createStatement().execute("UPDATE users SET approval_status='REJECTED',rejected_at=now(),rejected_by_user_id=1 WHERE id=4");
            rejects(c,"DELETE FROM users WHERE id=4");
            rejects(c,"UPDATE users SET email='released@example.test' WHERE id=4");
            rejects(c,"UPDATE users SET approval_status='APPROVED' WHERE id=4");
            rejects(c,"UPDATE users SET rejected_by_user_id=2 WHERE id=4");
            rejects(c,"INSERT INTO users(id,email,organization_id) VALUES(5,' FOUR@EXAMPLE.TEST ',20)");
            c.createStatement().execute("UPDATE campaign_participants SET user_id=4,recipient_rejected=true,invitation_status='ACCOUNT_REJECTED' WHERE id=13");
            rejects(c,"UPDATE campaign_participants SET user_id=null WHERE id=13");
            c.createStatement().execute("INSERT INTO organization_invitations(id,status,recipient_user_id) VALUES(1,'ACCOUNT_REJECTED',4); INSERT INTO assessment_collaboration_grants(id,status,recipient_user_id) VALUES(1,'ACCOUNT_REJECTED',4)");
            rejects(c,"UPDATE organization_invitations SET recipient_user_id=1 WHERE id=1");
            rejects(c,"UPDATE assessment_collaboration_grants SET recipient_user_id=null WHERE id=1");
            assertEquals(4,number(c,"SELECT count(*) FROM campaign_invitation_recipients"));
            assertEquals(4,number(c,"SELECT count(*) FROM campaign_participants")); c.rollback();
        }
    }
}
