package com.master_thesis.maturity_assessment.memberimports;

import com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.util.*;

/** Short transactions only. SMTP must execute after these locks have been released. */
@Service @RequiredArgsConstructor
public class ImportDeliveryTransactions {
    private final ImportStore store;
    private final AccountIdentityLock identities;
    private final DeliveryCipher cipher;
    public record Message(UUID id,UUID claim,String email,String password) {
        @Override public String toString(){return "Member setup delivery "+id;}
    }
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public UUID claim(UUID id) {
        identities.invitations();
        var org=store.jdbc().queryForList("SELECT organization_id FROM member_import_deliveries WHERE id=?",Long.class,id);
        if(org.isEmpty())return null;
        store.jdbc().queryForList("SELECT id FROM organizations WHERE id=? FOR SHARE",org.getFirst());
        UUID token=UUID.randomUUID();
        int claimed=store.jdbc().update("UPDATE member_import_deliveries SET status='SENDING',attempts=attempts+1,claim_token=?,claimed_at=now() WHERE id=? AND (status='QUEUED' OR (status='SENDING' AND claimed_at<now()-interval '5 minutes')) AND encrypted_payload IS NOT NULL",token,id);
        return claimed==1?token:null;
    }
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public Message prepare(UUID id,UUID token) {
        identities.invitations();
        var org=store.jdbc().queryForList("SELECT organization_id FROM member_import_deliveries WHERE id=?",Long.class,id);
        if(org.isEmpty())return null;
        store.jdbc().queryForList("SELECT id FROM organizations WHERE id=? FOR SHARE",org.getFirst());
        var rows=store.jdbc().queryForList("SELECT d.*,u.email,u.approval_status,u.password_version,u.password_change_required,u.temporary_password_expires_at,o.closed_at,b.status batch_status FROM member_import_deliveries d JOIN member_import_batches b ON b.id=d.batch_id JOIN organizations o ON o.id=d.organization_id LEFT JOIN users u ON u.id=d.account_id WHERE d.id=? AND d.status='SENDING' AND d.claim_token=? FOR UPDATE OF d",id,token);
        if(rows.isEmpty())return null;var row=rows.getFirst();
        var expiry=(java.sql.Timestamp)row.get("expires_at");
        if(expiry.toInstant().isBefore(java.time.Instant.now())) {terminal(id,token,"EXPIRED","SETUP_EXPIRED");return null;}
        boolean valid="APPLIED".equals(row.get("batch_status")) && row.get("closed_at")==null && row.get("email")!=null && "APPROVED".equals(row.get("approval_status")) && Boolean.TRUE.equals(row.get("password_change_required")) && Objects.equals(row.get("credential_version"),row.get("password_version")) && expiry.equals(row.get("temporary_password_expires_at"));
        if(!valid){terminal(id,token,"CANCELLED","SETUP_CHANGED");return null;}
        try {
            String context=id+":"+row.get("account_id")+":"+row.get("credential_version");
            return new Message(id,token,(String)row.get("email"),cipher.decrypt((String)row.get("encrypted_payload"),(String)row.get("key_id"),context));
        }catch(Exception e) {store.jdbc().update("UPDATE member_import_deliveries SET status='FAILED',last_error='DELIVERY_KEY_UNAVAILABLE',claim_token=NULL WHERE id=? AND claim_token=?",id,token);return null;}
    }
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void finish(UUID id,UUID token,boolean success) {
        if(success)store.jdbc().update("UPDATE member_import_deliveries SET status='SENT',encrypted_payload=NULL,claim_token=NULL,sent_at=now(),last_error=NULL WHERE id=? AND status='SENDING' AND claim_token=?",id,token);
        else store.jdbc().update("UPDATE member_import_deliveries SET status='FAILED',claim_token=NULL,last_error='SMTP_FAILED' WHERE id=? AND status='SENDING' AND claim_token=?",id,token);
    }
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void expire() {
        store.jdbc().update("UPDATE member_import_deliveries SET status='EXPIRED',encrypted_payload=NULL,claim_token=NULL,last_error='SETUP_EXPIRED' WHERE status IN ('QUEUED','SENDING','FAILED') AND expires_at<=now()");
    }
    private void terminal(UUID id,UUID token,String status,String error){store.jdbc().update("UPDATE member_import_deliveries SET status=?,encrypted_payload=NULL,claim_token=NULL,last_error=? WHERE id=? AND claim_token=?",status,error,id,token);}
}
