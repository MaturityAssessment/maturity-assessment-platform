package com.master_thesis.maturity_assessment.assessments.models;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import lombok.ToString;
import lombok.EqualsAndHashCode;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "evidence")
@Data
@NoArgsConstructor
@AllArgsConstructor
@ToString(exclude = { "assessment", "practice", "uploadedBy", "referencedQuestions" })
@EqualsAndHashCode(exclude = { "assessment", "practice", "uploadedBy", "referencedQuestions" })
public class Evidence {

    @Column(updatable = false)
    private Long uploaderUserIdSnapshot;
    @Column(updatable = false)
    private String uploaderNameSnapshot;
    @Column(updatable = false)
    private String uploaderEmailSnapshot;

    @jakarta.persistence.PrePersist
    protected void captureAttribution() {
        if (uploaderUserIdSnapshot == null && uploadedBy != null) {
            uploaderUserIdSnapshot = uploadedBy.getId();
            uploaderNameSnapshot = uploadedBy.getName();
            uploaderEmailSnapshot = uploadedBy.getEmail();
        }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assessment_id", nullable = false)
    private Assessment assessment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "practice_id", nullable = false)
    private Practice practice;

    @Column(name = "requirement_code", length = 64)
    private String requirementCode;

    @Column(name = "collected_at")
    private java.time.LocalDate collectedAt;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "evidence_question_references",
            joinColumns = @JoinColumn(name = "evidence_id"),
            inverseJoinColumns = @JoinColumn(name = "question_id"))
    private Set<Question> referencedQuestions = new LinkedHashSet<>();

    @Enumerated(EnumType.STRING)
    @Column(name = "evidence_type", length = 20)
    private EvidenceType evidenceType = EvidenceType.FILE;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "external_url", length = 1000)
    private String externalUrl;

    @Column(name = "file_name", length = 255)
    private String fileName;

    @Column(name = "file_path", length = 500)
    private String filePath;

    @Column(name = "file_size")
    private Long fileSize;

    @Column(name = "file_type", length = 100)
    private String fileType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "uploaded_by_user_id")
    private User uploadedBy;

    @CreationTimestamp
    @Column(name = "uploaded_at", nullable = false, updatable = false)
    private LocalDateTime uploadedAt;
}
