package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.models.Campaign;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignRepository;
import com.master_thesis.maturity_assessment.config.GlobalExceptionHandler;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CampaignProfileServiceTest {
    private final CampaignRepository campaigns = mock(CampaignRepository.class);
    private final AssessmentRepository assessments = mock(AssessmentRepository.class);
    private final AssessmentAccess access = mock(AssessmentAccess.class);
    private final EntityManager entities = mock(EntityManager.class);
    private final CampaignProfileService service = new CampaignProfileService(campaigns, assessments, access, entities);
    private final User actor = new User();
    private final Campaign campaign = new Campaign();

    @BeforeEach
    void setup() {
        actor.setId(3L);
        var guard=mock(CampaignMutationGuard.class);when(guard.lock(7L,actor)).thenReturn(campaign);org.springframework.test.util.ReflectionTestUtils.setField(service,"guard",guard);
        campaign.setCreatedBy(actor);
        campaign.setProfileRevision(4);
        when(campaigns.lockById(7L)).thenReturn(Optional.of(campaign));
    }

    private void assertContract(String code, Runnable action) {
        var failure = assertThrows(IllegalOperationException.class, action::run);
        assertEquals(code, failure.getErrorCode());
        var response = new GlobalExceptionHandler().handleIllegalOperationException(failure);
        assertEquals(400, response.getStatusCode().value());
        assertEquals(code, response.getBody().getErrorCode());
        assertEquals(4, campaign.getProfileRevision());
        assertNull(campaign.getTargetProfile());
        verify(access,never()).lockActor(any());
    }

    @Test
    void staleRevisionRequiresRefreshBeforeMutatingDrafts() {
        assertContract("CAMPAIGN_PROFILE_STALE", () -> service.update(7L, actor, new CampaignProfileService.Update(3, null,0L)));
        verifyNoInteractions(assessments, entities);
    }

    @ParameterizedTest
    @EnumSource(value = AssessmentStatus.class, names = {"PENDING_REVIEW", "CHANGES_REQUESTED", "COMPLETED"})
    void submittedAssessmentsLockProfileWithoutChanges(AssessmentStatus status) {
        var assessment = new Assessment(); assessment.setId(12L); assessment.setStatus(status);
        when(assessments.findByCampaignIdOrderByCreatedAtDescIdDesc(7L)).thenReturn(List.of(assessment));
        assertContract("CAMPAIGN_PROFILE_LOCKED", () -> service.update(7L, actor, new CampaignProfileService.Update(4, null,0L)));
        assertEquals(status, assessment.getStatus());
        verify(assessments).lockIdentity(12L);
        verify(entities).refresh(assessment);
    }
}
