package com.master_thesis.maturity_assessment.campaigns.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.dto.*;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignPublicationRepository;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CampaignPublicationServiceTest {
    final CampaignPublicationRepository publications = mock(CampaignPublicationRepository.class);
    final CampaignMutationGuard guard = mock(CampaignMutationGuard.class);
    final CampaignService campaigns = mock(CampaignService.class);
    final CampaignPublicationService service = new CampaignPublicationService(publications, guard, campaigns);
    final User actor = new User();
    Campaign campaign(boolean finalized) {
        Campaign c = new Campaign(); c.setId(1L); c.setName("Benchmark"); c.setEndsAt(Instant.now());
        MaturityModel m = new MaturityModel(); m.setName("Model"); m.setVersion(1); c.setMaturityModel(m);
        if (finalized) { c.setFinalizedAt(Instant.now()); c.setFrozenSummary(new ObjectMapper().createObjectNode()); }
        when(guard.lock(1L, actor)).thenReturn(c); return c;
    }
    CampaignResultsResponse results() {
        var r = new CampaignResultsResponse(); r.setRequestedAssignmentCount(3); r.setCompletedAssessmentCount(2); r.setOverallAverage(.75);
        var privateResult = new CampaignResultsResponse.ParticipantResult(); privateResult.setEmail("private@example.test"); privateResult.setOrganizationName("Private organization"); privateResult.setAssessmentId(99L);
        r.setParticipants(List.of(privateResult)); r.setDimensions(List.of()); r.setMaturityLevels(List.of());
        when(campaigns.getCampaignResults(1L, actor)).thenReturn(r); return r;
    }
    @Test void publicationRequiresFinalizationAndPublicReadsRequireExplicitPublication() {
        campaign(false);
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> service.publish(1L, actor, 0L));
        assertThrows(ResourceNotFoundException.class, () -> service.publicReport(1L));
        verify(publications, never()).save(any());
    }
    @Test void previewAndPublicationUseOnlyAggregateFieldsAndPublishingIsIdempotent() throws Exception {
        campaign(true); results();
        var preview = service.preview(1L, actor); assertNull(preview.publishedAt());
        verify(publications, never()).save(any());
        when(publications.save(any())).thenAnswer(call -> call.getArgument(0));
        var report = service.publish(1L, actor, 0L); assertNotNull(report.publishedAt());
        var json = new ObjectMapper().findAndRegisterModules().writeValueAsString(report);
        assertFalse(json.contains("private@example")); assertFalse(json.contains("Private organization"));
        assertFalse(json.contains("assessmentId")); assertFalse(json.contains("participants"));
        assertEquals(3, report.requestedAssignmentCount()); assertEquals(.75, report.overallAverage());
        var stored = new CampaignPublication(); stored.setCampaignId(1L); stored.setPublishedAt(report.publishedAt()); stored.setReport(report);
        when(publications.findById(1L)).thenReturn(Optional.of(stored));
        assertEquals(report, service.publish(1L, actor, 0L)); assertEquals(report, service.publicReport(1L));
        verify(publications, times(1)).save(any());
    }
    @Test void staleManagementRevisionCannotPublish() {
        campaign(true); assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> service.publish(1L, actor, 5L));
        verify(publications, never()).save(any());
    }
    @Test void publicationUsesFrozenModelMetadataEvenIfTheModelIsRenamedLater() {
        var c = campaign(true); results();
        c.setFrozenSummary(new ObjectMapper().valueToTree(Map.of("detail", Map.of("maturityModelName", "Model at finalization", "maturityModelVersion", 2))));
        c.getMaturityModel().setName("Later name");
        var preview = service.preview(1L, actor);
        assertEquals("Model at finalization", preview.maturityModelName()); assertEquals(2, preview.maturityModelVersion());
    }
}
