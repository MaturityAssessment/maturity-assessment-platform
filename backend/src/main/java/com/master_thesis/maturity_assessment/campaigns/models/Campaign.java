package com.master_thesis.maturity_assessment.campaigns.models;

import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "campaigns")
@Data
@NoArgsConstructor
@ToString(exclude = { "maturityModel", "createdBy", "participants" })
@EqualsAndHashCode(exclude = { "maturityModel", "createdBy", "participants" })
public class Campaign {

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "target_profile", columnDefinition = "jsonb")
    private com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile targetProfile;

    @Column(updatable = false)
    private Long originalCreatorUserIdSnapshot;
    @Column(updatable = false)
    private String originalCreatorNameSnapshot;
    @Column(updatable = false)
    private String originalCreatorEmailSnapshot;
    @Column(updatable = false)
    private Long originalCreatorOrganizationIdSnapshot;
    @Column(updatable = false)
    private String originalCreatorOrganizationNameSnapshot;

    @jakarta.persistence.PrePersist
    protected void captureAttribution() {
        if (originalCreatorUserIdSnapshot == null && createdBy != null) {
            originalCreatorUserIdSnapshot = createdBy.getId();
            originalCreatorNameSnapshot = createdBy.getName();
            originalCreatorEmailSnapshot = createdBy.getEmail();
            originalCreatorOrganizationIdSnapshot = createdBy.getOrganization() == null ? null : createdBy.getOrganization().getId();
            originalCreatorOrganizationNameSnapshot = createdBy.getOrganizationName();
        }
    }

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(nullable=false, length=24)
    @org.hibernate.annotations.ColumnDefault("'ORGANIZATION'")
    private CampaignKind kind = CampaignKind.ORGANIZATION;
    private Instant finalizedAt;
    private Long finalizerUserIdSnapshot;
    private String finalizerNameSnapshot;
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(columnDefinition="jsonb")
    private com.fasterxml.jackson.databind.JsonNode frozenSummary;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(nullable = false, length = 24, updatable = false)
    @org.hibernate.annotations.ColumnDefault("'SHARED_ORGANIZATION'")
    private CampaignMode mode = CampaignMode.SHARED_ORGANIZATION;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 4000)
    private String description;

    @Column(name = "ends_at", nullable = false)
    private Instant endsAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "maturity_model_id", nullable = false)
    private MaturityModel maturityModel;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private User createdBy;

    @OneToMany(mappedBy = "campaign", fetch = FetchType.LAZY)
    private List<CampaignParticipant> participants = new ArrayList<>();

    @org.hibernate.annotations.ColumnDefault("0")
    private long profileRevision;

    @Column(name="management_revision", nullable=false, insertable=false, updatable=false)
    @org.hibernate.annotations.ColumnDefault("0")
    private long managementRevision;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
