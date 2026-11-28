package com.master_thesis.maturity_assessment.assessments.shared;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.organizations.Organization;

@Entity @Table(name = "assessment_collaboration_grants") @Getter @Setter
public class CollaborationGrant {
    public enum Status { PENDING, ACCEPTED, DECLINED, REVOKED, EXPIRED, ACCOUNT_REJECTED }
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(nullable = false) private Assessment assessment;
    @ManyToOne(fetch = FetchType.LAZY) private Organization organization;
    @Column(length = 255) private String email;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Status status = Status.PENDING;
    @Column(nullable = false) private Instant expiresAt;
    @Column(nullable = false) private Instant createdAt = Instant.now();
    private Long recipientUserId;
    private Long acceptedBy;
}
