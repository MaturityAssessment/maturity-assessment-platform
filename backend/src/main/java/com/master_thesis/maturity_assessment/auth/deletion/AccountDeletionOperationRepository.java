package com.master_thesis.maturity_assessment.auth.deletion;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.*;
import static com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.*;

/** Private deletion journal. No live-user FKs; committed records and reviewed targets are immutable. */
@Repository @RequiredArgsConstructor
class AccountDeletionOperationRepository {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    record Stored(Preview preview, long actorId, String status, String requestDigest, Outcome outcome) {}
    String encode(Object value) { try{return json.writeValueAsString(value);}catch(Exception e){throw new IllegalStateException(e);} }
    <T>T decode(String value,Class<T> type) {try{return value==null?null:json.readValue(value,type);}catch(Exception e){throw new IllegalStateException(e);}}
    Optional<Stored> find(UUID id) {
        return db.query("SELECT * FROM account_deletion_operations WHERE id=? FOR UPDATE",(r,n)->new Stored(
            decode(r.getString("impact"),Preview.class),r.getLong("actor_user_id_snapshot"),r.getString("status"),
            r.getString("request_digest"),decode(r.getString("result"),Outcome.class)),id).stream().findFirst();
    }
    Optional<Stored> replay(long actorId,UUID key) {
        return db.query("SELECT id FROM account_deletion_operations WHERE actor_user_id_snapshot=? AND operation_key=?",
            (r,n)->r.getObject(1,UUID.class),actorId,key).stream().findFirst().flatMap(this::find);
    }
    void save(Preview p,long actorId,String name,String email) {
        db.update("""
            INSERT INTO account_deletion_operations(id,actor_user_id_snapshot,actor_name_snapshot,actor_email_snapshot,
              target_user_id_snapshot,organization_id_snapshot,impact_digest,impact,expires_at)
            VALUES(?,?,?,?,?,?,?,?::jsonb,?)
            """,p.previewId(),actorId,name,email,p.target().userId(),p.organization().id(),p.impactDigest(),encode(p),java.sql.Timestamp.from(p.expiresAt()));
        p.accountsToDelete().forEach(a->db.update("INSERT INTO account_deletion_targets VALUES(?,?)",p.previewId(),a.userId()));
    }
    void executing(Preview p,Delete request,String digest) {
        db.update("UPDATE account_deletion_operations SET status='EXECUTING',operation_key=?,request_digest=?,executing_transaction=txid_current() WHERE id=?",
            request.operationKey(),digest,p.previewId());
        db.queryForObject("SELECT set_config('app.account_deletion_operation',?,true)",String.class,p.previewId().toString());
    }
    void complete(Outcome outcome) {
        db.update("UPDATE account_deletion_operations SET status='COMPLETED',completed_at=now(),result=?::jsonb WHERE id=?",encode(outcome),outcome.operationId());
    }
}
