package com.master_thesis.maturity_assessment.campaigns.repository;

import com.master_thesis.maturity_assessment.campaigns.models.CampaignPublication;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;

public interface CampaignPublicationRepository extends JpaRepository<CampaignPublication, Long> {
    List<CampaignPublication> findByCampaignIdIn(Collection<Long> ids);
}
