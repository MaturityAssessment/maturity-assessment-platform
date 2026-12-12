package com.master_thesis.maturity_assessment.organizations;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.*;
import static org.junit.jupiter.api.Assertions.*;

/** V68 -> V69 rehearsals run only in rollback-isolated disposable schemas. */
@EnabledIfEnvironmentVariable(named="ORGANIZATIONS_TEST_DB_URL", matches=".+")
class AssessmentWorkflowMigrationTest {
    private final OwnershipFoundationMigrationTest foundation = new OwnershipFoundationMigrationTest();
    Connection fixture(boolean populated)throws Exception { return foundation.fixture(populated); }
    void migrate(Connection c)throws Exception { foundation.migrate(c); }
    String resource(String name)throws Exception { return foundation.resource(name); }
    String value(Connection c,String sql)throws Exception { return foundation.value(c,sql); }
    void rejects(Connection c,String sql,String state)throws Exception { foundation.rejects(c,sql,state); }
    Connection workflowFixture(boolean populated) throws Exception {
        var c=fixture(populated); migrate(c);
        extendFixture(c,populated); return c;
    }
    void extendFixture(Connection c,boolean populated)throws Exception {
        c.createStatement().execute("""
            ALTER TABLE assessments ADD COLUMN name varchar(255),ADD COLUMN reference_date date DEFAULT '2025-01-02',
                ADD COLUMN profiling jsonb DEFAULT '{"profileId":"original"}', ADD COLUMN overall_average double precision DEFAULT 2.5,
                ADD COLUMN updated_at timestamp DEFAULT '2025-02-03';
            ALTER TABLE assessments ADD COLUMN target_profile_comparison jsonb DEFAULT '{"status":"MET"}';
            CREATE TABLE question_evaluations(id bigint PRIMARY KEY,assessment_id bigint REFERENCES assessments(id),question_id bigint,
                response jsonb,initial_score double precision,final_score double precision,validation_status text,reviewer_note text,
                respondent_justification text,respondent_updated boolean);
            CREATE TABLE dimension_results(id bigint PRIMARY KEY,assessment_id bigint REFERENCES assessments(id),dimension_id text,average_score double precision);
            ALTER TABLE maturity_models ADD COLUMN name varchar(255);
            ALTER TABLE assessment_practice_sessions ADD COLUMN assessment_id bigint, ADD COLUMN revision bigint DEFAULT 7;
            CREATE UNIQUE INDEX ux_assessments_user_model_draft ON assessments(user_id,maturity_model_id) WHERE status='DRAFT' AND NOT shared AND campaign_id IS NULL;
            """);
        if(populated)c.createStatement().execute("""
            UPDATE maturity_models SET name='Model' WHERE id=100;
            UPDATE assessments SET name=' Alpha ' WHERE id=40;
            UPDATE assessments SET name='alpha' WHERE id=42;
            INSERT INTO assessments(id,user_id,assessed_organization_id,maturity_model_id,shared,status,name,answers)
                VALUES(43,10,1,100,true,'COMPLETED',NULL,'{"q":"blank name"}'),
                (44,10,1,100,true,'DRAFT','Model (assessment #43)','{}'),
                (45,10,1,100,true,'DRAFT','alpha (assessment #42)','{}'),
                (46,10,2,100,true,'COMPLETED','ALPHA','{}'),
                (47,10,1,100,true,'DRAFT',repeat('x',255),'{}'),
                (48,10,1,100,true,'CHANGES_REQUESTED',repeat('X',255),'{}');
            UPDATE assessment_practice_sessions SET assessment_id=42;
            INSERT INTO question_evaluations VALUES(101,40,501,'{"answer":"retained"}',0.5,0.75,'FLAGGED','Retained evaluator feedback','Retained justification',true),
                (102,42,502,'[0,2]',0.25,NULL,'ACCEPTED',NULL,NULL,false);
            INSERT INTO dimension_results VALUES(201,40,'D1',2.5),(202,41,'D1',3.5);
            """);
    }
    void workflowMigration(Connection c)throws Exception { c.createStatement().execute(resource("V69__organization_assessment_workflow.sql")); }
    String retained(Connection c)throws Exception {
        return value(c,"""
            SELECT jsonb_build_object(
                'assessments',(SELECT jsonb_agg(to_jsonb(a)-'name'-'shared'-'module_assignments_enabled' ORDER BY id) FROM assessments a),
                'answersAndReviews',(SELECT jsonb_agg(to_jsonb(q) ORDER BY id) FROM question_evaluations q),
                'scores',(SELECT jsonb_agg(to_jsonb(d) ORDER BY id) FROM dimension_results d),
                'evidence',(SELECT jsonb_agg(to_jsonb(e) ORDER BY id) FROM evidence e),
                'auditActors',(SELECT jsonb_agg(to_jsonb(l) ORDER BY id) FROM assessment_logs l))::text
            """);
    }
    @Test void upgradeDeterministicallyNamesConvertsAndPreservesContent()throws Exception {
        try(var c=workflowFixture(true)){try{
            String content=retained(c); workflowMigration(c);
            assertEquals(content,retained(c));
            assertEquals("Alpha",value(c,"SELECT name FROM assessments WHERE id=40"));
            assertEquals("alpha (assessment #42-1)",value(c,"SELECT name FROM assessments WHERE id=42"));
            assertEquals("Model (assessment #43-1)",value(c,"SELECT name FROM assessments WHERE id=43"));
            assertEquals("Model (assessment #43)",value(c,"SELECT name FROM assessments WHERE id=44"));
            assertEquals("255",value(c,"SELECT char_length(name) FROM assessments WHERE id=48"));
            assertEquals("8",value(c,"SELECT count(*) FROM assessment_name_migration_map"));
            assertEquals(" Alpha ",value(c,"SELECT previous_name FROM assessment_name_migration_map WHERE assessment_id_snapshot=40"));
            assertEquals("t",value(c,"SELECT shared FROM assessments WHERE id=40"));
            assertEquals("f",value(c,"SELECT module_assignments_enabled FROM assessments WHERE id=40"));
            assertEquals("t",value(c,"SELECT module_assignments_enabled FROM assessments WHERE id=42")); // 03 owns existing shared defaults.
            assertEquals("f",value(c,"SELECT shared FROM assessments WHERE id=41")); // 05 archives before campaign conversion.
            assertNull(value(c,"SELECT token FROM assessment_practice_sessions WHERE id=80"));
            assertEquals("7",value(c,"SELECT revision FROM assessment_practice_sessions WHERE id=80"));
            assertEquals("preserved/original.pdf",value(c,"SELECT file_path FROM evidence WHERE id=50"));
            rejects(c,"UPDATE assessments SET name=' aLpHa ' WHERE id=43","23505");
            rejects(c,"UPDATE assessments SET name='   ' WHERE id=43","23514");
            rejects(c,"UPDATE assessments SET name=NULL WHERE id=43","23514");
            c.createStatement().execute("""
                INSERT INTO assessments(id,user_id,assessed_organization_id,maturity_model_id,shared,status,name)
                    VALUES(49,10,1,100,true,'DRAFT','Second instance');
                UPDATE assessments SET name='Alpha' WHERE id=41;
                """);
            assertEquals("2",value(c,"SELECT count(*) FROM assessments WHERE name='Alpha'"));
        }finally{c.rollback();}}
    }
    @Test void emptySupportedExpansionAcceptsIndependentNamedInstancesAndRollsBackFailure()throws Exception {
        try(var c=workflowFixture(false)){try{
            workflowMigration(c);
            assertEquals("0",value(c,"SELECT count(*) FROM assessment_name_migration_map"));
            c.createStatement().execute("""
                INSERT INTO organizations(id,name) VALUES(1,'Host');
                INSERT INTO users(id,name,email,organization_id) VALUES(1,'Creator','creator@example.test',1);
                INSERT INTO assessments(id,user_id,assessed_organization_id,maturity_model_id,shared,status,name)
                    VALUES(1,1,1,100,true,'DRAFT','One'),(2,1,1,100,true,'DRAFT','Two');
                """);
            rejects(c,"INSERT INTO assessments(id,user_id,assessed_organization_id,shared,status,name) VALUES(3,1,1,true,'DRAFT',' ONE ')","23505");
            assertEquals("2",value(c,"SELECT count(*) FROM assessments"));
        }finally{c.rollback();}}
    }
}
