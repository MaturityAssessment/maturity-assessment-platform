package com.master_thesis.maturity_assessment.campaigns.services;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.shared.PracticeSessionRepository;
import com.master_thesis.maturity_assessment.assessments.shared.PracticeSession;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.scheduling.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;

/** Leases also expire at the exact deadline; cleanup removes their retained tokens. */
@Service @EnableScheduling @RequiredArgsConstructor
public class CampaignDeadlineCleanup {
    private final AssessmentRepository assessments;
    private final PracticeSessionRepository sessions;
    private final PlatformTransactionManager transactions;
    private final com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess access;
    private final jakarta.persistence.EntityManager entities;
    @Scheduled(fixedDelayString = "${app.campaigns.deadline-cleanup-ms:30000}")
    public void closeExpiredDraftSessions() {
        for (Long id : assessments.expiredCampaignDrafts(java.time.Instant.now())) new TransactionTemplate(transactions).executeWithoutResult(status -> {
            var observed=assessments.findById(id).orElse(null);
            if(observed==null)return;
            access.lockCampaignOrganizations(observed.getCampaign().getId(),null);
            entities.createNativeQuery("SELECT id FROM campaigns WHERE id=:id FOR SHARE").setParameter("id",observed.getCampaign().getId()).getResultList();
            entities.createNativeQuery("SELECT id FROM campaign_participants WHERE id=:id FOR SHARE").setParameter("id",observed.getCampaignParticipant().getId()).getResultList();
            var assessment = assessments.findSharedByIdForUpdate(id).orElse(null);
            if(assessment!=null){entities.refresh(assessment);entities.refresh(assessment.getCampaign());}
            if (assessment != null && assessment.getStatus() == AssessmentStatus.DRAFT && CampaignPolicy.expired(assessment.getCampaign()))
                sessions.findByAssessmentId(id).forEach(PracticeSession::close);
        });
    }
}
