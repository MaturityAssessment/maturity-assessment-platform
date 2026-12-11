package com.master_thesis.maturity_assessment.campaigns.services;
import com.master_thesis.maturity_assessment.assessments.services.FileStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/** Durable, idempotent physical removal runs only for committed reviewed cleanup work. */
@Service @RequiredArgsConstructor
public class CampaignFileCleanupWorker {
    private final JdbcTemplate db;
    private final FileStorageService files;
    @Scheduled(initialDelayString="${app.campaigns.file-cleanup-ms:60000}",fixedDelayString="${app.campaigns.file-cleanup-ms:60000}")
    public void run() {
        for(var row:db.queryForList("SELECT id,file_path FROM campaign_file_cleanup WHERE status IN ('PENDING','FAILED') ORDER BY id LIMIT 100")) {
            long id=((Number)row.get("id")).longValue();String path=(String)row.get("file_path");
            if(db.queryForObject("SELECT count(*) FROM evidence WHERE file_path=?",Long.class,path)>0) {db.update("UPDATE campaign_file_cleanup SET status='BLOCKED',attempts=attempts+1,last_error='Retained evidence references this path' WHERE id=?",id);continue;}
            try{files.deleteReviewedFile(path);db.update("UPDATE campaign_file_cleanup SET status='COMPLETED',attempts=attempts+1,last_error=NULL WHERE id=?",id);}
            catch(Exception e){db.update("UPDATE campaign_file_cleanup SET status='FAILED',attempts=attempts+1,last_error='Physical removal failed; retry pending' WHERE id=?",id);}
        }
    }
}
