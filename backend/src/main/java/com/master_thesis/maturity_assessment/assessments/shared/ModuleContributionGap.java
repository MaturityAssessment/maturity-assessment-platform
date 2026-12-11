package com.master_thesis.maturity_assessment.assessments.shared;

import jakarta.persistence.*;
import lombok.*;
import java.io.Serializable;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;

/** A missing historical author cannot be repaired by assigning someone today. */
@Entity @Table(name="assessment_module_contribution_gaps") @Getter @Setter
public class ModuleContributionGap {
    @Embeddable @Data @NoArgsConstructor @AllArgsConstructor
    public static class Key implements Serializable { private Long assessmentId; private Long moduleId; }
    @EmbeddedId private Key id;
    @MapsId("assessmentId") @ManyToOne(fetch=FetchType.LAZY) private Assessment assessment;
    @MapsId("moduleId") @ManyToOne(fetch=FetchType.LAZY) private Module module;
}
