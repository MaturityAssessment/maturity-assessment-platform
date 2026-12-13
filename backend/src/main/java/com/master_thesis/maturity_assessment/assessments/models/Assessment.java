package com.master_thesis.maturity_assessment.assessments.models;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;

@Data
@Entity
@Table(name = "assessments")
public class Assessment {
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "scoring_calculation_identity", columnDefinition = "jsonb")
    private ScoringCalculationIdentity scoringCalculationIdentity;

    @Column(name = "overall_maturity_level_number")
    private Integer overallMaturityLevelNumber;

    @Column(nullable = false)
    private boolean moduleAssignmentsEnabled;
    @Column(nullable = false)
    private long collaborationRevision;

    @Column(nullable = false)
    private boolean shared;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assessed_organization_id")
    private com.master_thesis.maturity_assessment.organizations.Organization assessedOrganization;

    @Column(name = "metadata_revision", nullable = false)
    private long metadataRevision;

    @Column(length = 255)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String context;
    @Column(name = "included_count")
    private Double includedCount;

    @Column(name = "coverage")
    private Double coverage;

    @Column(name = "score_state", length = 20)
    private String scoreState;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "element_results", columnDefinition = "jsonb")
    private List<AssessmentElementResult> elementResults;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "target_profile", columnDefinition = "jsonb")
    private com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile targetProfile;

    @Column(updatable = false)
    private Long creatorUserIdSnapshot;
    @Column(updatable = false)
    private String creatorNameSnapshot;
    @Column(updatable = false)
    private String creatorEmailSnapshot;
    @Column(updatable = false)
    private Long creatorOrganizationIdSnapshot;
    @Column(updatable = false)
    private String creatorOrganizationNameSnapshot;

    protected void captureAttribution() {
        if (creatorUserIdSnapshot == null && user != null) {
            creatorUserIdSnapshot = user.getId();
            creatorNameSnapshot = user.getName();
            creatorEmailSnapshot = user.getEmail();
            creatorOrganizationIdSnapshot = user.getOrganization() == null ? null : user.getOrganization().getId();
            creatorOrganizationNameSnapshot = user.getOrganizationName();
        }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "profiling", columnDefinition = "jsonb")
    private AssessmentProfiling profiling;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "target_profile_comparison", columnDefinition = "jsonb")
    private TargetProfileComparison targetProfileComparison;

    @Column(name = "reference_date", nullable = false)
    private java.time.LocalDate referenceDate;

    @Column(name = "reference_date_inferred", nullable = false)
    private boolean referenceDateInferred;


    @Column
    private Double overallAverage;

    @Column
    private String overallMaturityLevel;

    @Column(nullable = false)
    private Boolean isCompleted = true;

    @Enumerated(EnumType.STRING)
    @Column
    private AssessmentStatus status = AssessmentStatus.COMPLETED;

    @OneToMany(mappedBy = "assessment", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<DimensionResult> dimensionResults;

    @OneToMany(mappedBy = "assessment", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<com.master_thesis.maturity_assessment.assessments.models.Evidence> evidence;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "campaign_id")
    private Campaign campaign;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "campaign_participant_id", unique = true)
    private CampaignParticipant campaignParticipant;

    @Column(name = "overall_percentage_score")
    private Double overallPercentageScore; // 0-100 normalized score

    @Column(name = "maturity_model_id")
    private Long maturityModelId; // Reference to the maturity model used in this assessment

    @Column(name = "evaluator_insight", columnDefinition = "TEXT")
    private String evaluatorInsight; // Optional evaluator guidance for next maturity level

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        captureAttribution();
        if (assessedOrganization == null && user != null) assessedOrganization = user.getOrganization();
        LocalDateTime now = LocalDateTime.now();
        if (referenceDate == null) referenceDate = java.time.LocalDate.now(java.time.ZoneOffset.UTC);
        createdAt = now;
        updatedAt = now;
        syncCompletionFlag();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
        syncCompletionFlag();
    }

    private void syncCompletionFlag() {
        if (status == null) {
            status = Boolean.TRUE.equals(isCompleted)
                    ? AssessmentStatus.COMPLETED
                    : AssessmentStatus.PENDING_REVIEW;
        }
        isCompleted = status == AssessmentStatus.COMPLETED;
    }
}
