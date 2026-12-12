package com.master_thesis.maturity_assessment.organizations;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.*;
import static org.junit.jupiter.api.Assertions.*;

/** Supported V67 fixture -> V68 -> V69 -> V70, never an application database. */
@EnabledIfEnvironmentVariable(named="ORGANIZATIONS_TEST_DB_URL",matches=".+")
class ModuleCollaborationMigrationTest {
    final AssessmentWorkflowMigrationTest workflow=new AssessmentWorkflowMigrationTest();
    Connection fixture(boolean populated)throws Exception {
        var c=workflow.workflowFixture(populated);workflow.workflowMigration(c);
        extendFixture(c,populated); return c;
    }
    void extendFixture(Connection c,boolean populated)throws Exception {
        c.createStatement().execute("""
            CREATE TABLE dimensions(id bigint PRIMARY KEY,maturity_model_id bigint);
            CREATE TABLE modules(id bigint PRIMARY KEY,dimension_id bigint);
            CREATE TABLE practices(id bigint PRIMARY KEY,module_id bigint);
            CREATE TABLE questions(id bigint PRIMARY KEY,practice_id bigint);
            ALTER TABLE evidence ADD COLUMN practice_id bigint;
            ALTER TABLE assessment_module_assignments ADD COLUMN assessment_id bigint,ADD COLUMN module_id bigint;
            ALTER TABLE assessment_logs ADD COLUMN actor_organization_id bigint,ADD COLUMN actor_role text,
                ADD COLUMN action text,ADD COLUMN target_type text,ADD COLUMN target_id bigint,
                ADD COLUMN before_value jsonb,ADD COLUMN after_value jsonb,ADD COLUMN occurred_at timestamptz,ADD COLUMN consumed_by_id bigint;
            """);
        if(populated)c.createStatement().execute("""
            INSERT INTO dimensions VALUES(1,100); INSERT INTO modules VALUES(1,1),(2,1);
            INSERT INTO practices VALUES(1,1),(2,2); INSERT INTO questions VALUES(501,1),(502,2);
            UPDATE evidence SET practice_id=1;
            UPDATE assessment_module_assignments SET assessment_id=42,module_id=1;
            UPDATE assessment_practice_sessions SET editor_id=10,token='old-token',expires_at=now()+interval '1 hour';
            INSERT INTO assessment_logs(id,assessment_id,actor_user_id,actor_name,actor_organization_id,actor_role,action,target_type,target_id,before_value,after_value,occurred_at,consumed_by_id)
              VALUES(61,40,10,'Historical name',2,'RESPONDENT','ANSWER_ADDED','QUESTION',501,NULL,'{"response":"one"}','2020-01-01',62),
              (62,40,10,'Latest name',2,'RESPONDENT','ANSWER_CHANGED','QUESTION',501,'{"response":"one"}','{"response":"two"}','2020-01-02',NULL),
              (63,40,999,'Deleted contributor',NULL,'RESPONDENT','EVIDENCE_REMOVED','EVIDENCE',999,'{"practiceId":1}',NULL,'2020-01-03',NULL),
              (64,42,11,'Evaluator',1,'EVALUATOR','QUESTION_REVIEW_CHANGED','QUESTION',502,NULL,'{}','2020-01-04',NULL),
              (65,42,11,'Viewer',1,'RESPONDENT','REFERENCE_DATE_CHANGED','ASSESSMENT',42,NULL,'{}','2020-01-05',NULL),
              (66,43,11,'Unknown item',1,'RESPONDENT','ANSWER_REMOVED','QUESTION',999,'{}',NULL,'2020-01-06',NULL);
            """);
    }
    void migrate(Connection c)throws Exception {c.createStatement().execute(workflow.resource("V70__module_collaboration.sql"));}
    String value(Connection c,String sql)throws Exception{return workflow.value(c,sql);}
    @Test void upgradePreservesContentBackfillsAllOriginalEventsAndFencesLeases()throws Exception {
        try(var c=fixture(true)){try{
            String content=workflow.retained(c);migrate(c);
            // Only collaboration revision is intentionally changed in the assessment snapshot.
            assertEquals(content.replace("\"collaboration_revision\": 0","\"collaboration_revision\": 1"),workflow.retained(c));
            assertEquals("t",value(c,"SELECT module_assignments_enabled FROM assessments WHERE id=42"));
            assertEquals("f",value(c,"SELECT module_assignments_enabled FROM assessments WHERE id=43"));
            assertEquals("f",value(c,"SELECT module_assignments_enabled FROM assessments WHERE id=40"));
            assertNull(value(c,"SELECT token FROM assessment_practice_sessions WHERE id=80"));
            assertEquals("7",value(c,"SELECT revision FROM assessment_practice_sessions WHERE id=80"));
            assertEquals("2",value(c,"SELECT count(*) FROM assessment_module_contributors"));
            assertEquals("Latest name",value(c,"SELECT actor_name_snapshot FROM assessment_module_contributors WHERE actor_user_id_snapshot=10"));
            assertEquals("2020-01-01",value(c,"SELECT first_contributed_at::date::text FROM assessment_module_contributors WHERE actor_user_id_snapshot=10"));
            assertEquals("2020-01-02",value(c,"SELECT last_contributed_at::date::text FROM assessment_module_contributors WHERE actor_user_id_snapshot=10"));
            assertEquals("Deleted contributor",value(c,"SELECT actor_name_snapshot FROM assessment_module_contributors WHERE actor_user_id_snapshot=999"));
            assertEquals("1",value(c,"SELECT count(*) FROM assessment_module_contribution_gaps WHERE assessment_id=42 AND module_id=2"));
            assertEquals("2",value(c,"SELECT count(*) FROM assessment_module_contribution_gaps WHERE assessment_id=43"));
            c.createStatement().execute("DELETE FROM users WHERE id=10");
            assertEquals("2",value(c,"SELECT count(*) FROM assessment_module_contributors"));
            assertEquals("Historical guest",value(c,"SELECT actor_organization_name_snapshot FROM assessment_module_contributors WHERE actor_user_id_snapshot=10"));
        }finally{c.rollback();}}
    }
    @Test void emptySupportedExpansionAndFailedMigrationAreTransactional()throws Exception {
        try(var c=fixture(false)){try{
            var before=c.setSavepoint();migrate(c);
            assertEquals("0",value(c,"SELECT count(*) FROM assessment_module_contributors"));
            assertEquals("23503",assertThrows(SQLException.class,()->c.createStatement().execute("""
                INSERT INTO assessment_module_contributors VALUES(999,999,999,'Uncommitted','Uncommitted',now(),now(),'LIVE')
                """)).getSQLState());
            c.rollback(before);assertNull(value(c,"SELECT to_regclass('assessment_module_contributors')"));
            migrate(c);assertEquals("0",value(c,"SELECT count(*) FROM assessment_module_contribution_gaps"));
        }finally{c.rollback();}}
    }
}
