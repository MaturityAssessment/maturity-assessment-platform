package com.master_thesis.maturity_assessment.assessments.shared;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.Instant;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.auth.models.User;

/** Persistent revision survives lease release; fresh random tokens fence old clients. */
@Entity @Table(name = "assessment_practice_sessions", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"assessment_id", "practice_id"}), @UniqueConstraint(columnNames = "editor_id")})
@Getter @Setter
public class PracticeSession {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(nullable = false) private Assessment assessment;
    @Column(nullable = false) private Long practiceId;
    @ManyToOne(fetch = FetchType.LAZY) private User editor;
    private String token;
    private Instant expiresAt;
    @Column(nullable = false) private long revision;
    public void close() { editor = null; token = null; expiresAt = null; }
    public boolean active(Instant now) { return editor != null && expiresAt != null && expiresAt.isAfter(now); }
}
