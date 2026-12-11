package com.master_thesis.maturity_assessment.organizations;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.*;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="ORGANIZATIONS_TEST_DB_URL",matches=".+")
class AccountDeletionMigrationTest {
    final ModuleCollaborationMigrationTest collaboration=new ModuleCollaborationMigrationTest();
    final AssessmentWorkflowMigrationTest workflow=collaboration.workflow;
    void migrate(Connection c)throws Exception {c.createStatement().execute(workflow.resource("V71__reviewed_account_deletion.sql"));}
    @Test void populatedUpgradePreservesContentAndScopesRejectedDeletionToExecutingTargets()throws Exception {
        try(var c=collaboration.fixture(true)){try{
            collaboration.migrate(c);String before=workflow.retained(c);migrate(c);
            assertEquals(before,workflow.retained(c));
            workflow.rejects(c,"DELETE FROM users WHERE id=12","23514");
            workflow.rejects(c,"UPDATE users SET email='free@example.test' WHERE id=12","23514");
            c.createStatement().execute("""
                INSERT INTO account_deletion_operations(id,actor_user_id_snapshot,target_user_id_snapshot,organization_id_snapshot,impact_digest,impact,expires_at)
                  VALUES('00000000-0000-0000-0000-000000000001',11,12,1,repeat('a',64),'{}',now()+interval '10 minutes');
                INSERT INTO account_deletion_targets VALUES('00000000-0000-0000-0000-000000000001',12);
                SELECT set_config('app.account_deletion_operation','00000000-0000-0000-0000-000000000001',true);
                """);
            workflow.rejects(c,"DELETE FROM users WHERE id=12","23514");
            c.createStatement().execute("""
                UPDATE account_deletion_operations SET status='EXECUTING',operation_key='00000000-0000-0000-0000-000000000002',
                  request_digest=repeat('b',64),executing_transaction=txid_current()+1 WHERE id='00000000-0000-0000-0000-000000000001';
                """);
            workflow.rejects(c,"DELETE FROM users WHERE id=12","23514");
            // Roll back executing transition, then authorize this transaction only.
            c.rollback();
        }finally{c.rollback();}}
    }
    @Test void authorizedDeletionAndHistoryImmutabilityAndManagerRevision()throws Exception {
        try(var c=collaboration.fixture(true)){try{
            collaboration.migrate(c);migrate(c);
            c.createStatement().execute("""
                INSERT INTO account_deletion_operations(id,actor_user_id_snapshot,target_user_id_snapshot,organization_id_snapshot,impact_digest,impact,expires_at)
                  VALUES('00000000-0000-0000-0000-000000000001',11,12,1,repeat('a',64),'{}',now()+interval '10 minutes');
                INSERT INTO account_deletion_targets VALUES('00000000-0000-0000-0000-000000000001',12);
                UPDATE account_deletion_operations SET status='EXECUTING',operation_key='00000000-0000-0000-0000-000000000002',
                  request_digest=repeat('b',64),executing_transaction=txid_current() WHERE id='00000000-0000-0000-0000-000000000001';
                SELECT set_config('app.account_deletion_operation','00000000-0000-0000-0000-000000000001',true);
                DELETE FROM users WHERE id=12;
                INSERT INTO users VALUES(13,'New rejected address owner','rejected@example.test',1,'PENDING',NULL,NULL);
                UPDATE campaigns SET name='Renamed' WHERE id=20;
                UPDATE account_deletion_operations SET status='COMPLETED',completed_at=now(),result='{"deletedAccountCount":1}' WHERE id='00000000-0000-0000-0000-000000000001';
                """);
            assertEquals("1",workflow.value(c,"SELECT management_revision FROM campaigns WHERE id=20"));
            assertEquals("11",workflow.value(c,"SELECT original_creator_user_id_snapshot FROM campaigns WHERE id=20"));
            workflow.rejects(c,"DELETE FROM account_deletion_operations","23514");
            workflow.rejects(c,"UPDATE account_deletion_targets SET user_id_snapshot=13","23514");
            workflow.rejects(c,"UPDATE account_deletion_operations SET result='{}'","23514");
            workflow.rejects(c,"UPDATE organization_invitations SET recipient_user_id=13","23514");
        }finally{c.rollback();}}
    }
    @Test void emptyExpansionAndRollback()throws Exception {
        try(var c=collaboration.fixture(false)){try{
            collaboration.migrate(c);var point=c.setSavepoint();migrate(c);
            assertEquals("0",workflow.value(c,"SELECT count(*) FROM account_deletion_operations"));
            assertEquals("23514",assertThrows(SQLException.class,()->c.createStatement().execute("INSERT INTO account_deletion_targets VALUES('00000000-0000-0000-0000-000000000001',999)")).getSQLState());
            c.rollback(point);assertNull(workflow.value(c,"SELECT to_regclass('account_deletion_operations')"));
            migrate(c);assertEquals("0",workflow.value(c,"SELECT count(*) FROM campaign_manager_changes"));
        }finally{c.rollback();}}
    }
}
