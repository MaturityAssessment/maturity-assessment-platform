package com.master_thesis.maturity_assessment.assessments.shared;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.auth.models.User;

@Entity @Table(name = "assessment_module_assignments", uniqueConstraints = @UniqueConstraint(columnNames = {"assessment_id", "module_id", "user_id"}))
@Getter @Setter
public class ModuleAssignment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(nullable = false) private Assessment assessment;
    @Column(nullable = false) private Long moduleId;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(nullable = false) private User user;
}
