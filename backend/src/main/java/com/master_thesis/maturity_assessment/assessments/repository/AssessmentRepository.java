package com.master_thesis.maturity_assessment.assessments.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface AssessmentRepository extends JpaRepository<Assessment, Long> {
    @Query("select a.id from Assessment a where a.status = com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus.DRAFT and a.campaign.endsAt <= :now and exists (select s.id from PracticeSession s where s.assessment.id = a.id and s.editor is not null)")
    List<Long> expiredCampaignDrafts(java.time.Instant now);

    @Query("SELECT a FROM Assessment a WHERE a.assessedOrganization.id = :organizationId ORDER BY a.createdAt DESC, a.id DESC")
    List<Assessment> findByAssessedOrganization(@Param("organizationId") Long organizationId);
    @EntityGraph(attributePaths = { "user", "campaign", "campaignParticipant" })
    @Query("SELECT a FROM Assessment a WHERE a.assessedOrganization.id = :organizationId ORDER BY a.createdAt DESC, a.id DESC")
    List<Assessment> findByUserOrganizationIdOrderByCreatedAtDescIdDesc(Long organizationId);

    List<Assessment> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    List<Assessment> findByCampaignIsNullAndUserIdOrderByCreatedAtDescIdDesc(Long userId);

    List<Assessment> findByOverallMaturityLevel(String maturityLevel);

    List<Assessment> findByStatusOrderByUpdatedAtDescIdDesc(AssessmentStatus status);

    List<Assessment> findByUserIdAndStatusOrderByUpdatedAtDescIdDesc(Long userId, AssessmentStatus status);

    List<Assessment> findByCampaignIsNullAndSharedFalseAndUserIdAndStatusOrderByUpdatedAtDescIdDesc(Long userId, AssessmentStatus status);

    Optional<Assessment> findByUserIdAndMaturityModelIdAndStatus(Long userId, Long maturityModelId, AssessmentStatus status);

    Optional<Assessment> findByCampaignIsNullAndSharedFalseAndUserIdAndMaturityModelIdAndStatus(Long userId, Long maturityModelId, AssessmentStatus status);

    List<Assessment> findByUserIdAndStatusAndMaturityModelIdInOrderByUpdatedAtDescIdDesc(
            Long userId,
            AssessmentStatus status,
            Collection<Long> maturityModelIds
    );

    List<Assessment> findByCampaignIsNullAndSharedFalseAndUserIdAndStatusAndMaturityModelIdInOrderByUpdatedAtDescIdDesc(
            Long userId,
            AssessmentStatus status,
            Collection<Long> maturityModelIds
    );

    List<Assessment> findByMaturityModelId(Long maturityModelId);

    @EntityGraph(attributePaths = "campaignParticipant")
    List<Assessment> findByCampaignIdOrderByCreatedAtDescIdDesc(Long campaignId);

    boolean existsByCampaignId(Long campaignId);

    Optional<Assessment> findByCampaignParticipantId(Long campaignParticipantId);

    @Query("""
            SELECT a
            FROM Assessment a
            LEFT JOIN FETCH a.user
            LEFT JOIN FETCH a.campaign
            LEFT JOIN FETCH a.campaignParticipant
            ORDER BY a.createdAt DESC
            """)
    List<Assessment> findAllWithUser();

    @Query("""
            SELECT a
            FROM Assessment a
            LEFT JOIN FETCH a.user
            LEFT JOIN FETCH a.campaign
            LEFT JOIN FETCH a.campaignParticipant
            WHERE a.id = :id
            """)
    Optional<Assessment> findByIdWithUser(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Assessment a WHERE a.id = :id")
    Optional<Assessment> findByIdForUpdate(@Param("id") Long id);

    // Shared actors can differ from the creator: do not lock a joined creator row
    // before the actor, which would invert locks for reciprocal collaboration.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Assessment a WHERE a.id = :id")
    Optional<Assessment> findSharedByIdForUpdate(@Param("id") Long id);

    // Scalar lock also works for an assessment just inserted/merged by the
    // multipart workflow, without upgrading Hibernate's joined entity holders.
    @Query(value = "SELECT id FROM assessments WHERE id = :id FOR UPDATE", nativeQuery = true)
    Optional<Long> lockIdentity(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT a
            FROM Assessment a
            WHERE a.id = :id AND a.campaignParticipant.id = :participantId
            """)
    Optional<Assessment> findCampaignAssessmentByIdForUpdate(
            @Param("id") Long id,
            @Param("participantId") Long participantId
    );
}
