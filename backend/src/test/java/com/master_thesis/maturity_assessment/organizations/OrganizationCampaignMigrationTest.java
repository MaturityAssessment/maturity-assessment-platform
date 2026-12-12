package com.master_thesis.maturity_assessment.organizations;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.*;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="ORGANIZATIONS_TEST_DB_URL",matches=".+")
class OrganizationCampaignMigrationTest {
    final AccountDeletionMigrationTest deletion=new AccountDeletionMigrationTest();
    final AssessmentWorkflowMigrationTest workflow=deletion.workflow;
    Connection fixture(boolean populated)throws Exception {
        var c=deletion.collaboration.fixture(populated);deletion.collaboration.migrate(c);deletion.migrate(c);
        extendFixture(c,populated); return c;
    }
    void extendFixture(Connection c,boolean populated)throws Exception {
        c.createStatement().execute("""
            ALTER TABLE campaigns ADD COLUMN maturity_model_id bigint DEFAULT 100,ADD COLUMN ends_at timestamptz DEFAULT now()+interval '1 day',ADD COLUMN created_at timestamptz DEFAULT now(),ADD COLUMN updated_at timestamptz DEFAULT now(),ADD COLUMN target_profile jsonb;
            ALTER TABLE maturity_models ADD COLUMN version integer DEFAULT 1;
            ALTER TABLE campaign_participants ADD COLUMN created_at timestamptz DEFAULT now(),ADD COLUMN updated_at timestamptz DEFAULT now(),ADD COLUMN resolved_at timestamptz DEFAULT now(),ADD COLUMN recipient_rejected boolean NOT NULL DEFAULT false;
            CREATE UNIQUE INDEX campaign_assignment_organization ON campaign_participants(campaign_id,organization_id);
            ALTER TABLE assessments ADD COLUMN score_state text,ADD COLUMN overall_maturity_level text,ADD COLUMN element_results jsonb;
            ALTER TABLE dimension_results ADD COLUMN dimension_name text,ADD COLUMN score_state text,ADD COLUMN percentage_score double precision;
            """);
        String v64=workflow.resource("V64__campaign_assignments.sql");c.createStatement().execute(v64.substring(v64.indexOf("CREATE FUNCTION protect_campaign_configuration()"),v64.indexOf("CREATE FUNCTION validate_campaign_assignment()")));
        c.createStatement().execute(v64.substring(v64.indexOf("CREATE FUNCTION validate_campaign_assessment()")));
        if(populated)c.createStatement().execute("""
            INSERT INTO campaign_participants(id,campaign_id,user_id,email,invitation_status) VALUES(31,20,11,'manager@example.test','ACCEPTED'),(32,20,NULL,'future@example.test','PENDING');
            INSERT INTO assessments(id,user_id,assessed_organization_id,campaign_id,campaign_participant_id,maturity_model_id,shared,status,name,answers) VALUES(49,11,1,20,31,100,false,'CHANGES_REQUESTED','Second retained entry','{"q":"separate"}');
            UPDATE assessments SET score_state='computed',overall_maturity_level='Initial' WHERE id=41;
            UPDATE dimension_results SET dimension_name='Dimension',score_state='computed',percentage_score=75;
            UPDATE campaigns SET target_profile='{"id":"p","name":"Profile","requirements":[{"elementType":"dimension","dimensionCode":"D1","minimumScore":0.6}]}';
            UPDATE assessments SET element_results='[{"elementType":"dimension","dimensionId":"D1","state":"computed","normalizedScore":0.8}]',target_profile_comparison='{"status":"MET","requirements":[{"elementType":"dimension","dimensionCode":"D1","status":"MET"}]}' WHERE id=41;
            UPDATE assessment_practice_sessions SET assessment_id=41,editor_id=10,token='old-campaign-lease',expires_at=now()+interval '1 hour';
            """);
    }
    void migrate(Connection c)throws Exception {c.createStatement().execute(workflow.resource("V72__organization_campaign_lifecycle.sql"));}
    @Test void archivesPreserveSeparateEntriesExactContentCountsScoresAndUnknownTargets()throws Exception {
        try(var c=fixture(true)){try{
            String content=workflow.retained(c);migrate(c);assertEquals(content,workflow.retained(c));
            assertEquals("LEGACY_ARCHIVE",workflow.value(c,"SELECT kind FROM campaigns WHERE id=20"));
            assertEquals("3",workflow.value(c,"SELECT frozen_summary#>>'{results,requestedAssignmentCount}' FROM campaigns WHERE id=20"));
            assertEquals("1",workflow.value(c,"SELECT frozen_summary#>>'{results,completedAssessmentCount}' FROM campaigns WHERE id=20"));
            assertEquals("0.8",workflow.value(c,"SELECT frozen_summary#>>'{results,dimensions,0,averageNormalizedScore}' FROM campaigns WHERE id=20"));
            assertEquals("0.6",workflow.value(c,"SELECT frozen_summary#>>'{results,dimensions,0,targetNormalizedScore}' FROM campaigns WHERE id=20"));
            assertEquals("MET",workflow.value(c,"SELECT frozen_summary#>>'{results,participants,0,dimensions,0,targetStatus}' FROM campaigns WHERE id=20"));
            assertEquals("3",workflow.value(c,"SELECT jsonb_array_length(frozen_summary#>'{detail,participants}') FROM campaigns WHERE id=20"));
            assertEquals("1",workflow.value(c,"SELECT historical_organization_id FROM campaign_participants WHERE id=30"));
            assertEquals("1",workflow.value(c,"SELECT historical_organization_id FROM campaign_participants WHERE id=31"));
            assertEquals("t",workflow.value(c,"SELECT historical_target_unresolved FROM campaign_participants WHERE id=32"));
            assertEquals("t",workflow.value(c,"SELECT bool_and(shared) FROM assessments"));assertNull(workflow.value(c,"SELECT token FROM assessment_practice_sessions WHERE id=80"));
            assertFalse(workflow.value(c,"SELECT frozen_summary::text FROM campaigns WHERE id=20").contains("@example.test"));
            String snapshot=workflow.value(c,"SELECT frozen_summary::text FROM campaigns WHERE id=20");
            c.createStatement().execute("UPDATE campaigns SET created_by_user_id=10 WHERE id=20; UPDATE campaign_participants SET user_id=NULL WHERE id=30; DELETE FROM users WHERE id=11");
            assertEquals(snapshot,workflow.value(c,"SELECT frozen_summary::text FROM campaigns WHERE id=20"));
            workflow.rejects(c,"UPDATE campaigns SET ends_at=ends_at+interval '1 day' WHERE id=20","23514");
            workflow.rejects(c,"UPDATE campaigns SET frozen_summary='{}' WHERE id=20","23514");
            workflow.rejects(c,"UPDATE campaign_participants SET included=false WHERE id=30","23514");
            workflow.rejects(c,"UPDATE campaign_participants SET user_id=10 WHERE id=32","23514");
            workflow.rejects(c,"UPDATE campaign_participants SET cleaned_at=now() WHERE id=30","23514");
            workflow.rejects(c,"INSERT INTO campaign_participants(id,campaign_id,organization_id,invitation_status) VALUES(33,20,1,'PENDING')","23514");
        }finally{c.rollback();}}
    }
    @Test void emptyExpansionRollbackAndLiveOrganizationBinding()throws Exception {
        try(var c=fixture(false)){try{
            var point=c.setSavepoint();migrate(c);assertEquals("0",workflow.value(c,"SELECT count(*) FROM campaign_review_operations"));c.rollback(point);assertNull(workflow.value(c,"SELECT to_regclass('campaign_review_operations')"));migrate(c);
            c.createStatement().execute("""
                INSERT INTO organizations(id,name) VALUES(1,'Host'),(2,'Guest');
                INSERT INTO users(id,name,email,organization_id,approval_status) VALUES(10,'Manager','manager@example.test',1,'APPROVED');
                INSERT INTO maturity_models(id,name) VALUES(100,'Model');
                INSERT INTO campaigns(id,mode,name,created_by_user_id) VALUES(20,'SHARED_ORGANIZATION','Campaign',10);
                INSERT INTO campaign_participants(id,campaign_id,organization_id,invitation_status) VALUES(30,20,2,'PENDING');
                """);
            workflow.rejects(c,"INSERT INTO campaign_participants(id,campaign_id,email,invitation_status) VALUES(31,20,'person@example.test','PENDING')","23514");
            workflow.rejects(c,"INSERT INTO assessments(id,assessed_organization_id,campaign_id,campaign_participant_id,maturity_model_id,shared,status) VALUES(40,1,20,30,100,true,'DRAFT')","23514");
            c.createStatement().execute("INSERT INTO assessments(id,assessed_organization_id,campaign_id,campaign_participant_id,maturity_model_id,shared,status) VALUES(40,2,20,30,100,true,'DRAFT')");
            assertEquals("2",workflow.value(c,"SELECT assessed_organization_id FROM assessments WHERE id=40"));
        }finally{c.rollback();}}
    }
}
