package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.shared.*;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.config.*;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.repository.PracticeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import java.time.Instant;
import java.util.*;
import static com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AssessmentLanguageErrorContractTest {
    final SharedAssessmentService service = mock(SharedAssessmentService.class, CALLS_REAL_METHODS);
    final AssessmentRepository assessments = mock(AssessmentRepository.class);
    final PracticeSessionRepository sessions = mock(PracticeSessionRepository.class);
    final ModuleAssignmentRepository assignments = mock(ModuleAssignmentRepository.class);
    final PracticeRepository practices = mock(PracticeRepository.class);
    final AssessmentAccess access = mock(AssessmentAccess.class);
    final AssessmentService assessmentService = mock(AssessmentService.class);
    final Assessment assessment = new Assessment();
    final User actor = new User();
    final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @BeforeEach void setup() {
        ReflectionTestUtils.setField(service, "assessments", assessments);
        ReflectionTestUtils.setField(service, "sessions", sessions);
        ReflectionTestUtils.setField(service, "assignments", assignments);
        ReflectionTestUtils.setField(service, "practices", practices);
        ReflectionTestUtils.setField(service, "access", access);
        ReflectionTestUtils.setField(service, "assessmentService", assessmentService);
        assessment.setId(41L); assessment.setShared(true); assessment.setStatus(AssessmentStatus.DRAFT);
        assessment.setMaturityModelId(7L); actor.setId(3L);
        when(access.lockForMutation(41L, actor)).thenReturn(assessment);
        when(access.lockActor(actor)).thenReturn(actor);
    }
    void editablePractice() {
        MaturityModel model = new MaturityModel(); model.setId(7L);
        Dimension dimension = new Dimension(); dimension.setMaturityModel(model);
        Module module = new Module(); module.setId(9L); module.setDimension(dimension);
        Practice practice = new Practice(); practice.setId(11L); practice.setModule(module);
        when(access.canRead(assessment, actor)).thenReturn(true);
        when(access.canEditModule(assessment, actor, module.getId())).thenReturn(true);
        when(practices.findById(11L)).thenReturn(Optional.of(practice));
        when(assignments.existsByAssessmentIdAndModuleIdAndUserId(41L, 9L, 3L)).thenReturn(true);
    }
    PracticeSession session() {
        PracticeSession session = new PracticeSession(); session.setEditor(actor); session.setToken("current-token");
        session.setExpiresAt(Instant.now().plusSeconds(120)); session.setRevision(4);
        when(sessions.findByAssessmentIdAndPracticeId(41L, 11L)).thenReturn(Optional.of(session)); return session;
    }
    void expectConflict(String code, Runnable operation) {
        var error = assertThrows(CodedResponseStatusException.class, operation::run);
        var response = handler.handleResponseStatusException(error);
        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals(code, response.getBody().getErrorCode());
        assertEquals(error.getReason(), response.getBody().getMessage());
        verify(assessmentService, never()).updateSharedMetadata(any(), any(), any());
        verify(assessmentService, never()).submitShared(any(), any(), anyBoolean());
        verify(assessmentService, never()).saveSharedPractice(any(), any(), any(), any());
    }
    @Test void occupiedPracticeDoesNotReturnAnOwnershipRecoveryRemedy() {
        editablePractice(); var session = session();
        User other = new User(); other.setId(8L); other.setName("Authored colleague"); session.setEditor(other);
        expectConflict("PRACTICE_OCCUPIED", () -> service.acquire(41L, 11L, actor));
    }
    @Test void stalePracticeCannotBeSavedWithAValidLease() {
        editablePractice(); session();
        expectConflict("PRACTICE_REVISION_STALE", () -> {
            try { service.save(41L, 11L, actor, new PracticeWrite("current-token", 3, Map.of(), Set.of()), List.of(), List.of(), List.of()); }
            catch (java.io.IOException error) { throw new RuntimeException(error); }
        });
    }
    @Test void lostLeaseDoesNotOfferAnUnconditionalWriteRetry() {
        editablePractice(); session();
        expectConflict("PRACTICE_SESSION_LOST", () -> service.heartbeat(41L, 11L, actor, new Token("old-token")));
    }
    @Test void staleMetadataRequiresReopeningDetails() {
        assessment.setMetadataRevision(4);
        expectConflict("ASSESSMENT_DETAILS_STALE", () -> service.metadata(41L, actor, new Metadata(3, "Authored name", "Context", null, Map.of())));
    }
    @Test void activeEditorsRequireExplicitSubmissionAcknowledgement() {
        var active = session();
        when(sessions.findByAssessmentId(41L)).thenReturn(List.of(active));
        expectConflict("ACTIVE_EDITORS_ACKNOWLEDGEMENT_REQUIRED", () -> service.submit(41L, actor, new Submit(false)));
    }
}
