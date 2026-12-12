package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess;
import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.organizations.*;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OrganizationCampaignServiceTest {
    final CampaignParticipantRepository targets = mock(CampaignParticipantRepository.class);
    final CampaignPublicationRepository publications = mock(CampaignPublicationRepository.class);
    final AssessmentAccess access = mock(AssessmentAccess.class);
    final OrganizationCampaignService service = new OrganizationCampaignService(targets, publications, access, mock(CampaignProgressReader.class));

    User actor(boolean administrator) {
        User u = new User(); u.setId(7L); u.setRole(UserRole.USER);
        Organization o = new Organization(); o.setId(3L); o.setName("Host"); u.setOrganization(o);
        u.setOrganizationAccess(OrganizationAccess.ACTIVE); u.setOrganizationAdministrator(administrator); return u;
    }
    CampaignParticipant row(long id) {
        MaturityModel m = new MaturityModel(); m.setId(1L); m.setName("Model"); m.setVersion(2);
        Campaign c = new Campaign(); c.setId(id); c.setName("Campaign " + id); c.setMaturityModel(m);
        c.setEndsAt(Instant.now().plusSeconds(3600));
        CampaignParticipant p = new CampaignParticipant(); p.setId(id * 10); p.setCampaign(c); p.setInvitationStatus(CampaignInvitationStatus.ACCEPTED); return p;
    }
    @Test void membersDiscoverSeveralCampaignsIncludingFinalizedAndClosedSubmissions() {
        User actor = actor(false); var open = row(1); var closed = row(2); var done = row(3); var pending = row(4);
        closed.getCampaign().setEndsAt(Instant.now().minusSeconds(10)); done.getCampaign().setFinalizedAt(Instant.now());
        pending.setInvitationStatus(CampaignInvitationStatus.PENDING);
        var publication = new CampaignPublication(); publication.setCampaignId(3L); publication.setPublishedAt(Instant.now());
        when(targets.organizationParticipation(3L)).thenReturn(List.of(open, closed, done, pending));
        when(publications.findByCampaignIdIn(List.of(1L, 2L, 3L))).thenReturn(List.of(publication));
        var result = service.list(actor);
        assertEquals(List.of("OPEN", "REVIEW", "COMPLETED"), result.stream().map(r -> r.status()).toList());
        assertEquals(publication.getPublishedAt(), result.get(2).reportPublishedAt());
        assertTrue(result.stream().noneMatch(r -> r.canDecide()));
        verify(targets).organizationParticipation(3L);
    }
    @Test void administratorsSeeInvitationsAndRemovedWorkHasNoAssessmentLink() {
        var pending = row(1); pending.setInvitationStatus(CampaignInvitationStatus.PENDING);
        var removed = row(2); removed.setIncluded(false); var assessment = new Assessment(); assessment.setId(99L); assessment.setStatus(AssessmentStatus.DRAFT); removed.setAssessment(assessment);
        when(targets.organizationParticipation(3L)).thenReturn(List.of(pending, removed));
        when(publications.findByCampaignIdIn(any())).thenReturn(List.of());
        var result = service.list(actor(true));
        assertTrue(result.getFirst().canDecide()); assertFalse(result.get(1).canOpenAssessment());
        assertNull(result.get(1).assessmentId()); assertTrue(result.get(1).retainedWork());
    }
    @Test void detailRequiresOrganizationParticipationAndPreservesLegacyAssignmentIdentity() {
        var a = row(1); var b = row(1); a.setId(10L); b.setId(11L);
        a.getCampaign().setKind(CampaignKind.LEGACY_ARCHIVE); b.getCampaign().setKind(CampaignKind.LEGACY_ARCHIVE);
        when(targets.organizationParticipationInCampaign(1L, 3L)).thenReturn(List.of(a, b));
        assertEquals(11L, service.detail(1L, 11L, actor(false)).assignmentId());
        assertThrows(ResourceNotFoundException.class, () -> service.detail(1L, 999L, actor(false)));
        when(targets.organizationParticipationInCampaign(2L, 3L)).thenReturn(List.of());
        assertThrows(ResourceNotFoundException.class, () -> service.detail(2L, null, actor(false)));
    }
    @Test void ordinaryMembersCannotManageCampaignsEvenIfTheyCreatedThem() {
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> CampaignPolicy.requireCurator(actor(true)));
        var curator = actor(false); curator.setRole(UserRole.CURATOR); assertDoesNotThrow(() -> CampaignPolicy.requireCurator(curator));
    }
}
