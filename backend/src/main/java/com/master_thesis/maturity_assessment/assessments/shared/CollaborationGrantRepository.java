package com.master_thesis.maturity_assessment.assessments.shared;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface CollaborationGrantRepository extends JpaRepository<CollaborationGrant, Long> {
    @org.springframework.data.jpa.repository.Query("select g from CollaborationGrant g where g.status=com.master_thesis.maturity_assessment.assessments.shared.CollaborationGrant.Status.PENDING and ((g.organization is null and (g.recipientUserId=:userId or (g.recipientUserId is null and g.email=:email))) or g.organization.id=:organizationId)")
    List<CollaborationGrant> pendingFor(Long userId, String email, Long organizationId);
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
