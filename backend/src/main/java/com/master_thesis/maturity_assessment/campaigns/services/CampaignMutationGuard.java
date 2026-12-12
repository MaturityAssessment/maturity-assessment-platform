package com.master_thesis.maturity_assessment.campaigns.services;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.config.*;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import java.util.*;

@Service @RequiredArgsConstructor
public class CampaignMutationGuard {
    private final CampaignRepository campaigns;
    private final AssessmentAccess access;
    private final EntityManager entities;
    public Campaign lock(Long id, User actor) { return lock(id,actor,List.of()); }
    public Campaign lock(Long id, User actor, Collection<Long> additionalOrganizations) {
        CampaignPolicy.requireCurator(actor);
        // The canonical access helper acquires the identity barrier before sorted organization locks.
        java.util.SortedSet<Long> organizations=new TreeSet<>(additionalOrganizations);
        organizations.add(actor.getOrganization().getId());
        // Use the canonical barrier through access; organization union is locked in ascending order below.
        access.lockCampaignOrganizations(id,actor,organizations);
        Campaign c=campaigns.lockById(id).orElseThrow(()->new ResourceNotFoundException("Campaign not found"));
        entities.refresh(c);
        if(!c.getCreatedBy().getId().equals(actor.getId()))throw new ResourceNotFoundException("Campaign not found");
        entities.createNativeQuery("SELECT id FROM campaign_participants WHERE campaign_id=:id ORDER BY id FOR UPDATE").setParameter("id",id).getResultList();
        entities.createNativeQuery("SELECT id FROM assessments WHERE campaign_id=:id ORDER BY id FOR UPDATE").setParameter("id",id).getResultList();
        CampaignPolicy.requireCurator(access.lockActor(actor));
        return c;
    }
    public static void revision(Campaign c,Long revision) {
        if(revision==null || revision<0 || revision!=c.getManagementRevision())throw error("CAMPAIGN_STALE","Campaign changed. Refresh and review again.");
    }
    public static CodedResponseStatusException error(String code,String message) {return new CodedResponseStatusException(HttpStatus.CONFLICT,code,message);}
}
