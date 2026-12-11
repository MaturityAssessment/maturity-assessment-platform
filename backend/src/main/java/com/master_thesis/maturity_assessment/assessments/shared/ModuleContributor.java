package com.master_thesis.maturity_assessment.assessments.shared;

import jakarta.persistence.*;
import lombok.*;
import java.io.Serializable;
import java.time.Instant;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;

/** Historical actor IDs deliberately have no users FK. */
@Entity @Table(name="assessment_module_contributors") @Getter @Setter
public class ModuleContributor {
    @Embeddable @Data @NoArgsConstructor @AllArgsConstructor
    public static class Key implements Serializable {
        private Long assessmentId;
        private Long moduleId;
        private Long actorUserIdSnapshot;
    }
    @EmbeddedId private Key id;
    @MapsId("assessmentId") @ManyToOne(fetch=FetchType.LAZY) private Assessment assessment;
    @MapsId("moduleId") @ManyToOne(fetch=FetchType.LAZY) private Module module;
    @Column(nullable=false) private String actorNameSnapshot;
    @Column(nullable=false) private String actorOrganizationNameSnapshot;
    @Column(nullable=false) private Instant firstContributedAt;
    @Column(nullable=false) private Instant lastContributedAt;
    @Column(nullable=false,length=32) private String source;
}
