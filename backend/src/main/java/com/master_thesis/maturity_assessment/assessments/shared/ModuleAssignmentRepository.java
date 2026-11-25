package com.master_thesis.maturity_assessment.assessments.shared;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface ModuleAssignmentRepository extends JpaRepository<ModuleAssignment, Long> {
    List<ModuleAssignment> findByAssessmentIdOrderByIdAsc(Long assessmentId);
    boolean existsByAssessmentIdAndModuleIdAndUserId(Long assessmentId, Long moduleId, Long userId);
}
