package com.master_thesis.maturity_assessment.organizations;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

/** Representative V67 upgrade surface, including its real creator/composite constraints.
 * Every schema is rolled back in an explicitly disposable database; never V43's reset.
 */
@EnabledIfEnvironmentVariable(named="ORGANIZATIONS_TEST_DB_URL", matches=".+")
class OwnershipFoundationMigrationTest {
    Connection fixture(boolean populated) throws Exception {
        Connection c=DriverManager.getConnection(System.getenv("ORGANIZATIONS_TEST_DB_URL"),
            System.getenv().getOrDefault("ORGANIZATIONS_TEST_DB_USER","postgres"),"");
        c.setAutoCommit(false);
        String schema="fnd_"+UUID.randomUUID().toString().replace("-","");
        c.createStatement().execute("CREATE SCHEMA "+schema+"; SET LOCAL search_path TO "+schema);
        c.createStatement().execute("""
            CREATE TABLE organizations(id bigint PRIMARY KEY,name varchar(255) NOT NULL,normalized_name text GENERATED ALWAYS AS(lower(btrim(name))) STORED UNIQUE);
            CREATE TABLE users(id bigint PRIMARY KEY,name varchar(255),email varchar(255) UNIQUE,organization_id bigint NOT NULL REFERENCES organizations(id),approval_status text,rejected_at timestamptz,rejected_by_user_id bigint);
            CREATE TABLE campaigns(id bigint PRIMARY KEY,mode text,name text,created_by_user_id bigint NOT NULL REFERENCES users(id));
            CREATE TABLE campaign_participants(id bigint PRIMARY KEY,campaign_id bigint REFERENCES campaigns(id),user_id bigint REFERENCES users(id),organization_id bigint REFERENCES organizations(id),email text,invitation_status text,revoked_at timestamptz,UNIQUE(id,user_id));
            CREATE TABLE assessments(id bigint PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id),assessed_organization_id bigint NOT NULL REFERENCES organizations(id),campaign_id bigint,campaign_participant_id bigint,maturity_model_id bigint,shared boolean,status text,answers jsonb,
                CONSTRAINT fk_assessment_participant_user FOREIGN KEY(campaign_participant_id,user_id) REFERENCES campaign_participants(id,user_id),
                CONSTRAINT ck_assessments_respondent_owner CHECK(user_id IS NOT NULL));
            CREATE TABLE evidence(id bigint PRIMARY KEY,assessment_id bigint REFERENCES assessments(id),uploaded_by_user_id bigint NOT NULL REFERENCES users(id),file_path text);
            CREATE TABLE assessment_logs(id bigint PRIMARY KEY,assessment_id bigint,actor_user_id bigint,actor_name text);
            CREATE TABLE maturity_models(id bigint PRIMARY KEY,created_by_user_id bigint REFERENCES users(id) ON DELETE SET NULL);
            CREATE TABLE assessment_module_assignments(id bigint PRIMARY KEY,user_id bigint REFERENCES users(id));
            CREATE TABLE assessment_practice_sessions(id bigint PRIMARY KEY,editor_id bigint REFERENCES users(id),token text,expires_at timestamptz,CHECK((editor_id IS NULL AND token IS NULL AND expires_at IS NULL) OR (editor_id IS NOT NULL AND token IS NOT NULL AND expires_at IS NOT NULL)));
            CREATE TABLE organization_invitations(id bigint PRIMARY KEY,recipient_user_id bigint REFERENCES users(id));
            CREATE TABLE assessment_collaboration_grants(id bigint PRIMARY KEY,recipient_user_id bigint REFERENCES users(id),accepted_by bigint REFERENCES users(id));
            """);
        String v64=resource("V64__campaign_assignments.sql");
        c.createStatement().execute(v64.substring(v64.indexOf("CREATE FUNCTION validate_campaign_assignment()"),v64.indexOf("-- Shared assignments")));
        String v66=resource("V66__retained_account_rejection.sql");
        c.createStatement().execute(v66.substring(v66.indexOf("CREATE FUNCTION protect_rejected_account_identity()")));
        if(populated)c.createStatement().execute("""
            INSERT INTO organizations VALUES(1,'Host'),(2,'Historical guest');
            INSERT INTO users VALUES(10,'Creator','creator@example.test',2,'APPROVED',NULL,NULL),(11,'Manager','manager@example.test',1,'APPROVED',NULL,NULL),(12,'Rejected','rejected@example.test',1,'REJECTED',now(),11);
            INSERT INTO campaigns VALUES(20,'INDIVIDUAL','Campaign',11);
            INSERT INTO campaign_participants VALUES(30,20,10,NULL,'creator@example.test','ACCEPTED',NULL);
            INSERT INTO assessments VALUES(40,10,1,NULL,NULL,100,false,'CHANGES_REQUESTED','{"q":"unchanged"}'),(41,10,1,20,30,100,false,'COMPLETED','{"q":42}'),(42,10,1,NULL,NULL,100,true,'DRAFT','{"q":true}');
            INSERT INTO evidence VALUES(50,40,10,'preserved/original.pdf');
            INSERT INTO assessment_logs VALUES(60,40,10,'Creator');
            INSERT INTO maturity_models VALUES(100,10);
            INSERT INTO assessment_module_assignments VALUES(70,10);
            INSERT INTO assessment_practice_sessions VALUES(80,10,'lease',now());
            INSERT INTO organization_invitations VALUES(90,10);
            INSERT INTO assessment_collaboration_grants VALUES(91,10,10);
            """);
        return c;
    }
    String resource(String name)throws Exception {
        try(var input=getClass().getResourceAsStream("/db/migration/"+name)) {assertNotNull(input);return new String(input.readAllBytes(),StandardCharsets.UTF_8);}
    }
    void migrate(Connection c)throws Exception { c.createStatement().execute(resource("V68__organization_ownership_foundation.sql")); }
    String value(Connection c,String sql)throws Exception {try(var rows=c.createStatement().executeQuery(sql)){assertTrue(rows.next());return rows.getString(1);}}
    void rejects(Connection c,String sql,String state)throws Exception {
        var point=c.setSavepoint();try{assertEquals(state,assertThrows(SQLException.class,()->c.createStatement().execute(sql)).getSQLState());}finally{c.rollback(point);}
    }
    @Test void populatedUpgradePreservesContentAndHistoricalIdentityAcrossRealDeletion()throws Exception {
        try(var c=fixture(true)){try{
            migrate(c);
            assertEquals("3",value(c,"SELECT count(*) FROM assessments"));
            assertEquals("t",value(c,"SELECT module_assignments_enabled FROM assessments WHERE id=42"));
            assertEquals("true",value(c,"SELECT answers->>'q' FROM assessments WHERE id=42"));
            assertEquals("2",value(c,"SELECT creator_organization_id_snapshot FROM assessments WHERE id=40"));
            assertEquals("1",value(c,"SELECT assessed_organization_id FROM assessments WHERE id=40"));
            rejects(c,"UPDATE assessments SET creator_name_snapshot='Someone else' WHERE id=40","23514");
            rejects(c,"UPDATE organization_invitations SET recipient_user_id=NULL WHERE id=90","23514");
            rejects(c,"DELETE FROM users WHERE id=12","23514");
            rejects(c,"DELETE FROM users WHERE id=11","23503"); // Required campaign manager.
            rejects(c,"DELETE FROM users WHERE id=10","23503"); // Live lease must close explicitly.
            c.createStatement().execute("UPDATE assessment_practice_sessions SET editor_id=NULL,token=NULL,expires_at=NULL WHERE id=80; DELETE FROM users WHERE id=10");
            assertNull(value(c,"SELECT user_id FROM assessments WHERE id=40"));
            assertEquals("Creator",value(c,"SELECT creator_name_snapshot FROM assessments WHERE id=40"));
            assertEquals("10",value(c,"SELECT uploader_user_id_snapshot FROM evidence WHERE id=50"));
            assertEquals("preserved/original.pdf",value(c,"SELECT file_path FROM evidence WHERE id=50"));
            assertEquals("unchanged",value(c,"SELECT answers->>'q' FROM assessments WHERE id=40"));
            assertEquals("COMPLETED",value(c,"SELECT status FROM assessments WHERE id=41"));
            assertEquals("10",value(c,"SELECT recipient_user_id FROM organization_invitations WHERE id=90"));
            assertEquals("10",value(c,"SELECT accepted_by FROM assessment_collaboration_grants WHERE id=91"));
            assertEquals("10",value(c,"SELECT acceptor_user_id_snapshot FROM campaign_participants WHERE id=30"));
            assertEquals("Creator",value(c,"SELECT actor_name FROM assessment_logs WHERE id=60"));
            assertEquals("0",value(c,"SELECT count(*) FROM assessment_module_assignments"));
            assertNull(value(c,"SELECT created_by_user_id FROM maturity_models WHERE id=100"));
            c.createStatement().execute("INSERT INTO users VALUES(13,'New person','creator@example.test',1,'PENDING',NULL,NULL)");
            rejects(c,"UPDATE organization_invitations SET recipient_user_id=13 WHERE id=90","23514");
            rejects(c,"UPDATE campaign_participants SET user_id=13 WHERE id=30","23514");
            c.createStatement().execute("UPDATE organizations SET closed_at=now(),closed_by_user_id_snapshot=11,closure_operation_id='00000000-0000-0000-0000-000000000001' WHERE id=1");
            rejects(c,"INSERT INTO organizations VALUES(3,' HOST ')","23505");
        }finally{c.rollback();}}
    }
    @Test void freshExpansionAndNewSqlWritersCaptureSnapshots()throws Exception {
        try(var c=fixture(false)){try{
            migrate(c);
            assertEquals("0",value(c,"SELECT count(*) FROM assessments"));
            c.createStatement().execute("""
                INSERT INTO organizations VALUES(1,'Host');
                INSERT INTO users VALUES(1,'Author','author@example.test',1,'APPROVED',NULL,NULL);
                INSERT INTO assessments(id,user_id,assessed_organization_id,shared,status) VALUES(1,1,1,false,'DRAFT');
                UPDATE users SET name='Renamed' WHERE id=1;
                UPDATE assessments SET status='COMPLETED' WHERE id=1;
                """);
            assertEquals("Author",value(c,"SELECT creator_name_snapshot FROM assessments WHERE id=1"));
            assertEquals("f",value(c,"SELECT module_assignments_enabled FROM assessments WHERE id=1"));
            assertEquals("0",value(c,"SELECT collaboration_revision FROM assessments WHERE id=1"));
            rejects(c,"UPDATE organizations SET closed_at=now() WHERE id=1","23514");
        }finally{c.rollback();}}
    }
}
