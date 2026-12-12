package com.master_thesis.maturity_assessment.campaigns.repository;

import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CampaignParticipantRepository extends JpaRepository<CampaignParticipant, Long> {
    @EntityGraph(attributePaths = {"campaign", "campaign.maturityModel", "assessment"})
    @Query("select p from CampaignParticipant p left join p.organization o where o.id = :organizationId or p.historicalOrganizationId = :organizationId order by p.createdAt desc, p.id desc")
    List<CampaignParticipant> organizationParticipation(Long organizationId);

    @EntityGraph(attributePaths = {"campaign", "campaign.maturityModel", "assessment"})
    @Query("select p from CampaignParticipant p left join p.organization o where p.campaign.id = :campaignId and (o.id = :organizationId or p.historicalOrganizationId = :organizationId) order by p.id")
    List<CampaignParticipant> organizationParticipationInCampaign(Long campaignId, Long organizationId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from CampaignParticipant p where p.id = :id")
    Optional<CampaignParticipant> lockById(Long id);

    @Query("select p from CampaignParticipant p where (p.organization is null and (p.user.id = :userId or (p.user is null and p.invitationStatus=com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus.PENDING and lower(p.email) = lower(:email)))) or p.organization.id = :organizationId order by p.createdAt desc")
    List<CampaignParticipant> incoming(Long userId, String email, Long organizationId);

    List<CampaignParticipant> findByCampaignIdOrderByCreatedAtAsc(Long campaignId);

    @EntityGraph(attributePaths = "assessment")
    @Query("""
            SELECT participant
            FROM CampaignParticipant participant
            WHERE participant.campaign.id = :campaignId
            ORDER BY participant.createdAt ASC
            """)
    List<CampaignParticipant> findWithAssessmentByCampaignId(
            @Param("campaignId") Long campaignId);

    long countByCampaignId(Long campaignId);

    @Query("""
            SELECT COUNT(participant)
            FROM CampaignParticipant participant
            JOIN participant.assessment assessment
            WHERE participant.campaign.id = :campaignId
              AND assessment.status IN :completedStatuses
            """)
    long countCompletedByCampaignId(
            @Param("campaignId") Long campaignId,
            @Param("completedStatuses") Collection<AssessmentStatus> completedStatuses
    );

    boolean existsByUserId(Long userId);
    void deleteByUserId(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM CampaignParticipant p WHERE p.campaign.id = :campaignId AND p.organization IS NULL AND (p.user.id = :userId OR (p.user IS NULL AND p.acceptorUserIdSnapshot IS NULL AND lower(p.email) = lower(:email)))")
    Optional<CampaignParticipant> findClaimable(@Param("campaignId") Long campaignId, @Param("email") String email, @Param("userId") Long userId);

    @EntityGraph(attributePaths = { "campaign", "campaign.maturityModel", "user" })
    Optional<CampaignParticipant> findByCampaignIdAndUserId(Long campaignId, Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM CampaignParticipant p WHERE p.campaign.id = :campaignId AND p.user.id = :userId")
    Optional<CampaignParticipant> findForResponse(@Param("campaignId") Long campaignId, @Param("userId") Long userId);

    @EntityGraph(attributePaths = { "campaign", "campaign.createdBy" })
    Optional<CampaignParticipant> findByIdAndCampaignIdAndCampaignCreatedById(
            Long id,
            Long campaignId,
            Long creatorId
    );

    @Query("""
            SELECT CASE WHEN COUNT(participant) > 0 THEN true ELSE false END
            FROM CampaignParticipant participant
            WHERE participant.campaign.id = :campaignId
              AND lower(participant.email) = lower(:email)
            """)
    boolean existsByCampaignIdAndEmailIgnoreCase(
            @Param("campaignId") Long campaignId,
            @Param("email") String email
    );
}
