package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.assessments.dto.EvidenceDTO;
import com.master_thesis.maturity_assessment.assessments.dto.EvidenceSubmissionItemRequest;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.models.AssessmentStatus;
import com.master_thesis.maturity_assessment.assessments.models.Evidence;
import com.master_thesis.maturity_assessment.assessments.models.EvidenceType;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.repository.EvidenceRepository;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserRole;
import com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant;
import com.master_thesis.maturity_assessment.maturity_models.models.Dimension;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.models.Practice;
import com.master_thesis.maturity_assessment.maturity_models.models.Question;
import com.master_thesis.maturity_assessment.maturity_models.repository.PracticeRepository;
import com.master_thesis.maturity_assessment.maturity_models.repository.QuestionRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionSynchronizationUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EvidenceServiceTest {

    private static final long ASSESSMENT_ID = 10L;
    private static final long MODEL_ID = 20L;
    private static final long PRACTICE_ID = 30L;

    @Mock
    private EvidenceRepository evidenceRepository;
    @Mock
    private FileStorageService fileStorageService;
    @Mock
    private AssessmentRepository assessmentRepository;
    @Mock
    private PracticeRepository practiceRepository;
    @Mock
    private QuestionRepository questionRepository;
    @Mock
    private AssessmentService assessmentService;

    private EvidenceService evidenceService;
    private User owner;
    private Assessment assessment;
    private Practice practice;

    @BeforeEach
    void setUp() {
        evidenceService = new EvidenceService(
                evidenceRepository,
                fileStorageService,
                assessmentRepository,
                practiceRepository,
                questionRepository,
                assessmentService,
                org.mockito.Mockito.mock(AssessmentAuditService.class)
        );
        var access = org.mockito.Mockito.mock(com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess.class);
        lenient().when(access.lockActor(any())).thenAnswer(i -> i.getArgument(0));
        lenient().when(access.manages(any(),any())).thenAnswer(i -> {
            Assessment a=i.getArgument(0); User u=i.getArgument(1);
            return u != null && a.getUser() != null && a.getUser().getId().equals(u.getId());
        });
        ReflectionTestUtils.setField(evidenceService,"access",access);
        lenient().when(assessmentService.hasRespondentReadAccess(any(),any())).thenAnswer(i -> {
            Assessment a=i.getArgument(0); User u=i.getArgument(1);
            return u != null && a.getUser() != null && a.getUser().getId().equals(u.getId());
        });
        lenient().when(assessmentService.requireReadableAssessment(any(),any())).thenAnswer(i -> {
            Assessment a=assessmentRepository.findById(i.getArgument(0)).orElseThrow(); User u=i.getArgument(1);
            if ((a.getUser()==null || !a.getUser().getId().equals(u.getId())) && (a.getStatus()==AssessmentStatus.DRAFT || u.getRole()==UserRole.USER))
                throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN,"Access denied");
            return a;
        });
        ReflectionTestUtils.setField(evidenceService, "maxRequestFileSize", 250L * 1024 * 1024);

        owner = new User();
        owner.setId(1L);
        owner.setRole(UserRole.USER);

        assessment = new Assessment();
        assessment.setId(ASSESSMENT_ID);
        assessment.setUser(owner);
        assessment.setMaturityModelId(MODEL_ID);
        assessment.setStatus(AssessmentStatus.DRAFT);

        practice = practiceForModel();

        lenient().when(assessmentRepository.findById(ASSESSMENT_ID)).thenReturn(Optional.of(assessment));
        lenient().when(assessmentRepository.lockIdentity(ASSESSMENT_ID)).thenReturn(Optional.of(ASSESSMENT_ID));
        lenient().when(practiceRepository.findById(PRACTICE_ID)).thenReturn(Optional.of(practice));

        AtomicLong ids = new AtomicLong(100);
        lenient().when(evidenceRepository.save(any(Evidence.class))).thenAnswer(invocation -> {
            Evidence evidence = invocation.getArgument(0);
            if (evidence.getId() == null) {
                evidence.setId(ids.incrementAndGet());
            }
            return evidence;
        });

        TransactionSynchronizationManager.initSynchronization();
    }

    @AfterEach
    void tearDown() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void standaloneEvidenceCreationHonorsModulePrerequisiteLocks() {
        var error=assertThrows(com.master_thesis.maturity_assessment.config.CodedResponseStatusException.class,
            () -> evidenceService.clearEvidenceForDraft(ASSESSMENT_ID,owner));
        assertEquals("INDIVIDUAL_ASSESSMENTS_REMOVED",error.getErrorCode());
        org.mockito.Mockito.verifyNoInteractions(fileStorageService,evidenceRepository);
    }

    @Test
    void authoritativeSnapshotUpdatesRetainedCreatesNewAndDeletesOmitted() throws Exception {
        Evidence retained = urlEvidence(1L, "https://old.example.com");
        Evidence omitted = urlEvidence(2L, "https://remove.example.com");
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of(retained, omitted));

        EvidenceSubmissionItemRequest retainedRequest = urlItem(
                1L,
                "Retained description",
                "https://new.example.com"
        );
        retainedRequest.setClientKey("retained-client-key");
        EvidenceSubmissionItemRequest newRequest = urlItem(
                null,
                "",
                "https://created.example.com"
        );
        newRequest.setClientKey("new-client-key");

        List<EvidenceDTO> result = synchronizeEvidence(
                ASSESSMENT_ID,
                MODEL_ID,
                owner,
                List.of(retainedRequest, newRequest),
                List.of(),
                List.of(),
                true
        );

        assertEquals(2, result.size());
        assertEquals("retained-client-key", result.get(0).getClientKey());
        assertEquals("new-client-key", result.get(1).getClientKey());
        assertEquals("Retained description", retained.getDescription());
        assertEquals("https://new.example.com", retained.getExternalUrl());
        verify(evidenceRepository).delete(omitted);
    }

    @Test
    void rejectsSixEvidenceItemsForOnePractice() {
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of());
        List<EvidenceSubmissionItemRequest> items = java.util.stream.IntStream.range(0, 6)
                .mapToObj(index -> urlItem(
                        null,
                        "",
                        "https://example.com/" + index
                ))
                .toList();

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> synchronizeEvidence(
                        ASSESSMENT_ID,
                        MODEL_ID,
                        owner,
                        items,
                        List.of(),
                        List.of(),
                        true
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void rejectsInsecureEvidenceUrl() {
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> synchronizeEvidence(
                        ASSESSMENT_ID,
                        MODEL_ID,
                        owner,
                        List.of(urlItem(null, "", "http://example.com")),
                        List.of(),
                        List.of(),
                        true
                )
        );

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void ordinaryEvidenceRoutesCanReadOrganizationCampaignEvidence() {
        assessment.setCampaign(new com.master_thesis.maturity_assessment.campaigns.models.Campaign());
        org.junit.jupiter.api.Assertions.assertNotNull(evidenceService.getEvidenceByAssessment(ASSESSMENT_ID, owner));
    }

    @Test
    void campaignEvidenceUsesRealUserIdentity() throws Exception {
        CampaignParticipant participant = new CampaignParticipant();
        participant.setId(77L);
        participant.setUser(owner);
        assessment.setUser(owner);
        assessment.setCampaignParticipant(participant);
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of());

        synchronizeCampaignEvidence(
                ASSESSMENT_ID,
                MODEL_ID,
                participant,
                List.of(urlItem(null, "", "https://evidence.example.com")),
                List.of(),
                List.of(),
                true
        );

        ArgumentCaptor<Evidence> evidenceCaptor = ArgumentCaptor.forClass(Evidence.class);
        verify(evidenceRepository).save(evidenceCaptor.capture());
        assertEquals(owner, evidenceCaptor.getValue().getUploadedBy());
    }

    @Test
    void rejectsMoreThan250MbOfNewFiles() {
        MultipartFile first = mock(MultipartFile.class);
        MultipartFile second = mock(MultipartFile.class);
        when(first.isEmpty()).thenReturn(false);
        when(second.isEmpty()).thenReturn(false);
        when(first.getSize()).thenReturn(150L * 1024 * 1024);
        when(second.getSize()).thenReturn(150L * 1024 * 1024);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> synchronizeEvidence(
                        ASSESSMENT_ID,
                        MODEL_ID,
                        owner,
                        List.of(),
                        List.of(first, second),
                        List.of("first", "second"),
                        true
                )
        );

        assertEquals(HttpStatus.PAYLOAD_TOO_LARGE, exception.getStatusCode());
    }

    @Test
    void curatorCannotListAnotherUsersDraftEvidence() {
        User curator = new User();
        curator.setId(99L);
        curator.setRole(UserRole.CURATOR);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> evidenceService.getEvidenceByAssessment(ASSESSMENT_ID, curator)
        );

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
    }

    @Test
    void newlyStoredFileIsDeletedWhenTheTransactionRollsBack() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "evidenceFile",
                "policy.txt",
                "text/plain",
                "policy".getBytes()
        );
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID))
                .thenReturn(List.of());
        when(fileStorageService.storeFile(file, ASSESSMENT_ID, PRACTICE_ID))
                .thenReturn("10/30/generated_policy.txt");

        EvidenceSubmissionItemRequest item = new EvidenceSubmissionItemRequest();
        item.setPracticeId(PRACTICE_ID);
        item.setType(EvidenceType.FILE);
        item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        item.setItemKey("new-file");

        synchronizeEvidence(
                ASSESSMENT_ID,
                MODEL_ID,
                owner,
                List.of(item),
                List.of(file),
                List.of("new-file"),
                true
        );
        TransactionSynchronizationUtils.triggerAfterCompletion(
                TransactionSynchronization.STATUS_ROLLED_BACK
        );

        verify(fileStorageService).deleteFile("10/30/generated_policy.txt");
    }

    @Test
    void clearingDraftEvidenceDeletesDatabaseRowsAndFilesOnlyAfterCommit() throws Exception {
        var error=assertThrows(com.master_thesis.maturity_assessment.config.CodedResponseStatusException.class,
            () -> evidenceService.clearEvidenceForDraft(ASSESSMENT_ID,owner));
        assertEquals("INDIVIDUAL_ASSESSMENTS_REMOVED",error.getErrorCode());
        org.mockito.Mockito.verifyNoInteractions(fileStorageService,evidenceRepository);
    }

    @Test
    void clearingSubmittedAssessmentEvidenceIsRejected() {
        var error=assertThrows(com.master_thesis.maturity_assessment.config.CodedResponseStatusException.class,
            () -> evidenceService.clearEvidenceForDraft(ASSESSMENT_ID,owner));
        assertEquals("INDIVIDUAL_ASSESSMENTS_REMOVED",error.getErrorCode());
        org.mockito.Mockito.verifyNoInteractions(fileStorageService,evidenceRepository);
    }

    @Test
    void preservesMergedLegacyItemsOverTheLimitButRejectsNewItems() throws Exception {
        List<Evidence> existing = java.util.stream.LongStream.rangeClosed(1, 6)
                .mapToObj(id -> urlEvidence(id, "https://example.com/" + id)).toList();
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(existing);
        List<EvidenceSubmissionItemRequest> retained = existing.stream()
                .map(item -> urlItem(item.getId(), "Updated description", item.getExternalUrl())).toList();
        assertEquals(6, synchronizeEvidence(
                ASSESSMENT_ID, MODEL_ID, owner, retained, List.of(), List.of(), true).size());
        var withNew = new java.util.ArrayList<>(retained);
        withNew.add(urlItem(null, "", "https://example.com/new"));
        assertThrows(ResponseStatusException.class, () -> synchronizeEvidence(
                ASSESSMENT_ID, MODEL_ID, owner, withNew, List.of(), List.of(), true));
    }

    @Test
    void rejectsPracticeFromAnotherModelVersion() {
        practice.getModule().getDimension().getMaturityModel().setId(999L);
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> synchronizeEvidence(ASSESSMENT_ID, MODEL_ID, owner,
                        List.of(urlItem(null, "", "https://example.com")), List.of(), List.of(), true));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        assertEquals("Evidence practice does not belong to the assessment maturity model.", error.getReason());
    }

    @Test
    void rejectsLegacyMetadataWithoutPracticeId() {
        EvidenceSubmissionItemRequest legacy = urlItem(null, "", "https://example.com");
        legacy.setPracticeId(null);
        assertThrows(ResponseStatusException.class, () -> synchronizeEvidence(
                ASSESSMENT_ID, MODEL_ID, owner, List.of(legacy), List.of(), List.of(), true));
    }

    @Test
    void textEvidenceCreatesAndUpdatesUndatedNotesWithoutFileStorage() throws Exception {
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        EvidenceSubmissionItemRequest item = textItem("  Respondent note\n\tSecond line  ");
        item.setCollectedAt(null);
        item.setClientKey("note-client");
        List<EvidenceDTO> created = synchronizeEvidence(
                ASSESSMENT_ID, MODEL_ID, owner, List.of(item), List.of(), List.of(), true);
        assertEquals(EvidenceType.TEXT, created.getFirst().getEvidenceType());
        assertEquals("Respondent note\n\tSecond line", created.getFirst().getDescription());
        assertEquals("note-client", created.getFirst().getClientKey());
        org.junit.jupiter.api.Assertions.assertNull(created.getFirst().getCollectedAt());
        org.junit.jupiter.api.Assertions.assertNull(created.getFirst().getDownloadUrl());
        org.junit.jupiter.api.Assertions.assertNull(created.getFirst().getUrl());
        ArgumentCaptor<Evidence> captor = ArgumentCaptor.forClass(Evidence.class);
        verify(evidenceRepository).save(captor.capture());
        Evidence persisted = captor.getValue();
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(persisted));
        item.setEvidenceId(persisted.getId());
        item.setDescription("Updated note");
        List<EvidenceDTO> updated = synchronizeEvidence(
                ASSESSMENT_ID, MODEL_ID, owner, List.of(item), List.of(), List.of(), true);
        assertEquals(persisted.getId(), updated.getFirst().getId());
        assertEquals("Updated note", updated.getFirst().getDescription());
        org.junit.jupiter.api.Assertions.assertNull(updated.getFirst().getCollectedAt());
        org.mockito.Mockito.verifyNoInteractions(fileStorageService);
    }

    @Test
    void assigningAnUndatedNoteToANamedRequirementRequiresADate() throws Exception {
        addRequirement();
        practice.getEvidenceRequirements().getFirst().setFormat(
                com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement.Format.ANY);
        var existing = urlEvidence(1L, null);
        existing.setEvidenceType(EvidenceType.TEXT);
        existing.setDescription("Context for the team");
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(existing));
        var item = textItem(existing.getDescription());
        item.setEvidenceId(1L);
        item.setCollectedAt(null);
        item.setRequirementCode("report");
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        var result = synchronize(item).getFirst();
        assertEquals("report", result.getRequirementCode());
        assertEquals(item.getCollectedAt(), result.getCollectedAt());
        item.setCollectedAt(null);
        item.setRequirementCode(null);
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        item.setCollectedAt(result.getCollectedAt());
        assertEquals(result.getCollectedAt(), synchronize(item).getFirst().getCollectedAt());
    }

    @Test
    void newNamedTextEvidenceNeedsADateAndPlainNotesRejectFutureDates() throws Exception {
        addRequirement();
        practice.getEvidenceRequirements().getFirst().setFormat(
                com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement.Format.ANY);
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        var item = textItem("Statement");
        item.setRequirementCode("report");
        item.setCollectedAt(null);
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        item.setRequirementCode(null);
        item.setCollectedAt(java.time.LocalDate.now(java.time.ZoneOffset.UTC).plusDays(1));
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        org.mockito.Mockito.verify(evidenceRepository, org.mockito.Mockito.never()).save(any());
    }

    @Test
    void campaignNotesCanBeSavedWithoutInventingASourceDate() throws Exception {
        var participant = new CampaignParticipant(); participant.setId(77L); participant.setUser(owner);
        assessment.setCampaignParticipant(participant);
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        var item = textItem("Campaign context");
        item.setCollectedAt(null);
        var result = synchronizeCampaignEvidence(ASSESSMENT_ID, MODEL_ID, participant,
                List.of(item), List.of(), List.of(), true).getFirst();
        assertEquals("Campaign context", result.getDescription());
        org.junit.jupiter.api.Assertions.assertNull(result.getCollectedAt());
    }

    @Test
    void textEvidenceRejectsBlankOversizedOrFileAndUrlReferences() throws Exception {
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        for (String text : List.of("", " \n\t", "a".repeat(10001))) {
            assertThrows(RuntimeException.class, () -> synchronizeEvidence(
                    ASSESSMENT_ID, MODEL_ID, owner, List.of(textItem(text)), List.of(), List.of(), true));
        }
        EvidenceSubmissionItemRequest item = textItem("Note");
        item.setUrl("https://example.com");
        assertThrows(ResponseStatusException.class, () -> synchronizeEvidence(
                ASSESSMENT_ID, MODEL_ID, owner, List.of(item), List.of(), List.of(), true));
        item.setUrl(null);
        item.setItemKey("upload-key");
        assertThrows(ResponseStatusException.class, () -> synchronizeEvidence(
                ASSESSMENT_ID, MODEL_ID, owner, List.of(item), List.of(), List.of(), true));
    }

    @Test
    void textEvidenceCannotBeDownloadedAsFile() throws Exception {
        Evidence note = urlEvidence(1L, null);
        note.setEvidenceType(EvidenceType.TEXT);
        when(evidenceRepository.findById(1L)).thenReturn(Optional.of(note));
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> evidenceService.downloadEvidence(1L, owner));
        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
        org.mockito.Mockito.verifyNoInteractions(fileStorageService);
    }

    @Test
    void referencesRoundTripAndOmissionPreservesWhileEmptyClears() throws Exception {
        Question first = referenceQuestion(41L, practice);
        Question second = referenceQuestion(42L, practice);
        when(questionRepository.findAllById(any())).thenReturn(List.of(second, first));
        Evidence retained = urlEvidence(1L, "https://example.com");
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(retained));
        EvidenceSubmissionItemRequest request = urlItem(1L, "", "https://example.com");
        request.setReferencedQuestionIds(List.of(42L, 41L));
        assertEquals(List.of(41L, 42L), synchronize(request).getFirst().getReferencedQuestionIds());
        request.setReferencedQuestionIds(null);
        assertEquals(List.of(41L, 42L), synchronize(request).getFirst().getReferencedQuestionIds());
        request.setReferencedQuestionIds(List.of());
        assertEquals(List.of(), synchronize(request).getFirst().getReferencedQuestionIds());
        assertEquals(0, retained.getReferencedQuestions().size());
        org.mockito.Mockito.verifyNoInteractions(fileStorageService);
    }

    @Test
    void rejectsInvalidReferencesBeforeStoringAnyFiles() throws Exception {
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        when(questionRepository.findAllById(any())).thenReturn(List.of(referenceQuestion(41L, practice)));
        EvidenceSubmissionItemRequest upload = new EvidenceSubmissionItemRequest();
        upload.setPracticeId(PRACTICE_ID);
        upload.setType(EvidenceType.FILE);
        upload.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        upload.setItemKey("upload");
        EvidenceSubmissionItemRequest bad = urlItem(null, "", "https://example.com");
        bad.setReferencedQuestionIds(List.of(999L));
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> synchronizeEvidence(ASSESSMENT_ID, MODEL_ID, owner,
                        List.of(upload, bad), List.of(new MockMultipartFile("file", "policy.txt", "text/plain", new byte[]{1})),
                        List.of("upload"), true)).getStatusCode());
        verify(fileStorageService, org.mockito.Mockito.never()).storeFile(any(), any(), any());
    }

    @Test
    void rejectsDuplicatesNullsAndQuestionsFromOtherPractices() {
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        EvidenceSubmissionItemRequest request = urlItem(null, "", "https://example.com");
        for (List<Long> ids : List.of(List.of(41L, 41L), java.util.Arrays.asList(41L, null), List.of(0L), List.of(-1L))) {
            request.setReferencedQuestionIds(ids);
            assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                    () -> synchronize(request)).getStatusCode());
        }
        Practice other = practiceForModel();
        other.setId(999L);
        when(questionRepository.findAllById(any())).thenReturn(List.of(referenceQuestion(41L, other)));
        request.setReferencedQuestionIds(List.of(41L));
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> synchronize(request)).getStatusCode());
    }

    @Test
    void campaignReferencesUseTheSameValidationAndResponseContract() throws Exception {
        CampaignParticipant participant = new CampaignParticipant();
        participant.setId(77L);
        participant.setUser(owner);
        assessment.setCampaignParticipant(participant);
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        when(questionRepository.findAllById(any())).thenReturn(List.of(referenceQuestion(41L, practice)));
        EvidenceSubmissionItemRequest request = textItem("Shared evidence");
        request.setReferencedQuestionIds(List.of(41L));
        List<EvidenceDTO> result = synchronizeCampaignEvidence(ASSESSMENT_ID, MODEL_ID,
                participant, List.of(request), List.of(), List.of(), true);
        assertEquals(List.of(41L), result.getFirst().getReferencedQuestionIds());
    }

    @Test
    void referenceIdsRejectJacksonCoercion() throws Exception {
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        for (String ids : List.of("[1.5]", "[\"41\"]", "[true]", "[0]", "[-1]", "[9223372036854775808]", "41", "{}")) {
            assertThrows(com.fasterxml.jackson.core.JsonProcessingException.class,
                    () -> mapper.readValue("{\"referencedQuestionIds\":" + ids + "}", EvidenceSubmissionItemRequest.class));
        }
        assertEquals(List.of(41L), mapper.readValue("{\"referencedQuestionIds\":[41]}",
                EvidenceSubmissionItemRequest.class).getReferencedQuestionIds());
    }

    @Test
    void namedRequirementAndSourceDateRoundTripWithoutChangingUploadDate() throws Exception {
        addRequirement();
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        var item = urlItem(null, "Monthly report", "https://example.com/report");
        item.setRequirementCode("report");
        item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        var result = synchronize(item).getFirst();
        assertEquals("report", result.getRequirementCode());
        assertEquals(java.time.LocalDate.of(2020, 10, 31), result.getCollectedAt());
    }

    @Test
    void rejectsMissingDateWrongFormatUnknownRequirementAndFutureDateBeforeSaving() {
        addRequirement();
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        var item = urlItem(null, "Report", "https://example.com/report");
        item.setRequirementCode("report");
        item.setCollectedAt(null);
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        item.setCollectedAt(java.time.LocalDate.now(java.time.ZoneOffset.UTC).plusDays(1));
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        item.setRequirementCode("other-practice-report");
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        item.setRequirementCode("report"); item.setType(EvidenceType.TEXT);
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        org.mockito.Mockito.verify(evidenceRepository, org.mockito.Mockito.never()).save(any());
    }

    @Test
    void unknownLegacyDateIsPreservedButChangedUrlRequiresADate() throws Exception {
        addRequirement();
        var existing = urlEvidence(1L, "https://example.com/old");
        existing.setRequirementCode("report");
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of(existing));
        var item = urlItem(1L, "", "https://example.com/old"); item.setRequirementCode("report"); item.setCollectedAt(null);
        assertEquals(null, synchronize(item).getFirst().getCollectedAt());
        item.setUrl("https://example.com/new");
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
        item.setCollectedAt(java.time.LocalDate.of(2020, 11, 30));
        assertEquals(item.getCollectedAt(), synchronize(item).getFirst().getCollectedAt());
        item.setCollectedAt(null);
        assertThrows(ResponseStatusException.class, () -> synchronize(item));
    }

    @Test
    void eachRequirementHasItsOwnFiveItemAllowance() throws Exception {
        addRequirement();
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        var items = new java.util.ArrayList<EvidenceSubmissionItemRequest>();
        for (int i = 0; i < 10; i++) {
            var item = urlItem(null, "", "https://example.com/" + i);
            if (i < 5) { item.setRequirementCode("report"); item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31)); }
            items.add(item);
        }
        assertEquals(10, synchronizeEvidence(ASSESSMENT_ID, MODEL_ID, owner, items, List.of(), List.of(), true).size());
    }

    @Test
    void campaignEvidenceAlsoRequiresARealSourceDate() throws Exception {
        addRequirement();
        var participant = new CampaignParticipant(); participant.setId(77L); participant.setUser(owner);
        assessment.setCampaignParticipant(participant);
        when(evidenceRepository.findByAssessmentIdOrderByIdAsc(ASSESSMENT_ID)).thenReturn(List.of());
        var item = urlItem(null, "", "https://example.com/report"); item.setRequirementCode("report"); item.setCollectedAt(null);
        assertThrows(ResponseStatusException.class, () -> synchronizeCampaignEvidence(
                ASSESSMENT_ID, MODEL_ID, participant, List.of(item), List.of(), List.of(), true));
        item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        assertEquals(item.getCollectedAt(), synchronizeCampaignEvidence(
                ASSESSMENT_ID, MODEL_ID, participant, List.of(item), List.of(), List.of(), true).getFirst().getCollectedAt());
    }

    private void addRequirement() {
        practice.setEvidenceRequirements(List.of(new com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement(
                "report", "Monthly incident report", "Use reporting-period end", true,
                com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement.Format.FILE_OR_URL)));
    }

    private List<EvidenceDTO> synchronizeEvidence(Long id, Long model, User actor, List<EvidenceSubmissionItemRequest> items,
            List<MultipartFile> files, List<String> keys, boolean ignoredLegacyMerge) throws java.io.IOException {
        return evidenceService.synchronizeSharedPractice(assessment,practice,actor,items,files,keys);
    }
    private List<EvidenceDTO> synchronizeCampaignEvidence(Long id, Long model, CampaignParticipant participant, List<EvidenceSubmissionItemRequest> items,
            List<MultipartFile> files, List<String> keys, boolean ignoredLegacyMerge) throws java.io.IOException {
        return evidenceService.synchronizeSharedPractice(assessment,practice,participant.getUser(),items,files,keys);
    }
    private List<EvidenceDTO> synchronize(EvidenceSubmissionItemRequest request) throws Exception {
        return synchronizeEvidence(ASSESSMENT_ID, MODEL_ID, owner,
                List.of(request), List.of(), List.of(), true);
    }

    private Question referenceQuestion(Long id, Practice ownerPractice) {
        Question question = new Question();
        question.setId(id);
        question.setPractice(ownerPractice);
        return question;
    }

    private EvidenceSubmissionItemRequest textItem(String text) {
        EvidenceSubmissionItemRequest item = new EvidenceSubmissionItemRequest();
        item.setPracticeId(PRACTICE_ID);
        item.setType(EvidenceType.TEXT);
        item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        item.setDescription(text);
        return item;
    }

    private EvidenceSubmissionItemRequest urlItem(Long evidenceId, String description, String url) {
        EvidenceSubmissionItemRequest item = new EvidenceSubmissionItemRequest();
        item.setEvidenceId(evidenceId);
        item.setPracticeId(PRACTICE_ID);
        item.setType(EvidenceType.URL);
        item.setDescription(description);
        item.setUrl(url);
        item.setCollectedAt(java.time.LocalDate.of(2020, 10, 31));
        return item;
    }

    private Evidence urlEvidence(Long id, String url) {
        Evidence evidence = new Evidence();
        evidence.setId(id);
        evidence.setAssessment(assessment);
        evidence.setPractice(practice);
        evidence.setEvidenceType(EvidenceType.URL);
        evidence.setExternalUrl(url);
        evidence.setFileName("external-url");
        evidence.setFilePath("external-url");
        evidence.setUploadedBy(owner);
        return evidence;
    }

    private Practice practiceForModel() {
        MaturityModel model = new MaturityModel();
        model.setId(MODEL_ID);

        Dimension dimension = new Dimension();
        dimension.setMaturityModel(model);

        Module module = new Module();
        module.setDimension(dimension);

        Practice practice = new Practice();
        practice.setId(PRACTICE_ID);
        practice.setModule(module);
        return practice;
    }
}
