package com.master_thesis.maturity_assessment.memberimports;

import com.master_thesis.maturity_assessment.auth.services.PasswordEmailService;
import com.master_thesis.maturity_assessment.campaigns.email.CampaignMailProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service @RequiredArgsConstructor
public class ImportDeliveryWorker {
    private final ImportStore store;
    private final ImportDeliveryTransactions transactions;
    private final CampaignMailProperties mail;
    private final PasswordEmailService email;
    @org.springframework.beans.factory.annotation.Value("${app.member-imports.worker-enabled:true}") private boolean enabled=true;
    @Scheduled(initialDelayString="${app.member-imports.worker-ms:60000}",fixedDelayString="${app.member-imports.worker-ms:60000}")
    public void run() {
        if(!enabled)return;
        transactions.expire();
        if(!mail.isEnabled() || mail.getFrom()==null || mail.getFrom().isBlank())return;
        for(var id:store.jdbc().queryForList("SELECT id FROM member_import_deliveries WHERE status='QUEUED' OR (status='SENDING' AND claimed_at<now()-interval '5 minutes') ORDER BY created_at LIMIT 100",java.util.UUID.class)) {
            var token=transactions.claim(id);if(token==null)continue;
            var message=transactions.prepare(id,token);if(message==null)continue;
            boolean success=false;
            try{email.sendWelcomePassword(message.email(),message.password());success=true;}
            catch(Exception ignored){/* Never log SMTP diagnostics or the credential payload. */}
            transactions.finish(id,token,success);
        }
    }
}
