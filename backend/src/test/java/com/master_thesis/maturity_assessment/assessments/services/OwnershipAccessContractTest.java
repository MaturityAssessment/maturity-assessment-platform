package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.*;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.shared.*;
import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.organizations.*;
import org.junit.jupiter.api.*;
import org.springframework.test.util.ReflectionTestUtils;
import jakarta.persistence.EntityManager;
import java.nio.file.Path;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OwnershipAccessContractTest {
    final CollaborationGrantRepository grants=mock(CollaborationGrantRepository.class);
    final ModuleAssignmentRepository assignments=mock(ModuleAssignmentRepository.class);
    final AssessmentAvailabilityPolicy availability=spy(new AssessmentAvailabilityPolicy());
    final AssessmentAccess access=new AssessmentAccess(grants,assignments,mock(UserRepository.class),mock(EntityManager.class));
    final Organization host=new Organization(),guest=new Organization();
    final Assessment assessment=new Assessment();
    final User actor=new User();
    JsonNode fixtures;
    @BeforeEach void fixture()throws Exception {
        fixtures=new ObjectMapper().readTree(Path.of("../tests/fixtures/organization-access.json").toFile());
        ReflectionTestUtils.setField(access,"availability",availability);
        host.setId(1L);guest.setId(2L);
        assessment.setId(5L);assessment.setAssessedOrganization(host);assessment.setStatus(AssessmentStatus.DRAFT);
        // A historical creator in another organization cannot grant that organization ownership.
        User creator=new User();creator.setId(99L);creator.setOrganization(guest);assessment.setUser(creator);
        assessment.setCreatorUserIdSnapshot(99L);assessment.setCreatorOrganizationIdSnapshot(2L);
        actor.setId(10L);actor.setOrganization(host);actor.setRole(UserRole.USER);actor.setOrganizationAccess(OrganizationAccess.ACTIVE);
    }
    @Test void allActorRowsUseCurrentIdentityAndCanonicalOrganization() {
        for(JsonNode row:fixtures.get("actors")) {
            reset(grants,assignments);
            actor.setOrganization(row.get("host").asBoolean()?host:guest);
            actor.setOrganizationAdministrator(row.get("admin").asBoolean());
            actor.setRole(UserRole.valueOf(row.get("role").asText()));
            actor.setOrganizationAccess(OrganizationAccess.valueOf(row.get("access").asText()));
            when(grants.existsByAssessmentIdAndStatusAndAcceptedByAndOrganizationIsNull(5L,CollaborationGrant.Status.ACCEPTED,10L)).thenReturn(row.path("personalGrant").asBoolean());
            when(grants.existsByAssessmentIdAndStatusAndOrganizationId(5L,CollaborationGrant.Status.ACCEPTED,actor.getOrganization().getId())).thenReturn(row.path("organizationGrant").asBoolean());
            var permissions=access.permissions(assessment,actor);String label=row.get("name").asText();
            assertEquals(row.get("read").asBoolean(),permissions.canRead(),label);
            assertEquals(row.get("manage").asBoolean(),permissions.canManage(),label);
            assertEquals(row.get("edit").asBoolean(),permissions.canEditResponses(),label);
            assertEquals(row.get("edit").asBoolean(),permissions.canEditAllModules(),label);
            assertFalse(permissions.canDelete(),label);assertTrue(permissions.assignedModuleIds().isEmpty(),label);
        }
        assessment.setUser(null);assertEquals(1L,access.organizationId(assessment));
    }
    @Test void strictAssignmentsAreEligibilityAndNeverAReadGrant() {
        assessment.setModuleAssignmentsEnabled(true);
        ModuleAssignment assignment=new ModuleAssignment();assignment.setUser(actor);assignment.setModuleId(3L);
        when(assignments.findByAssessmentIdOrderByIdAsc(5L)).thenReturn(List.of(assignment));
        var permissions=access.permissions(assessment,actor);
        assertTrue(permissions.canEditResponses());assertFalse(permissions.canEditAllModules());assertEquals(Set.of(3L),permissions.assignedModuleIds());
        actor.setOrganization(guest);
        assertFalse(access.permissions(assessment,actor).canEditResponses());
    }
    @Test void allAvailabilityFixturesFenceRespondentsAndReviewerBypasses() {
        actor.setOrganizationAdministrator(true);
        for(JsonNode row:fixtures.get("availability")) {
            var state=AssessmentAvailabilityPolicy.Availability.valueOf(row.get("state").asText());
            doReturn(state).when(availability).availability(assessment);
            var permissions=access.permissions(assessment,actor);
            assertEquals(row.get("read").asBoolean(),permissions.canRead(),state.name());
            assertEquals(row.get("write").asBoolean(),permissions.canEditResponses(),state.name());
            assertEquals(row.get("write").asBoolean(),permissions.canManage(),state.name());
            actor.setOrganization(guest);actor.setRole(UserRole.CURATOR);
            assertEquals(row.get("read").asBoolean(),access.permissions(assessment,actor).canRead(),state.name());
            assertFalse(access.permissions(assessment,actor).canEditResponses());
            actor.setOrganization(host);actor.setRole(UserRole.USER);
        }
    }
}
