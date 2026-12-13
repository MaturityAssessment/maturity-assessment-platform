package com.master_thesis.maturity_assessment.campaigns;

import com.master_thesis.maturity_assessment.organizations.TestOrganizations;
import com.master_thesis.maturity_assessment.organizations.OrganizationRepository;


import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.models.Evidence;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.repository.EvidenceRepository;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.auth.models.UserRole;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignParticipantRepository;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignRepository;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.maturity_models.repository.PracticeRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.flyway.enabled=true"
})
class CampaignPersistenceIntegrationTest {
    @Autowired OrganizationRepository organizations;

    @Autowired
    private CampaignRepository campaignRepository;

    @Autowired
    private CampaignParticipantRepository participantRepository;

    @Autowired
    private AssessmentRepository assessmentRepository;

    @Autowired
    private EvidenceRepository evidenceRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MaturityModelRepository maturityModelRepository;

    @Autowired
    private PracticeRepository practiceRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void persistsAndLoadsValidCampaignGraph() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        Campaign campaign = saveCampaign(owner, model);
        CampaignParticipant participant = saveParticipant(campaign, uniqueEmail(), hash('a'));
        Assessment assessment = saveCampaignAssessment(campaign, participant, model, AssessmentStatus.DRAFT);
        Practice practice = savePractice();

        Evidence evidence = new Evidence();
        evidence.setAssessment(assessment);
        evidence.setPractice(practice);
        evidence.setUploadedBy(participant.getUser());
        Evidence savedEvidence = evidenceRepository.saveAndFlush(evidence);

        CampaignParticipant loaded = participantRepository.findByCampaignIdAndUserId(campaign.getId(), participant.getUser().getId())
                .orElseThrow();
        CampaignParticipant locked = participantRepository
                .findForResponse(campaign.getId(), participant.getUser().getId())
                .orElseThrow();
        assertEquals(campaign.getId(), loaded.getCampaign().getId());
        assertEquals(participant.getId(), locked.getId());
        assertEquals(assessment.getId(), loaded.getAssessment().getId());
        assertEquals(participant.getUser().getId(), savedEvidence.getUploadedBy().getId());
        assertFalse(loaded.hasCompleted());
        assertEquals(loaded.getId(), participantRepository.organizationParticipationInCampaign(
                campaign.getId(), loaded.getOrganization().getId()).getFirst().getId());
        assertEquals(
                assessment.getId(),
                assessmentRepository.findByCampaignParticipantId(participant.getId())
                        .orElseThrow()
                        .getId()
        );
        assertEquals(
                assessment.getId(),
                assessmentRepository.findCampaignAssessmentByIdForUpdate(
                        assessment.getId(),
                        participant.getId()
                ).orElseThrow().getId()
        );
    }

    @Test
    void normalizesParticipantIdentityFields() {
        Campaign campaign = saveCampaign(saveOwner(), saveModel());
        CampaignParticipant participant = saveParticipant(
                campaign,
                "  INVITED." + UUID.randomUUID() + "@EXAMPLE.COM  ",
                "A".repeat(64)
        );

        assertEquals(participant.getUser().getEmail(), participant.getUser().getEmail().toLowerCase());
        org.junit.jupiter.api.Assertions.assertNull(participant.getEmail());
        assertEquals(participant.getUser().getOrganization().getId(), participant.getOrganization().getId());
        assertNotNull(participant.getUser());
    }

    @Test
    void rejectsDuplicateOrganizationWithinCampaign() {
        Campaign campaign = saveCampaign(saveOwner(), saveModel());
        String email = uniqueEmail();
        saveParticipant(campaign, email, hash('a'));

        assertThrows(
                DataIntegrityViolationException.class,
                () -> saveParticipant(campaign, email.toUpperCase(), hash('b'))
        );
    }

    @Test
    void allowsSameOrganizationInDifferentCampaigns() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        String email = uniqueEmail();

        CampaignParticipant first = saveParticipant(
                saveCampaign(owner, model),
                email,
                hash('a')
        );
        CampaignParticipant second = saveParticipant(
                saveCampaign(owner, model),
                email.toUpperCase(),
                hash('b')
        );

        assertNotNull(first.getId());
        assertNotNull(second.getId());
        assertEquals(first.getOrganization().getId(),second.getOrganization().getId());
    }

    @Test
    void allowsOrdinaryAndMultipleCampaignDraftsForSameOrganizationAndModel() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        String email = uniqueEmail();
        Campaign first = saveCampaign(owner, model);
        Campaign second = saveCampaign(owner, model);
        CampaignParticipant one = saveParticipant(first, email, "");
        CampaignParticipant two = saveParticipant(second, email, "");
        Assessment firstDraft=saveCampaignAssessment(first, one, model, AssessmentStatus.DRAFT);
        Assessment secondDraft=saveCampaignAssessment(second, two, model, AssessmentStatus.DRAFT);
        insertCampaignAssessment(model.getId(), null, null, one.getUser().getId());
        List<Assessment> drafts=assessmentRepository.findByAssessedOrganization(one.getOrganization().getId());
        assertEquals(3,drafts.size());
        Assessment ordinary=drafts.stream().filter(a->a.getCampaign()==null).findFirst().orElseThrow();
        org.junit.jupiter.api.Assertions.assertNull(ordinary.getCampaignParticipant());
        assertEquals(AssessmentStatus.DRAFT,ordinary.getStatus());assertEquals(model.getId(),ordinary.getMaturityModelId());
        assertEquals(one.getUser().getId(),ordinary.getUser().getId());assertTrue(ordinary.isShared());
        assertEquals(one.getOrganization().getId(),ordinary.getAssessedOrganization().getId());
        assertEquals(3,drafts.stream().map(Assessment::getId).distinct().count());
        assertEquals(first.getId(),firstDraft.getCampaign().getId());assertEquals(one.getId(),firstDraft.getCampaignParticipant().getId());
        assertEquals(second.getId(),secondDraft.getCampaign().getId());assertEquals(two.getId(),secondDraft.getCampaignParticipant().getId());
    }

    @Test
    void rejectsCampaignWithMissingCreator() {
        MaturityModel model = saveModel();

        assertThrows(
                DataIntegrityViolationException.class,
                () -> jdbcTemplate.update(
                        """
                        INSERT INTO campaigns (
                            name, ends_at, maturity_model_id, created_by_user_id
                        ) VALUES (?, CURRENT_TIMESTAMP + INTERVAL '1 day', ?, ?)
                        """,
                        "Missing creator",
                        model.getId(),
                        Long.MAX_VALUE
                )
        );
    }

    @Test
    void rejectsBlankCampaignName() {
        User owner = saveOwner();
        MaturityModel model = saveModel();

        assertThrows(
                DataIntegrityViolationException.class,
                () -> jdbcTemplate.update(
                        """
                        INSERT INTO campaigns (
                            name, ends_at, maturity_model_id, created_by_user_id
                        ) VALUES ('   ', CURRENT_TIMESTAMP + INTERVAL '1 day', ?, ?)
                        """,
                        model.getId(),
                        owner.getId()
                )
        );
    }

    @Test
    void rejectsCampaignEndingBeforeCreation() {
        User owner = saveOwner();
        MaturityModel model = saveModel();

        assertThrows(
                DataIntegrityViolationException.class,
                () -> jdbcTemplate.update(
                        """
                        INSERT INTO campaigns (
                            name, ends_at, maturity_model_id, created_by_user_id
                        ) VALUES (?, CURRENT_TIMESTAMP - INTERVAL '1 day', ?, ?)
                        """,
                        "Already ended",
                        model.getId(),
                        owner.getId()
                )
        );
    }

    @Test
    void rejectsCampaignWithMissingModel() {
        User owner = saveOwner();

        assertThrows(
                DataIntegrityViolationException.class,
                () -> jdbcTemplate.update(
                        """
                        INSERT INTO campaigns (
                            name, ends_at, maturity_model_id, created_by_user_id
                        ) VALUES (?, CURRENT_TIMESTAMP + INTERVAL '1 day', ?, ?)
                        """,
                        "Missing model",
                        Long.MAX_VALUE,
                        owner.getId()
                )
        );
    }

    @Test
    void rejectsParticipantWithMissingCampaign() {
        assertThrows(
                DataIntegrityViolationException.class,
                () -> jdbcTemplate.update(
                        """
                        INSERT INTO campaign_participants (
                            campaign_id, email, user_id
                        ) VALUES (?, ?, ?)
                        """,
                        Long.MAX_VALUE,
                        uniqueEmail(),
                        Long.MAX_VALUE
                )
        );
    }

    @Test
    void rejectsCampaignAssessmentUsingWrongModel() {
        User owner = saveOwner();
        MaturityModel campaignModel = saveModel();
        MaturityModel otherModel = saveModel();
        Campaign campaign = saveCampaign(owner, campaignModel);
        CampaignParticipant participant = saveParticipant(campaign, uniqueEmail(), hash('a'));

        assertThrows(
                DataIntegrityViolationException.class,
                () -> insertCampaignAssessment(
                        otherModel.getId(),
                        campaign.getId(),
                        participant.getId(),
                        null
                )
        );
    }

    @Test
    void rejectsParticipantFromAnotherCampaign() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        Campaign firstCampaign = saveCampaign(owner, model);
        Campaign secondCampaign = saveCampaign(owner, model);
        CampaignParticipant firstParticipant = saveParticipant(
                firstCampaign,
                uniqueEmail(),
                hash('a')
        );

        assertThrows(
                DataIntegrityViolationException.class,
                () -> insertCampaignAssessment(
                        model.getId(),
                        secondCampaign.getId(),
                        firstParticipant.getId(),
                        null
                )
        );
    }

    @Test
    void rejectsAssessmentForDifferentOrganizationThanAssignment() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        Campaign campaign = saveCampaign(owner, model);
        CampaignParticipant participant = saveParticipant(campaign, uniqueEmail(), hash('a'));

        assertThrows(
                DataIntegrityViolationException.class,
                () -> insertCampaignAssessment(
                        model.getId(),
                        campaign.getId(),
                        participant.getId(),
                        owner.getId()
                )
        );
    }

    @Test
    void rejectsSharedAssessmentWithNoAssessedOrganization() {
        MaturityModel model = saveModel();

        assertThrows(
                DataIntegrityViolationException.class,
                () -> insertCampaignAssessment(model.getId(), null, null, null)
        );
    }

    @Test
    void rejectsSecondAssessmentForParticipant() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        Campaign campaign = saveCampaign(owner, model);
        CampaignParticipant participant = saveParticipant(campaign, uniqueEmail(), hash('a'));
        saveCampaignAssessment(campaign, participant, model, AssessmentStatus.DRAFT);

        assertThrows(
                DataIntegrityViolationException.class,
                () -> insertCampaignAssessment(
                        model.getId(),
                        campaign.getId(),
                        participant.getId(),
                        null
                )
        );
    }

    @Test
    void rejectsDeletingCampaignWithAssessmentHistory() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        Campaign campaign = saveCampaign(owner, model);
        CampaignParticipant participant = saveParticipant(campaign, uniqueEmail(), hash('a'));
        saveCampaignAssessment(campaign, participant, model, AssessmentStatus.COMPLETED);

        assertThrows(
                DataIntegrityViolationException.class,
                () -> jdbcTemplate.update(
                        "DELETE FROM campaigns WHERE id = ?",
                        campaign.getId()
                )
        );
    }

    @Test
    void derivesCompletionFromCurrentAssessmentStatus() {
        CampaignParticipant participant = new CampaignParticipant();
        assertFalse(participant.hasCompleted());

        Assessment assessment = new Assessment();
        participant.setAssessment(assessment);

        assessment.setStatus(AssessmentStatus.DRAFT);
        assertFalse(participant.hasCompleted());

        assessment.setStatus(AssessmentStatus.PENDING_REVIEW);
        assertTrue(participant.hasCompleted());

        assessment.setStatus(AssessmentStatus.COMPLETED);
        assertTrue(participant.hasCompleted());

        assessment.setStatus(AssessmentStatus.CHANGES_REQUESTED);
        assertFalse(participant.hasCompleted());
    }

    @Test
    void campaignQueriesReturnParticipantsAndDerivedCompletionCount() {
        User owner = saveOwner();
        MaturityModel model = saveModel();
        Campaign campaign = saveCampaign(owner, model);
        CampaignParticipant draftParticipant =
                saveParticipant(campaign, uniqueEmail(), hash('a'));
        CampaignParticipant completedParticipant =
                saveParticipant(campaign, uniqueEmail(), hash('b'));
        saveCampaignAssessment(
                campaign,
                draftParticipant,
                model,
                AssessmentStatus.DRAFT
        );
        saveCampaignAssessment(
                campaign,
                completedParticipant,
                model,
                AssessmentStatus.PENDING_REVIEW
        );

        assertEquals(2L, participantRepository.countByCampaignId(campaign.getId()));
        assertEquals(
                1L,
                participantRepository.countCompletedByCampaignId(
                        campaign.getId(),
                        List.of(
                                AssessmentStatus.PENDING_REVIEW,
                                AssessmentStatus.COMPLETED
                        )
                )
        );

        List<CampaignParticipant> participants =
                participantRepository.findWithAssessmentByCampaignId(campaign.getId());
        assertEquals(2, participants.size());
        assertEquals(
                1L,
                participants.stream().filter(CampaignParticipant::hasCompleted).count()
        );
    }

    private User saveOwner() {
        User user = new User();
        user.setEmail(uniqueEmail());
        user.setPassword("test-password");
        user.setName("Campaign test owner");
        user.setRole(UserRole.CURATOR);
        user.setApprovalStatus(UserApprovalStatus.APPROVED);
        return userRepository.saveAndFlush(TestOrganizations.member(user, organizations));
    }

    private MaturityModel saveModel() {
        MaturityModel model = new MaturityModel();
        model.setName("Campaign test model " + UUID.randomUUID());
        model.setDescription("Created by campaign persistence integration tests.");
        model.setIsActive(true);
        model.setAutoEvaluated(true);
        model.setVersion(1);
        return maturityModelRepository.saveAndFlush(model);
    }

    private Campaign saveCampaign(User owner, MaturityModel model) {
        Campaign campaign = new Campaign();
        campaign.setName("Campaign " + UUID.randomUUID());
        campaign.setEndsAt(Instant.now().plusSeconds(86_400));
        campaign.setCreatedBy(owner);
        campaign.setMaturityModel(model);
        return campaignRepository.saveAndFlush(campaign);
    }

    private CampaignParticipant saveParticipant(
            Campaign campaign,
            String email,
            String tokenHash
    ) {
        CampaignParticipant participant = new CampaignParticipant();
        participant.setCampaign(campaign);
        participant.setUser(userRepository.findByEmailIgnoreCase(email.trim()).orElseGet(() -> {
            User user = new User(); user.setEmail(email.trim().toLowerCase()); user.setPassword("!");
            user.setRole(UserRole.USER); return userRepository.saveAndFlush(TestOrganizations.member(user, organizations));
        }));
        participant.setOrganization(participant.getUser().getOrganization());
        participant.setInvitedEmails(java.util.Set.of(email.trim().toLowerCase()));
        return participantRepository.saveAndFlush(participant);
    }

    private Assessment saveCampaignAssessment(
            Campaign campaign,
            CampaignParticipant participant,
            MaturityModel model,
            AssessmentStatus status
    ) {
        Assessment assessment = new Assessment();
        assessment.setOverallAverage(0.0);
        assessment.setOverallPercentageScore(0.0);
        assessment.setOverallMaturityLevel("Draft");
        assessment.setIsCompleted(status == AssessmentStatus.COMPLETED);
        assessment.setStatus(status);
        assessment.setMaturityModelId(model.getId());
        assessment.setCampaign(campaign);
        assessment.setCampaignParticipant(participant);
        assessment.setUser(participant.getUser());
        assessment.setShared(true);
        assessment.setAssessedOrganization(participant.getOrganization());
        Assessment saved = assessmentRepository.saveAndFlush(assessment);
        participant.setAssessment(saved);
        return saved;
    }

    private Practice savePractice() {
        Practice practice = new Practice();
        practice.setCode("CAMPAIGN_TEST_" + UUID.randomUUID());
        practice.setName("Campaign persistence evidence practice");
        return practiceRepository.saveAndFlush(practice);
    }

    private void insertCampaignAssessment(
            Long maturityModelId,
            Long campaignId,
            Long participantId,
            Long userId
    ) {
        jdbcTemplate.update(
                """
                INSERT INTO assessments (
                    overall_average,
                    overall_maturity_level,
                    overall_percentage_score,
                    is_completed,
                    status,
                    maturity_model_id,
                    user_id,
                    campaign_id,
                    campaign_participant_id,
                    shared,
                    assessed_organization_id,
                    name,
                    reference_date,
                    created_at,
                    updated_at
                ) VALUES (0, 'Draft', 0, FALSE, 'DRAFT', ?, ?, ?, ?, TRUE, ?, ?, CURRENT_DATE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """,
                maturityModelId,
                userId,
                campaignId,
                participantId,
                userId != null ? jdbcTemplate.queryForObject("SELECT organization_id FROM users WHERE id=?",Long.class,userId)
                        : participantId == null ? null : jdbcTemplate.queryForObject("SELECT organization_id FROM campaign_participants WHERE id=?",Long.class,participantId),
                "Campaign persistence " + UUID.randomUUID()
        );
    }

    private String uniqueEmail() {
        return "campaign-" + UUID.randomUUID() + "@example.com";
    }

    private String hash(char value) {
        return String.valueOf(Character.toLowerCase(value)).repeat(64);
    }
}
