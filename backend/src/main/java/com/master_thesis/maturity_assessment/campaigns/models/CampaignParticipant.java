package com.master_thesis.maturity_assessment.campaigns.models;

import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.Locale;

/** Email invitation, attached to a fixed-affiliation User when the recipient registers/signs in. */
@Entity
@Table(name = "campaign_participants")
@Data
@NoArgsConstructor
@ToString(exclude = { "campaign", "assessment", "user" })
@EqualsAndHashCode(exclude = { "campaign", "assessment", "user" })
public class CampaignParticipant {

    @Column
    private Long acceptorUserIdSnapshot;
    @Column
    private String acceptorNameSnapshot;
    @Column
    private String acceptorEmailSnapshot;
    @Column
    private Long acceptorOrganizationIdSnapshot;
    @Column
    private String acceptorOrganizationNameSnapshot;

    protected void captureAttribution() {
        if (acceptorUserIdSnapshot == null && user != null) {
            acceptorUserIdSnapshot = user.getId();
            acceptorNameSnapshot = user.getName();
            acceptorEmailSnapshot = user.getEmail();
            acceptorOrganizationIdSnapshot = user.getOrganization() == null ? null : user.getOrganization().getId();
            acceptorOrganizationNameSnapshot = user.getOrganizationName();
        }
    }

    @Column(nullable=false)
    @org.hibernate.annotations.ColumnDefault("true")
    private boolean included = true;
    @Column(nullable=false)
    @org.hibernate.annotations.ColumnDefault("1")
    private int invitationRound = 1;
    private Integer acceptedRound;
    private Instant removedAt;
    private Long removedByUserIdSnapshot;
    private String removedByNameSnapshot;
    private Long historicalOrganizationId;
    private String historicalOrganizationName;
    private boolean historicalTargetUnresolved;
    private Instant cleanedAt;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "campaign_id", nullable = false)
    private Campaign campaign;

    @Column(length = 255)
    private String email;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "organization_id")
    private com.master_thesis.maturity_assessment.organizations.Organization organization;

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "invitation_status", nullable = false, length = 16)
    @org.hibernate.annotations.ColumnDefault("'PENDING'")
    private CampaignInvitationStatus invitationStatus = CampaignInvitationStatus.PENDING;

    private Instant resolvedAt;

    @Column(nullable = false)
    @org.hibernate.annotations.ColumnDefault("false")
    private boolean recipientRejected;

    @jakarta.persistence.ElementCollection
    @jakarta.persistence.CollectionTable(name = "campaign_invitation_recipients", joinColumns = @JoinColumn(name = "assignment_id"))
    @Column(name = "email", nullable = false)
    private java.util.Set<String> invitedEmails = new java.util.LinkedHashSet<>();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private com.master_thesis.maturity_assessment.auth.models.User user;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @OneToOne(mappedBy = "campaignParticipant", fetch = FetchType.LAZY)
    private Assessment assessment;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void normalizeIdentityFields() {
        captureAttribution();
        if(invitationRound==1 && acceptedRound==null && invitationStatus==CampaignInvitationStatus.ACCEPTED)acceptedRound=1;
        if (email != null) {
            email = email.trim().toLowerCase(Locale.ROOT);
        }
    }

    @Transient
    public boolean hasCompleted() {
        if (assessment == null || assessment.getStatus() == null) {
            return false;
        }
        AssessmentStatus status = assessment.getStatus();
        return status == AssessmentStatus.PENDING_REVIEW
                || status == AssessmentStatus.COMPLETED;
    }
}
