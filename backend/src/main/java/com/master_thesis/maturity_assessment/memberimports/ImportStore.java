package com.master_thesis.maturity_assessment.memberimports;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import static com.master_thesis.maturity_assessment.memberimports.ImportContracts.*;

@Repository @RequiredArgsConstructor
public class ImportStore {
    private final JdbcTemplate db;
    public JdbcTemplate jdbc(){return db;}
    private final ObjectMapper json;
    public Batch get(UUID id, boolean lock) {
        var batches=db.query("SELECT b.*,coalesce(o.name,b.proposed_organization_name) destination_name FROM member_import_batches b LEFT JOIN organizations o ON o.id=b.organization_id WHERE b.id=?"+(lock?" FOR UPDATE OF b":""),
            (r,n)->new Batch(id,r.getObject("previous_batch_id",UUID.class),r.getString("origin"),nullableLong(r,"organization_id"),r.getString("destination_name"),r.getLong("initiator_id"),r.getString("initiator_name"),r.getLong("revision"),r.getString("status"),nullableLong(r,"consent_actor_id"),instant(r,"consent_at"),nullableLong(r,"decision_actor_id"),instant(r,"decision_at"),r.getString("decision_reason"),instant(r,"created_at"),list(r.getString("errors")),List.of()),id);
        if(batches.isEmpty())throw new com.master_thesis.maturity_assessment.config.ResourceNotFoundException("IMPORT_NOT_FOUND","Member list not found.");
        Batch b=batches.getFirst();
        var rows=db.query("SELECT r.*,u.organization_access membership,d.status delivery FROM member_import_rows r LEFT JOIN users u ON u.id=r.result_account_id LEFT JOIN member_import_deliveries d ON d.batch_id=r.batch_id AND d.row_number=r.row_number WHERE r.batch_id=? ORDER BY row_number",
            (r,n)->new Row(r.getInt("row_number"),r.getString("name"),r.getString("email"),r.getBoolean("requested_admin"),r.getString("action"),list(r.getString("syntax_errors")),list(r.getString("errors")),nullableLong(r,"expected_account_id"),r.getString("expected_state"),nullableLong(r,"result_account_id"),r.getString("membership"),r.getString("delivery")),id);
        return new Batch(b.id(),b.previousBatchId(),b.origin(),b.organizationId(),b.organizationName(),b.initiatorId(),b.initiatorName(),b.revision(),b.status(),b.consentActorId(),b.consentAt(),b.decisionActorId(),b.decisionAt(),b.decisionReason(),b.createdAt(),b.errors(),rows);
    }
    void insert(UUID id, UUID previous, String origin, Long orgId, String name, long actor, String actorName, long revision, String digest, List<String> errors, List<Row> rows) {
        db.update("INSERT INTO member_import_batches(id,previous_batch_id,origin,organization_id,proposed_organization_name,initiator_id,initiator_name,revision,status,source_digest,errors) VALUES(?,?,?,?,?,?,?,?,'DRAFT',?,?::jsonb)",id,previous,origin,orgId,name,actor,actorName,revision,digest,write(errors));
        for(Row row:rows)db.update("INSERT INTO member_import_rows(batch_id,row_number,name,email,requested_admin,action,syntax_errors,errors,expected_account_id,expected_state) VALUES(?,?,?,?,?,?,?::jsonb,?::jsonb,?,?)",id,row.rowNumber(),row.name(),row.email(),row.requestedAdmin(),row.action(),write(row.syntaxErrors()),write(row.errors()),row.expectedAccountId(),row.expectedState());
    }
    List<String> list(String value){try{return json.readValue(value,new TypeReference<List<String>>(){});}catch(Exception e){throw new IllegalStateException("Invalid stored import data",e);}}
    String write(Object value){try{return json.writeValueAsString(value);}catch(Exception e){throw new IllegalStateException("Invalid import data",e);}}
    static Long nullableLong(ResultSet r,String name)throws SQLException {long n=r.getLong(name);return r.wasNull()?null:n;}
    static Instant instant(ResultSet r,String name)throws SQLException {Timestamp value=r.getTimestamp(name);return value==null?null:value.toInstant();}
}
