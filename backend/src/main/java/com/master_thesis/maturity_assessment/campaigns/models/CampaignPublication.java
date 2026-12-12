package com.master_thesis.maturity_assessment.campaigns.models;

import com.master_thesis.maturity_assessment.campaigns.dto.PublicCampaignReport;
import jakarta.persistence.*;
import lombok.Data;
import java.time.Instant;

@Entity @Table(name = "campaign_publications") @Data
public class CampaignPublication {
    @Id private Long campaignId;
    @Column(nullable = false) private Instant publishedAt;
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb") private PublicCampaignReport report;
}
