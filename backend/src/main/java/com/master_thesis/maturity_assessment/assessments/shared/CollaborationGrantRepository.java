package com.master_thesis.maturity_assessment.assessments.shared;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface CollaborationGrantRepository extends JpaRepository<CollaborationGrant, Long> {
    @org.springframework.data.jpa.repository.Query("select g.assessment.id from CollaborationGrant g where g.id = :grantId")
    java.util.Optional<Long> assessmentIdForGrant(Long grantId);
    List<CollaborationGrant> findByAssessmentIdOrderByIdAsc(Long assessmentId);
    List<CollaborationGrant> findByStatusAndEmailOrStatusAndOrganizationId(
        CollaborationGrant.Status personalStatus, String email, CollaborationGrant.Status organizationStatus, Long organizationId);
    List<CollaborationGrant> findByStatusAndAcceptedByAndOrganizationIsNullOrStatusAndOrganizationId(
        CollaborationGrant.Status personalStatus, Long userId, CollaborationGrant.Status organizationStatus, Long organizationId);
    boolean existsByAssessmentIdAndStatusAndAcceptedByAndOrganizationIsNull(Long assessmentId, CollaborationGrant.Status status, Long userId);
    boolean existsByAssessmentIdAndStatusAndOrganizationId(Long assessmentId, CollaborationGrant.Status status, Long organizationId);
}
