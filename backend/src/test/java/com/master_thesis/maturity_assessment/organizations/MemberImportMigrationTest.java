package com.master_thesis.maturity_assessment.organizations;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="ORGANIZATIONS_TEST_DB_URL",matches=".+")
class MemberImportMigrationTest {
    final OrganizationCampaignMigrationTest campaign=new OrganizationCampaignMigrationTest();
    final AssessmentWorkflowMigrationTest support=campaign.workflow;
    void consentColumns(java.sql.Connection c)throws Exception {c.createStatement().execute("ALTER TABLE users ADD COLUMN organization_access varchar(16) NOT NULL DEFAULT 'ACTIVE',ADD COLUMN organization_administrator boolean NOT NULL DEFAULT false");}
    @Test void populatedExpansionRetainsContentAndIdentityAndReviewHistory()throws Exception {
        try(var c=campaign.fixture(true)){try {
            campaign.migrate(c);consentColumns(c);String before=support.retained(c);
            c.createStatement().execute(support.resource("V73__reviewed_member_imports.sql"));
            assertEquals(before,support.retained(c));assertEquals("0",support.value(c,"SELECT count(*) FROM member_import_deliveries"));
            c.createStatement().execute("""
                INSERT INTO member_import_batches(id,origin,organization_id,initiator_id,initiator_name,revision,status,source_digest)
                VALUES('00000000-0000-0000-0000-000000000001','PLATFORM_ADMIN',1,11,'Manager',1,'DRAFT',repeat('a',64));
                INSERT INTO member_import_rows VALUES('00000000-0000-0000-0000-000000000001',2,'New','new@example.test',false,'CREATE','[]','[]',NULL,NULL,NULL);
                UPDATE member_import_rows SET result_account_id=900 WHERE batch_id='00000000-0000-0000-0000-000000000001';
                UPDATE member_import_batches SET status='APPLIED',revision=2,operation_key='00000000-0000-0000-0000-000000000002',applied_revision=1,decision_actor_id=11 WHERE id='00000000-0000-0000-0000-000000000001';
                INSERT INTO member_import_deliveries(id,batch_id,row_number,account_id,organization_id,credential_version,expires_at,key_id,status) VALUES('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001',2,900,1,0,now(),'v1','CANCELLED');
                """);
            support.rejects(c,"UPDATE member_import_rows SET email='changed@example.test'","23514");
            support.rejects(c,"UPDATE member_import_batches SET status='DRAFT',revision=3","23514");
            support.rejects(c,"UPDATE member_import_deliveries SET encrypted_payload='retained secret'","23514");
            c.createStatement().execute("UPDATE campaigns SET created_by_user_id=10 WHERE created_by_user_id=11;UPDATE campaign_participants SET user_id=NULL WHERE user_id=11;DELETE FROM users WHERE id=11");
            assertEquals("11",support.value(c,"SELECT initiator_id FROM member_import_batches"));assertEquals("900",support.value(c,"SELECT result_account_id FROM member_import_rows"));
        }finally{c.rollback();}}
    }
    @Test void emptySupportedExpansionAndFailedMigrationRollBack()throws Exception {
        try(var c=campaign.fixture(false)){try {
            campaign.migrate(c);consentColumns(c);var point=c.setSavepoint();
            c.createStatement().execute(support.resource("V73__reviewed_member_imports.sql"));
            assertEquals("0",support.value(c,"SELECT count(*) FROM member_import_batches"));
            assertEquals("0",support.value(c,"SELECT count(*) FROM users"));c.rollback(point);
            assertNull(support.value(c,"SELECT to_regclass('member_import_batches')"));
            var failed=c.setSavepoint();assertThrows(java.sql.SQLException.class,()->c.createStatement().execute(support.resource("V73__reviewed_member_imports.sql")+"; SELECT 1/0"));c.rollback(failed);
            assertNull(support.value(c,"SELECT to_regclass('member_import_deliveries')"));
            c.createStatement().execute(support.resource("V73__reviewed_member_imports.sql"));
        }finally{c.rollback();}}
    }
}
