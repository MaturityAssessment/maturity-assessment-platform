package com.master_thesis.maturity_assessment.assessments.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.assessments.dto.*;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.repository.*;
import com.master_thesis.maturity_assessment.assessments.shared.*;
import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.config.JwtUtils;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import com.master_thesis.maturity_assessment.maturity_models.models.Module;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import com.master_thesis.maturity_assessment.organizations.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Real transactions and bearer-authenticated alternate routes, only in a disposable database. */
@EnabledIfEnvironmentVariable(named = "SHARED_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = {
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.flyway.enabled=false", "spring.jpa.show-sql=false",
    "jwt.secret=shared-integration-test-secret-at-least-32-bytes", "app.mail.enabled=false",
    "app.evidence.upload-dir=/tmp/shared-assessment-test-evidence", "logging.level.root=WARN", "logging.level.org.hibernate.SQL=OFF"
}) @AutoConfigureMockMvc
class SharedAssessmentIntegrationTest {
    @Autowired SharedAssessmentService shared;
    @Autowired ModuleContributionService contributions;
    @Autowired AssessmentService assessmentService;
    @Autowired AssessmentEvidenceWorkflowService workflow;
    @Autowired EvidenceService evidenceService;
    @Autowired AssessmentRepository assessments;
    @Autowired EvidenceRepository evidence;
    @Autowired PracticeSessionRepository sessions;
    @Autowired OrganizationRepository organizations;
    @Autowired OrganizationService membership;
    @Autowired UserRepository users;
    @Autowired MaturityModelRepository models;
    @Autowired PlatformTransactionManager transactions;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc http;
    @Autowired JwtUtils jwt;
    @Autowired ObjectMapper json;
    @Autowired com.master_thesis.maturity_assessment.campaigns.repository.CampaignRepository campaigns;
    @Autowired com.master_thesis.maturity_assessment.campaigns.repository.CampaignParticipantRepository participants;
    User admin, first, second, reader, external, externalAdmin;
    Long modelId, moduleId, otherModuleId, p1, p2, p3, q1, q2, q3;

    @DynamicPropertySource static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("SHARED_TEST_DB_URL"));
        properties.add("spring.datasource.username", () -> System.getenv().getOrDefault("SHARED_TEST_DB_USER", "renato-desktop"));
        properties.add("spring.datasource.password", () -> "");
    }
    @BeforeEach void fixture() {
        jdbc.execute("TRUNCATE organizations, users, maturity_models, assessment_logs, platform_operation_records RESTART IDENTITY CASCADE");
        jdbc.execute("CREATE UNIQUE INDEX IF NOT EXISTS assessments_direct_org_name ON assessments(assessed_organization_id,lower(btrim(name))) WHERE campaign_id IS NULL");
        Organization host = organization("Host"), guest = organization("Guest");
        admin = user(host, true, "Host administrator"); first = user(host, false, "First contributor");
        second = user(host, false, "Second contributor"); reader = user(host, false, "Reader");
        external = user(guest, false, "Guest contributor"); externalAdmin = user(guest, true, "Guest administrator");
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            MaturityModel model = new MaturityModel(); model.setName("Shared test"); model.setIsActive(true); model.setAutoEvaluated(false);
            MaturityLevel level = new MaturityLevel(); level.setNumber(1); level.setLevelNumber(1); level.setName("Initial"); level.setMaturityModel(model); model.setLevels(List.of(level));
            Dimension d = new Dimension(); d.setDimensionId("D"); d.setName("Dimension"); d.setMaturityModel(model);
            Module m = new Module(); m.setCode("M"); m.setName("Module"); m.setDimension(d);
            Module other = new Module(); other.setCode("N"); other.setName("Other module"); other.setDimension(d);
            Practice a = practice(m, "P1"), b = practice(m, "P2"), c = practice(other, "P3");
            m.setPractices(List.of(a, b)); other.setPractices(List.of(c)); d.setModules(List.of(m, other)); model.setDimensions(List.of(d));
            models.saveAndFlush(model); modelId = model.getId(); moduleId = m.getId(); otherModuleId = other.getId();
            p1 = a.getId(); p2 = b.getId(); p3 = c.getId(); q1 = a.getQuestions().getFirst().getId(); q2 = b.getQuestions().getFirst().getId(); q3 = c.getQuestions().getFirst().getId();
        });
    }
    Organization organization(String name) { Organization o = new Organization(); o.setName(name); return organizations.saveAndFlush(o); }
    User user(Organization org, boolean administrator, String name) {
        User u = new User(); u.setName(name); u.setEmail(UUID.randomUUID() + "@example.test"); u.setPassword("unused");
        u.setRole(UserRole.USER); u.setOrganization(org); u.setOrganizationAccess(OrganizationAccess.ACTIVE); u.setOrganizationAdministrator(administrator); return users.saveAndFlush(u);
    }
    Practice practice(Module m, String code) {
        Practice p = new Practice(); p.setCode(code); p.setName(code); p.setModule(m);
        Question q = new Question(); q.setCode("Q" + code); q.setText("Describe " + code); q.setType("open_answer"); q.setPractice(p); q.setRequired(true); p.setQuestions(List.of(q)); return p;
    }
    Long create() {
        Long id=shared.create(admin, new Create(modelId, "Shared work " + UUID.randomUUID(), "Context")).getId();
        // Existing strict-work fixtures; canonical new-work defaults are tested separately below.
        jdbc.update("UPDATE assessments SET module_assignments_enabled=true WHERE id=?",id); return id;
    }
    long revision(Long id) { return jdbc.queryForObject("SELECT collaboration_revision FROM assessments WHERE id=?",Long.class,id); }
    void assign(Long id, User... people) { shared.assign(id, moduleId, admin, new Assign(Arrays.stream(people).map(User::getId).collect(java.util.stream.Collectors.toSet()), revision(id))); }
    String key(Long practice) { return "D_" + (practice.equals(p3) ? "N" : "M") + "_" + practice + "_" + question(practice); }
    Long question(Long practice) { return practice.equals(p1) ? q1 : practice.equals(p2) ? q2 : q3; }
    QuestionResponseRequest response(Long practice, String answer) { QuestionResponseRequest r = new QuestionResponseRequest(); r.setQuestionId(question(practice)); r.setResponse(answer); return r; }
    PracticeWrite write(Long practice, Lease lease, String answer) { return new PracticeWrite(lease.token(), lease.revision(), Map.of(key(practice), response(practice, answer)), Set.of()); }
    EvidenceSubmissionItemRequest note(Long practice, String text) {
        EvidenceSubmissionItemRequest e = new EvidenceSubmissionItemRequest(); e.setPracticeId(practice); e.setType(EvidenceType.TEXT);
        e.setDescription(text); e.setClientKey("client-" + practice); e.setCollectedAt(LocalDate.now(ZoneOffset.UTC)); e.setReferencedQuestionIds(List.of(question(practice))); return e;
    }
    PracticeSaved save(Long id, Long practice, User actor, Lease lease, String answer) throws Exception {
        return shared.save(id, practice, actor, write(practice, lease, answer), List.of(note(practice, "Evidence " + answer)), List.of(), List.of());
    }
    void deny(int status, org.junit.jupiter.api.function.Executable action) { assertEquals(status, assertThrows(ResponseStatusException.class, action).getStatusCode().value()); }
    String bearer(User actor) { return "Bearer " + jwt.generateAccessToken(actor); }

    @Autowired AssessmentAuditService audit;
    @Test void consecutiveAuditEditsConsolidateWithoutCrossingAnotherActorsEdit() {
        Long id = create();
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            var assessment = assessments.findById(id).orElseThrow();
            audit.record(assessment, first, "ANSWER_CHANGED", "QUESTION", q1, "Question", json.valueToTree("original"), json.valueToTree("first"));
            audit.record(assessment, first, "ANSWER_CHANGED", "QUESTION", q1, "Question", json.valueToTree("first"), json.valueToTree("latest"));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM assessment_logs WHERE assessment_id=? AND target_type='QUESTION' AND consumed_by_id IS NULL", Integer.class, id));
            audit.record(assessment, second, "ANSWER_CHANGED", "QUESTION", q1, "Question", json.valueToTree("latest"), json.valueToTree("other user"));
            audit.record(assessment, first, "ANSWER_CHANGED", "QUESTION", q1, "Question", json.valueToTree("other user"), json.valueToTree("returned"));
        });
        var edits = assessmentService.getLogs(id, admin, 0).entries().stream().filter(e -> e.getTargetType().equals("QUESTION")).toList();
        assertEquals(3, edits.size());
        assertEquals("original", edits.getLast().getBeforeValue().asText());
        assertEquals("latest", edits.getLast().getAfterValue().asText());
        assertEquals(second.getId(), edits.get(1).getActorUserId());
    }

    @Test void authorityMatrixSeparatesReadersManagersAndAssignees() throws Exception {
        Long id = create(); assign(id, first, second);
        deny(403, () -> shared.create(first, new Create(modelId, "No", null)));
        deny(403, () -> shared.acquire(id, p1, admin)); deny(403, () -> shared.acquire(id, p1, reader));
        deny(403, () -> shared.assign(id, moduleId, first, new Assign(Set.of(first.getId()), revision(id))));
        deny(403, () -> shared.submit(id, first, new Submit(true, true)));
        deny(403, () -> shared.acquire(id, p3, first)); deny(403, () -> shared.state(id, external));
        assertFalse(assessmentService.getAssessmentById(id, reader).getPermissions().canEditResponses());
        assertTrue(assessmentService.getAssessmentById(id, admin).getPermissions().canSubmit());
        assertEquals(2, shared.state(id, reader).assignments().getFirst().people().size());
        assertTrue(shared.state(id, reader).eligiblePeople().isEmpty());
    }
    @Test void competingAcquisitionHasOneWinnerAndDisplaysActualEditor() throws Exception {
        Long id = create(); assign(id, first, second);
        List<Object> results = race(() -> shared.acquire(id, p1, first), () -> shared.acquire(id, p1, second));
        assertEquals(1, results.stream().filter(Lease.class::isInstance).count());
        assertEquals(1, results.stream().filter(ResponseStatusException.class::isInstance).count());
        assertEquals(1, shared.state(id, reader).practices().size());
        assertNotNull(shared.state(id, reader).practices().getFirst().editorName());
    }
    @Test void onePracticePerUserAlsoAppliesAcrossAssessmentsAndTabs() throws Exception {
        Long a = create(), b = create(); assign(a, first); assign(b, first);
        List<Object> results = race(() -> shared.acquire(a, p1, first), () -> shared.acquire(b, p2, first));
        assertEquals(2, results.stream().filter(Lease.class::isInstance).count(), results.toString());
        assertEquals(1, sessions.findAll().stream().filter(s -> s.getEditor() != null).count());
    }
    @Test void newestViewTakesOverTheActorsOwnSessionAndFencesTheOldToken() throws Exception {
        Long id = create(); assign(id, first, second); Lease original = shared.acquire(id, p1, first);
        Lease reloaded = shared.acquire(id, p1, first); assertNotEquals(original.token(), reloaded.token());
        deny(409, () -> save(id, p1, first, original, "Old tab"));
        deny(409, () -> shared.heartbeat(id, p1, first, new Token(original.token())));
        assertNotNull(save(id, p1, first, reloaded, "New tab"));
        Lease otherPractice = shared.acquire(id, p2, first);
        deny(409, () -> save(id, p1, first, reloaded, "Previous practice"));
        assertEquals(List.of(p2), shared.state(id, reader).practices().stream().map(p -> p.practiceId()).toList());
        deny(409, () -> shared.acquire(id, p2, second));
        assertNotNull(otherPractice);
    }
    @Test void independentPracticeSavesRetainAnswersEvidenceAndActualActors() throws Exception {
        Long id = create(); assign(id, first, second);
        Lease a = shared.acquire(id, p1, first), b = shared.acquire(id, p2, second);
        List<Object> result = race(() -> save(id, p1, first, a, "First answer"), () -> save(id, p2, second, b, "Second answer"));
        assertEquals(2, result.stream().filter(PracticeSaved.class::isInstance).count(), result.toString());
        AssessmentResponse snapshot = assessmentService.getAssessmentById(id, reader);
        assertEquals("First answer", snapshot.getQuestionEvaluations().get(key(p1)).getResponse());
        assertEquals("Second answer", snapshot.getQuestionEvaluations().get(key(p2)).getResponse());
        assertEquals(2, evidenceService.getEvidenceByAssessment(id, reader).size());
        assertEquals(Set.of(first.getId(), second.getId()), assessmentService.getLogs(id, reader, 0).entries().stream()
            .filter(log -> log.getAction().equals("ANSWER_ADDED")).map(AssessmentLog::getActorUserId).collect(java.util.stream.Collectors.toSet()));
        assertEquals(admin.getId(), snapshot.getUserId());
        deny(409, () -> save(id, p1, first, a, "Stale retry"));
        assertEquals(2, evidenceService.getEvidenceByAssessment(id, reader).size());
    }
    @Test void writesCannotSmuggleAnswersOrEvidenceOutsideTheLeasedPractice() {
        Long id = create(); assign(id, first); Lease lease = shared.acquire(id, p1, first);
        deny(400, () -> shared.save(id, p1, first, new PracticeWrite(lease.token(), 0, Map.of(key(p2), response(p2, "Sneak")), Set.of()), List.of(), List.of(), List.of()));
        deny(400, () -> shared.save(id, p1, first, write(p1, lease, "Valid"), List.of(note(p2, "Sneak")), List.of(), List.of()));
        assertTrue(assessmentService.getAssessmentById(id, first).getQuestionEvaluations().isEmpty());
    }
    @Test void expiredAndReleasedTokensCannotSaveOrTakeOverAValidLease() throws Exception {
        Long id = create(); assign(id, first, second); Lease old = shared.acquire(id, p1, first);
        jdbc.update("UPDATE assessment_practice_sessions SET expires_at = ? WHERE assessment_id = ?", java.sql.Timestamp.from(Instant.now().minusSeconds(1)), id);
        deny(409, () -> save(id, p1, first, old, "Expired"));
        Lease current = shared.acquire(id, p1, second);
        assign(id, first, second, admin);
        deny(409, () -> shared.acquire(id, p1, admin));
        deny(409, () -> shared.heartbeat(id, p1, first, new Token(old.token())));
        shared.release(id, p1, second, new Token(current.token()));
        Lease replacement = shared.acquire(id, p1, first); assertNotEquals(old.token(), replacement.token());
        deny(409, () -> save(id, p1, first, old, "Delayed"));
    }
    @Test void assignmentRemovalClosesSessionsAndReassignmentCannotReviveTokens() {
        Long id = create(); assign(id, first); Lease lease = shared.acquire(id, p1, first);
        assign(id, second); deny(403, () -> save(id, p1, first, lease, "Removed"));
        assign(id, first); deny(409, () -> save(id, p1, first, lease, "Reassigned"));
        assertNotNull(shared.acquire(id, p1, first));
    }
    @Test void personalAndOrganizationGrantsRequireAcceptanceAndRemainIndependent() {
        Long id = create(), unrelated = create();
        var personal = shared.invite(id, admin, new Invite(external.getEmail(), null));
        var organization = shared.invite(id, admin, new Invite(null, external.getOrganization().getId()));
        deny(403, () -> shared.state(id, external)); deny(403, () -> shared.decide(organization.id(), external, true));
        shared.decide(organization.id(), externalAdmin, true);
        assertEquals(1, shared.visible(external).size()); deny(403, () -> shared.state(unrelated, external));
        deny(403, () -> shared.assign(id, moduleId, externalAdmin, new Assign(Set.of(external.getId()), revision(id))));
        shared.decide(personal.id(), external, true); assertEquals(1, shared.visible(external).size());
        shared.assign(id, moduleId, admin, new Assign(Set.of(external.getId()), revision(id))); Lease lease = shared.acquire(id, p1, external);
        shared.revoke(id, personal.id(), admin); assertEquals(1, shared.state(id, external).practices().size());
        shared.revoke(id, organization.id(), admin); deny(403, () -> shared.state(id, external));
        deny(403, () -> save(id, p1, external, lease, "Revoked"));
    }
    @Test void ownOrganizationRevocationBlocksExternalRoutesAndRestorationDoesNotReviveLease() throws Exception {
        Long id = create(); var grant = shared.invite(id, admin, new Invite(external.getEmail(), null)); shared.decide(grant.id(), external, true);
        shared.assign(id, moduleId, admin, new Assign(Set.of(external.getId()), revision(id))); Lease lease = shared.acquire(id, p1, external);
        PracticeSaved saved = save(id, p1, external, lease, "External answer");
        String token = bearer(external);
        membership.changeMember(externalAdmin, external.getId(), new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED, null, null));
        for (String path : List.of("/api/v1/assessments/visible", "/api/v1/assessments/" + id, "/api/v1/assessments/" + id + "/logs", "/api/v1/evidence/assessment/" + id))
            http.perform(get(path).header("Authorization", token)).andExpect(status().isForbidden());
        membership.changeMember(externalAdmin, external.getId(), new OrganizationContracts.MemberChange(OrganizationAccess.ACTIVE, null, null));
        http.perform(get("/api/v1/assessments/" + id).header("Authorization", token)).andExpect(status().isOk());
        deny(409, () -> save(id, p1, external, saved.lease(), "Old restored session"));
    }
    @Test void conversionKeepsIdentityAnswersEvidenceAndHistoryAndNeverAttachesADifferentDraft() throws Exception {
        Long id=create(); assign(id,first); jdbc.update("UPDATE assessments SET shared=false WHERE id=?",id);
        Lease lease=shared.acquire(id,p1,first); var saved=save(id,p1,first,lease,"Retained direct work");
        deny(410,()->shared.convert(id,admin));
        assertEquals(id,saved.assessment().getId()); assertEquals("Retained direct work",assessmentService.getAssessmentById(id,reader).getQuestionEvaluations().get(key(p1)).getResponse());
        assertEquals(saved.assessment().getEvidence().getFirst().getId(),evidenceService.getEvidenceByAssessment(id,reader).getFirst().getId());
    }
    @Test void campaignAndSubmittedWorkCannotConvert() {
        Long id = create(); jdbc.update("UPDATE assessments SET shared = false, status = 'PENDING_REVIEW' WHERE id = ?", id);
        deny(410, () -> shared.convert(id, admin));
        jdbc.update("UPDATE assessments SET status = 'DRAFT' WHERE id = ?", id);
        // Model the retained individual campaign association without creating new campaign functionality.
        jdbc.update("INSERT INTO campaigns (name, maturity_model_id, created_by_user_id, ends_at, created_at, updated_at) VALUES ('Legacy', ?, ?, CURRENT_TIMESTAMP + interval '1 day', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", modelId, admin.getId());
        jdbc.update("UPDATE assessments SET campaign_id = (SELECT max(id) FROM campaigns) WHERE id = ?", id);
        deny(410, () -> shared.convert(id, admin));
    }
    @Test void legacyWriteRoutesCannotBypassAssignmentsOrLeases() throws Exception {
        Long id = create(); assign(id, admin);
        AssessmentRequest request = new AssessmentRequest(); request.setAcknowledgeMissingProfile(true); request.setMaturityModelId(modelId); request.setQuestionResponses(Map.of());
        deny(410, () -> assessmentService.saveDraft(id, request, admin)); deny(410, () -> assessmentService.resetDraft(id, admin));
        deny(410, () -> assessmentService.submitDraft(id, request, admin)); deny(403, () -> assessmentService.deleteAssessment(id, admin));
        deny(410, () -> evidenceService.createUrlEvidence(id, p1, admin, "Bypass", "https://example.test", LocalDate.now()));
        var assessmentPart = new MockMultipartFile("assessment", "", "application/json", json.writeValueAsBytes(request));
        http.perform(multipart("/api/v1/assessments/drafts/" + id).file(assessmentPart).param("evidenceMetadata", "[]")
            .with(r -> { r.setMethod("PUT"); return r; }).header("Authorization", bearer(admin))).andExpect(status().isGone());
    }
    @Test void metadataRevisionPreventsStaleSavesAndDoesNotGrantModuleEditing() {
        Long id = create(); var current = assessmentService.getAssessmentById(id, admin);
        shared.metadata(id, admin, new Metadata(current.getMetadataRevision(), "Renamed", "Updated", LocalDate.now(), null));
        deny(409, () -> shared.metadata(id, admin, new Metadata(current.getMetadataRevision(), "Stale", "Lost", LocalDate.now(), null)));
        deny(403, () -> shared.acquire(id, p1, admin)); assertEquals("Renamed", assessmentService.getAssessmentById(id, reader).getName());
    }
    @Test void heartbeatDoesNotProduceAuditNoiseAndSaveReturnsEvidenceClientKeys() throws Exception {
        Long id = create(); assign(id, first); Lease lease = shared.acquire(id, p1, first);
        int count = assessmentService.getLogs(id, first, 0).entries().size();
        shared.heartbeat(id, p1, first, new Token(lease.token())); assertEquals(count, assessmentService.getLogs(id, first, 0).entries().size());
        var result = save(id, p1, first, lease, "Saved"); assertEquals("client-" + p1, result.assessment().getEvidence().getFirst().getClientKey());
    }
    @Test void submissionWarnsFreezesSavedContentAndRejectsDelayedWrites() throws Exception {
        Long id = filled(); assign(id, first, second); Lease lease = shared.acquire(id, p1, first);
        deny(409, () -> shared.submit(id, admin, new Submit(false, true)));
        var submitted = shared.submit(id, admin, new Submit(true, true)); assertEquals("PENDING_REVIEW", submitted.getStatus());
        assertEquals("Saved " + p1, submitted.getQuestionEvaluations().get(key(p1)).getResponse());
        assertTrue(shared.state(id, admin).practices().isEmpty());
        deny(409, () -> save(id, p1, first, lease, "Late unsaved work"));
        assertEquals(3, evidenceService.getEvidenceByAssessment(id, reader).size());
    }
    @Test void submissionAndSaveRaceKeepsOneCoherentPersistedSnapshot() throws Exception {
        Long id = filled(); assign(id, first); Lease lease = shared.acquire(id, p1, first);
        List<Object> results = race(() -> shared.submit(id, admin, new Submit(true, true)), () -> save(id, p1, first, lease, "Racing saved answer"));
        assertEquals(1, results.stream().filter(AssessmentResponse.class::isInstance).count(), results.toString());
        var current = assessmentService.getAssessmentById(id, reader); assertEquals("PENDING_REVIEW", current.getStatus());
        assertTrue(Set.of("Saved " + p1, "Racing saved answer").contains(current.getQuestionEvaluations().get(key(p1)).getResponse()));
        assertTrue(shared.state(id, reader).practices().isEmpty());
    }
    @Test void returnedWorkRetainsAssignmentsAndAcceptedAnswersAndCanResubmit() throws Exception {
        Long id = filled(); shared.submit(id, admin, new Submit(true, true));
        User evaluator = users.findById(admin.getId()).orElseThrow(); evaluator.setRole(UserRole.CURATOR); users.saveAndFlush(evaluator);
        var request = new ManualEvaluationRequest(); Map<String, QuestionEvaluationRequest> reviews = new LinkedHashMap<>();
        for (Long practice : List.of(p1, p2, p3)) { var r = new QuestionEvaluationRequest(); r.setQuestionId(question(practice));
            r.setValidationStatus(practice.equals(p1) ? "FLAGGED" : "ACCEPTED"); r.setReviewerNote(practice.equals(p1) ? "Clarify" : null); r.setManualScore(1.0); reviews.put(key(practice), r); }
        request.setQuestionEvaluations(reviews); assessmentService.saveEvaluationProgress(id, request, evaluator);
        assessmentService.sendEvaluationBack(id, new ManualEvaluationRequest(), evaluator);
        Lease accepted = shared.acquire(id, p2, first); deny(409, () -> save(id, p2, first, accepted, "Alter accepted"));
        shared.release(id, p2, first, new Token(accepted.token())); Lease lease = shared.acquire(id, p1, first);
        var write = new PracticeWrite(lease.token(), lease.revision(), Map.of(key(p1), response(p1, "Corrected")), Set.of(key(p1)));
        shared.save(id, p1, first, write, List.of(note(p1, "Corrected evidence")), List.of(), List.of());
        shared.release(id, p1, first, new Token(lease.token()));
        var resubmitted = shared.submit(id, evaluator, new Submit(false, true)); assertEquals(id, resubmitted.getId()); assertEquals("PENDING_REVIEW", resubmitted.getStatus());
        assertEquals("ACCEPTED", resubmitted.getQuestionEvaluations().get(key(p2)).getValidationStatus());
        assertFalse(shared.state(id, reader).assignments().isEmpty());
    }
    @Test void incompleteSubmissionKeepsDraftAndSessionsIntact() {
        Long id = create(); assign(id, first); Lease lease = shared.acquire(id, p1, first);
        assertThrows(RuntimeException.class, () -> shared.submit(id, admin, new Submit(true, true)));
        assertEquals("DRAFT", assessmentService.getAssessmentById(id, first).getStatus());
        assertEquals(lease.token(), shared.heartbeat(id, p1, first, new Token(lease.token())).token());
    }
    @Test void invitationAcceptanceCannotReviveAConcurrentlyRevokedGrant() throws Exception {
        Long id = create(); var invitation = shared.invite(id, admin, new Invite(external.getEmail(), null));
        race(() -> shared.decide(invitation.id(), external, true), () -> shared.revoke(id, invitation.id(), admin));
        deny(403, () -> shared.state(id, external));
        deny(409, () -> shared.decide(invitation.id(), external, true));
    }
    @Test void reassignmentAndSaveRaceNeverLeavesUnauthorizedEditingAuthority() throws Exception {
        Long id = create(); assign(id, first); Lease lease = shared.acquire(id, p1, first);
        race(() -> save(id, p1, first, lease, "Concurrent save"), () -> shared.assign(id, moduleId, admin, new Assign(Set.of(second.getId()), revision(id))));
        assertTrue(shared.state(id, admin).practices().isEmpty());
        deny(403, () -> save(id, p1, first, lease, "Delayed save"));
        assertEquals(second.getId(), shared.state(id, admin).assignments().getFirst().people().getFirst().id());
    }
    @Test void membershipRevocationAndSaveSerializeWithoutRevivingAnOldSession() throws Exception {
        Long id = create(); assign(id, first); Lease lease = shared.acquire(id, p1, first);
        race(() -> save(id, p1, first, lease, "Concurrent save"), () -> membership.changeMember(admin, first.getId(), new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED, null, null)));
        assertEquals(OrganizationAccess.REVOKED, users.findById(first.getId()).orElseThrow().getOrganizationAccess());
        assertTrue(shared.state(id, admin).practices().isEmpty());
        membership.changeMember(admin, first.getId(), new OrganizationContracts.MemberChange(OrganizationAccess.ACTIVE, null, null));
        deny(409, () -> save(id, p1, first, lease, "Restored stale token"));
    }
    @Test void reciprocalExternalContributorsDoNotAcquireCreatorRowsInReverseOrder() throws Exception {
        Long a = create(), b = shared.create(externalAdmin, new Create(modelId, "Guest work", null)).getId();
        var toGuest = shared.invite(a, admin, new Invite(externalAdmin.getEmail(), null)); shared.decide(toGuest.id(), externalAdmin, true);
        var toHost = shared.invite(b, externalAdmin, new Invite(admin.getEmail(), null)); shared.decide(toHost.id(), admin, true);
        shared.assign(a, moduleId, admin, new Assign(Set.of(externalAdmin.getId()), revision(a)));
        shared.assignmentMode(b,externalAdmin,new AssignmentMode(true,revision(b)));
        shared.assign(b, moduleId, externalAdmin, new Assign(Set.of(admin.getId()), revision(b)));
        List<Object> result = race(() -> shared.acquire(a, p1, externalAdmin), () -> shared.acquire(b, p2, admin));
        assertEquals(2, result.stream().filter(Lease.class::isInstance).count(), result.toString());
    }
    @Test void authorizedExternalReadersDownloadActualFilesAndRevocationBlocksRetainedTokens() throws Exception {
        Long id = create(); var invitation = shared.invite(id, admin, new Invite(external.getEmail(), null)); shared.decide(invitation.id(), external, true);
        shared.assign(id, moduleId, admin, new Assign(Set.of(external.getId()), revision(id))); Lease lease = shared.acquire(id, p1, external);
        var metadata = note(p1, "Policy file"); metadata.setType(EvidenceType.FILE); metadata.setItemKey("policy-pdf");
        byte[] content = "%PDF-1.4 shared policy".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var file = new MockMultipartFile("evidenceFile", "policy.pdf", "application/pdf", content);
        var saved = shared.save(id, p1, external, write(p1, lease, "Policy answer"), List.of(metadata), List.of(file), List.of("policy-pdf"));
        Long evidenceId = saved.assessment().getEvidence().getFirst().getId(); String token = bearer(external);
        http.perform(get("/api/v1/evidence/" + evidenceId + "/download").header("Authorization", token)).andExpect(status().isOk()).andExpect(content().bytes(content));
        shared.revoke(id, invitation.id(), admin);
        http.perform(get("/api/v1/evidence/" + evidenceId + "/download").header("Authorization", token)).andExpect(status().isForbidden());
        // This existing endpoint is additionally evaluator-only and returns the
        // security configuration's 401 INSUFFICIENT_PERMISSIONS to regular users.
        http.perform(get("/api/v1/assessments/" + id + "/open-answers").header("Authorization", token)).andExpect(status().isUnauthorized());
    }
    @Test void automaticSharedSubmissionCompletesAndReadGrantsCanStillBeRevoked() throws Exception {
        Long id = filled(); new TransactionTemplate(transactions).executeWithoutResult(status -> models.findById(modelId).orElseThrow().setAutoEvaluated(true));
        var invitation = shared.invite(id, admin, new Invite(external.getEmail(), null)); shared.decide(invitation.id(), external, true);
        assertEquals("COMPLETED", shared.submit(id, admin, new Submit(true, true)).getStatus());
        assertEquals("COMPLETED", assessmentService.getAssessmentById(id, external).getStatus());
        shared.revoke(id, invitation.id(), admin); deny(403, () -> shared.state(id, external));
    }
    @Test void acceptedPersonalGrantsBindToAccountIdentityRatherThanFutureEmailReuse() {
        Long id = create(); String invitedEmail = external.getEmail();
        var invitation = shared.invite(id, admin, new Invite(invitedEmail, null)); shared.decide(invitation.id(), external, true);
        jdbc.update("UPDATE users SET email = ? WHERE id = ?", "renamed@example.test", external.getId());
        User replacement = user(external.getOrganization(), false, "Different account");
        jdbc.update("UPDATE users SET email = ? WHERE id = ?", invitedEmail, replacement.getId());
        assertEquals(1, shared.visible(external).size()); assertTrue(shared.visible(replacement).isEmpty());
        deny(403, () -> shared.state(id, replacement));
    }
    @Test void existingIndividualCampaignEvidenceAndExactIdentityRemainUsable() throws Exception {
        var campaign=campaign(false);Long id=retainedCampaign(campaign.getId(),first);
        assertEquals(id,shared.visible(reader).getFirst().getId());
        http.perform(get("/api/v1/assessments/"+id).header("Authorization",bearer(reader))).andExpect(status().isOk())
            .andExpect(jsonPath("$.permissions.canEditResponses").value(false)).andExpect(jsonPath("$.availability").value("LEGACY_ARCHIVE"));
        assertEquals(id,campaignRespondent.openAssessment(campaign.getId(),first).getAssessment().getId());
        assertEquals(1,assessments.count());
    }
    @Test void sharedControllerBindsTheActualCreationLeaseAndMultipartPracticeContracts() throws Exception {
        var created = http.perform(post("/api/v1/assessments/shared").header("Authorization", bearer(admin))
            .contentType("application/json").content(json.writeValueAsBytes(new Create(modelId, "HTTP shared work", null))))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.shared").value(true)).andExpect(jsonPath("$.permissions.canEditResponses").value(true)).andReturn();
        Long id = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        shared.assignmentMode(id,admin,new AssignmentMode(true,revision(id)));
        http.perform(put("/api/v1/assessments/" + id + "/modules/" + moduleId + "/assignees").header("Authorization", bearer(admin))
            .contentType("application/json").content(json.writeValueAsBytes(new Assign(Set.of(first.getId()), revision(id))))).andExpect(status().isOk());
        var acquired = http.perform(post("/api/v1/assessments/" + id + "/practices/" + p1 + "/lease").header("Authorization", bearer(first)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(0)).andReturn();
        Lease lease = json.readValue(acquired.getResponse().getContentAsString(), Lease.class);
        var write = new MockMultipartFile("practice", "", "application/json", json.writeValueAsBytes(write(p1, lease, "HTTP answer")));
        http.perform(multipart("/api/v1/assessments/" + id + "/practices/" + p1).file(write).param("evidenceMetadata", "[]")
            .with(r -> { r.setMethod("PUT"); return r; }).header("Authorization", bearer(first)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.lease.revision").value(1))
            .andExpect(jsonPath("$.assessment.questionEvaluations." + key(p1) + ".response").value("HTTP answer"));
        http.perform(get("/api/v1/assessments/visible").header("Authorization", bearer(reader)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(id));
        http.perform(post("/api/v1/assessments/" + id + "/practices/" + p1 + "/lease/release").header("Authorization", bearer(first))
            .contentType("application/json").content(json.writeValueAsBytes(new Token(lease.token())))).andExpect(status().isOk());
    }
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignService campaignService;
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignAssignmentService campaignAssignments;
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignRespondentService campaignRespondent;
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignDeadlineCleanup deadlineCleanup;

    com.master_thesis.maturity_assessment.campaigns.dto.CampaignDetailResponse campaign(boolean organizationMode) {
        var request = new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest();
        request.setName("Campaign integration"); request.setEndsAt(Instant.now().plusSeconds(3600)); request.setMaturityModelId(modelId);
        request.setMode(organizationMode ? com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.SHARED_ORGANIZATION : com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.INDIVIDUAL);
        if (organizationMode) request.setOrganizationIds(List.of(external.getOrganization().getId())); else request.setParticipantEmails(List.of(first.getEmail(), "unregistered@example.test"));
        return campaignService.createCampaign(request, admin);
    }
    Long retainedCampaign(Long campaignId,User creator) {
        return new TransactionTemplate(transactions).execute(status -> {
            var campaign=campaigns.findById(campaignId).orElseThrow();
            var participant=participants.findByCampaignIdAndUserId(campaignId,creator.getId()).orElseGet(() -> {
                var target=participants.findByCampaignIdOrderByCreatedAtAsc(campaignId).stream().filter(p -> creator.getEmail().equals(p.getEmail())).findFirst().orElseThrow();
                target.setUser(creator); target.setInvitationStatus(com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus.ACCEPTED); return participants.saveAndFlush(target);
            });
            if(participant.getAssessment()!=null)return participant.getAssessment().getId();
            Assessment assessment=new Assessment(); assessment.setUser(creator);assessment.setMaturityModelId(modelId);assessment.setCampaign(campaign);assessment.setCampaignParticipant(participant);
            assessment.setStatus(AssessmentStatus.DRAFT);assessment.setName(campaign.getName());assessment.setTargetProfile(campaign.getTargetProfile());
            if(assessment.getTargetProfile()!=null)assessment.setProfiling(new AssessmentProfiling(true,Map.of(),assessment.getTargetProfile().id(),assessment.getTargetProfile().name()));
            assessment=assessments.saveAndFlush(assessment);participant.setAssessment(assessment);participants.saveAndFlush(participant);return assessment.getId();
        });
    }
    void expire(Long campaign) { jdbc.update("UPDATE campaigns SET ends_at = ? WHERE id = ?", java.sql.Timestamp.from(Instant.now().minusSeconds(1)), campaign); }
    Long launchOrganization() {
        var campaign = campaign(true); Long id=campaignAssignments.decide(campaign.getParticipants().getFirst().getId(), externalAdmin, true).getAssessmentId();
        jdbc.update("UPDATE assessments SET module_assignments_enabled=true WHERE id=?",id); return id;
    }
    @Test void campaignOrganizationAcceptanceIsAdminOnlyAtomicFreshAndIdempotent() throws Exception {
        Long unrelated = shared.create(externalAdmin, new Create(modelId, "Existing guest draft", null)).getId();
        var campaign = campaign(true); Long assignment = campaign.getParticipants().getFirst().getId();
        assertEquals(1, campaignAssignments.incoming(externalAdmin).size()); assertTrue(campaignAssignments.incoming(external).isEmpty());
        deny(403, () -> campaignAssignments.decide(assignment, external, true)); deny(403, () -> campaignAssignments.decide(assignment, admin, true));
        assertEquals(1, assessments.count());
        new TransactionTemplate(transactions).executeWithoutResult(status -> models.findById(modelId).orElseThrow().setIsActive(false));
        List<Object> result = race(() -> campaignAssignments.decide(assignment, externalAdmin, true), () -> campaignAssignments.decide(assignment, externalAdmin, true));
        assertEquals(2, result.stream().filter(com.master_thesis.maturity_assessment.campaigns.dto.CampaignParticipantResponse.class::isInstance).count(), result.toString());
        Long id = ((com.master_thesis.maturity_assessment.campaigns.dto.CampaignParticipantResponse)result.getFirst()).getAssessmentId();
        assertNotEquals(unrelated, id); assertEquals(2, assessments.count());
        assertEquals(id, campaignAssignments.decide(assignment, externalAdmin, true).getAssessmentId());
        assertEquals(externalAdmin.getId(),jdbc.queryForObject("SELECT acceptor_user_id_snapshot FROM campaign_participants WHERE id=?",Long.class,assignment));
        var work = assessmentService.getAssessmentById(id, external); assertTrue(work.isShared()); assertEquals(modelId, work.getMaturityModelId()); assertTrue(work.getQuestionEvaluations().isEmpty());
        assertTrue(work.getPermissions().canEditAllModules()); assertNotNull(shared.acquire(id, p1, externalAdmin));
        assertEquals(1, shared.visible(external).stream().filter(a -> a.getId().equals(id)).count());
    }
    @Test void campaignCreatorGetsOnlySummaryUnlessIndependentlyInvited() throws Exception {
        Long id = launchOrganization(); Long campaignId = assessmentService.getAssessmentById(id, externalAdmin).getCampaignId();
        shared.assign(id, moduleId, externalAdmin, new Assign(Set.of(external.getId()), revision(id))); Lease lease = shared.acquire(id, p1, external);
        save(id, p1, external, lease, "Confidential answer");
        deny(403, () -> shared.assign(id, moduleId, admin, new Assign(Set.of(admin.getId()), revision(id))));
        deny(403, () -> assessmentService.getAssessmentById(id, admin));
        String token = bearer(admin);
        http.perform(get("/api/v1/assessments/" + id).header("Authorization", token)).andExpect(status().isForbidden());
        http.perform(get("/api/v1/assessments/" + id + "/logs").header("Authorization", token)).andExpect(status().isForbidden());
        http.perform(get("/api/v1/evidence/assessment/" + id).header("Authorization", token)).andExpect(status().isForbidden());
        var result = http.perform(get("/api/v1/campaigns/" + campaignId + "/results").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.requestedAssignmentCount").value(1)).andReturn().getResponse().getContentAsString();
        assertFalse(result.contains("Confidential")); assertFalse(result.contains("questionEvaluations")); assertFalse(result.contains("profiling")); assertFalse(result.contains("evidence"));
        var progress = http.perform(get("/api/v1/campaigns/" + campaignId).header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.participants[0].answeredQuestionCount").value(1))
            .andExpect(jsonPath("$.participants[0].totalQuestionCount").value(3))
            .andExpect(jsonPath("$.participants[0].lastActivityAt").isNotEmpty())
            .andReturn().getResponse().getContentAsString();
        assertFalse(progress.contains("Confidential")); assertFalse(progress.contains("questionEvaluations")); assertFalse(progress.contains("evidence"));
        var invitation = shared.invite(id, externalAdmin, new Invite(admin.getEmail(), null)); shared.decide(invitation.id(), admin, true);
        assertEquals("Confidential answer", assessmentService.getAssessmentById(id, admin).getQuestionEvaluations().get(key(p1)).getResponse());
        assertFalse(assessmentService.getAssessmentById(id, admin).getPermissions().canSubmit());
    }

    @Test void campaignProgressUsesPersistedChoiceIdentityAndPerAssessmentVisibility() throws Exception {
        var branching = new BranchingRule(1, json.readTree("{\"kind\":\"parent\",\"code\":\"QP1\",\"predicate\":{\"kind\":\"in\",\"values\":[\"b\"]}}"));
        Long childId = new TransactionTemplate(transactions).execute(status -> {
            var model = models.findById(modelId).orElseThrow();
            var dimension = model.getDimensions().getFirst();
            dimension.getModules().stream().filter(module -> module.getId().equals(otherModuleId)).findFirst().orElseThrow().setVisible(false);
            var practice = dimension.getModules().stream().filter(module -> module.getId().equals(moduleId)).findFirst().orElseThrow().getPractices().getFirst();
            var parent = practice.getQuestions().getFirst();
            parent.setType("multiple_choice");
            parent.setChoiceOptions("[{\"id\":\"a\",\"label\":\"A\",\"score\":0.5},{\"id\":\"b\",\"label\":\"B\",\"score\":0.5}]");
            Question child = new Question(); child.setCode("FOLLOW_UP"); child.setText("Conditional follow up"); child.setType("open_answer"); child.setPractice(practice);
            child.setBranchingRule(branching);
            practice.getQuestions().add(child); models.saveAndFlush(model);
            return practice.getQuestions().stream().filter(q -> "FOLLOW_UP".equals(q.getCode())).findFirst().orElseThrow().getId();
        });
        var request = new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest();
        request.setName("Progress visibility"); request.setEndsAt(Instant.now().plusSeconds(3600)); request.setMaturityModelId(modelId);
        request.setParticipantEmails(List.of(first.getEmail(), second.getEmail(), "waiting@example.test"));
        var campaign = campaignService.createCampaign(request, admin);
        for (User actor : List.of(first, second)) {
            Long historicalId=retainedCampaign(campaign.getId(), actor);
            var parent = new QuestionResponseRequest(); parent.setQuestionId(q1); parent.setResponse(0.5); parent.setChoiceIndex(actor == first ? 1 : 0);
            var child = new QuestionResponseRequest(); child.setQuestionId(childId); child.setResponse("Private follow up");
            var draft = new AssessmentRequest(); draft.setMaturityModelId(modelId);
            draft.setQuestionResponses(Map.of(key(p1), parent, "D_M_" + p1 + "_" + childId, child, key(p2), response(p2, "Private answer")));
            new TransactionTemplate(transactions).executeWithoutResult(status -> {
                var historical=assessments.findById(historicalId).orElseThrow();
                var model=models.findById(modelId).orElseThrow();
                for(var dimension:model.getDimensions())for(var module:dimension.getModules())for(var practice:module.getPractices())assessmentService.saveSharedPractice(historical,practice,draft,actor);
            });
        }

        var detail = campaignService.getCampaign(campaign.getId(), admin);
        var firstProgress = detail.getParticipants().stream().filter(p -> first.getEmail().equals(p.getEmail())).findFirst().orElseThrow();
        var secondProgress = detail.getParticipants().stream().filter(p -> second.getEmail().equals(p.getEmail())).findFirst().orElseThrow();
        var waiting = detail.getParticipants().stream().filter(p -> "waiting@example.test".equals(p.getEmail())).findFirst().orElseThrow();
        assertEquals(3L, firstProgress.getAnsweredQuestionCount()); assertEquals(3, firstProgress.getTotalQuestionCount());
        assertEquals(2L, secondProgress.getAnsweredQuestionCount()); assertEquals(2, secondProgress.getTotalQuestionCount());
        assertNull(waiting.getAnsweredQuestionCount()); assertNull(waiting.getTotalQuestionCount());
        var response = http.perform(get("/api/v1/campaigns/" + campaign.getId()).header("Authorization", bearer(admin)))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertFalse(response.contains("Private")); assertFalse(response.contains("questionEvaluations"));
    }
    @Test void expiredCampaignDraftsFreezeAndExtensionNeverRevivesStaleLeases() throws Exception {
        Long id = launchOrganization(); var work = assessmentService.getAssessmentById(id, externalAdmin); Long campaignId = work.getCampaignId();
        shared.assign(id, moduleId, externalAdmin, new Assign(Set.of(external.getId()), revision(id))); Lease old = shared.acquire(id, p1, external);
        expire(campaignId); deny(409, () -> save(id, p1, external, old, "Too late")); deny(409, () -> shared.submit(id, externalAdmin, new Submit(true, true)));
        deny(409, () -> shared.assign(id, moduleId, externalAdmin, new Assign(Set.of(externalAdmin.getId()), revision(id))));
        deny(409, () -> shared.metadata(id, externalAdmin, new Metadata(work.getMetadataRevision(), "Late", null, LocalDate.now(), null)));
        assertEquals(id, assessmentService.getAssessmentById(id, external).getId()); assertFalse(assessmentService.getAssessmentById(id, external).getPermissions().canEditResponses());
        deadlineCleanup.closeExpiredDraftSessions(); assertTrue(shared.state(id, external).practices().isEmpty());
        campaignService.extend(campaignId, new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Deadline(Instant.now().plusSeconds(7200)), admin);
        deny(409, () -> save(id, p1, external, old, "Stale after extension"));
        Lease fresh = shared.acquire(id, p1, external); assertNotEquals(old.token(), fresh.token());
        save(id, p1, external, fresh, "Saved after extension"); assertEquals(1, assessments.count());
        deny(410, () -> shared.convert(id, admin));
    }
    @Test void leaseExpiryIsCappedEvenWhenExtensionPrecedesCleanup() throws Exception {
        Long id = launchOrganization(); Long campaignId = assessmentService.getAssessmentById(id, externalAdmin).getCampaignId();
        jdbc.update("UPDATE campaigns SET ends_at = ? WHERE id=?", java.sql.Timestamp.from(Instant.now().plusMillis(350)), campaignId);
        shared.assign(id, moduleId, externalAdmin, new Assign(Set.of(external.getId()), revision(id))); Lease old = shared.acquire(id, p1, external);
        assertTrue(old.expiresAt().isBefore(Instant.now().plusSeconds(2)));
        Thread.sleep(450);
        campaignService.extend(campaignId, new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Deadline(Instant.now().plusSeconds(3600)), admin);
        deny(409, () -> shared.heartbeat(id, p1, external, new Token(old.token()))); deny(409, () -> save(id, p1, external, old, "Revived"));
        assertNotEquals(old.token(), shared.acquire(id, p1, external).token());
    }
    @Test void expiredIndividualCampaignStillReadsAndDownloadsButRejectsAllWrites() throws Exception {
        var campaign=campaign(false); Long id=retainedCampaign(campaign.getId(),first);
        byte[] content="%PDF-1.4 retained archive".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var note=note(p1,"Historical file");note.setType(EvidenceType.FILE);note.setItemKey("archive-file");
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            var assessment=assessments.findById(id).orElseThrow();
            try { evidenceService.synchronizeSharedPractice(assessment,models.findById(modelId).orElseThrow().getDimensions().getFirst().getModules().getFirst().getPractices().getFirst(),first,List.of(note),List.of(new MockMultipartFile("evidenceFile","archive.pdf","application/pdf",content)),List.of("archive-file")); }
            catch(java.io.IOException e){throw new RuntimeException(e);}
        });
        expire(campaign.getId()); var archived=campaignRespondent.openAssessment(campaign.getId(),first).getAssessment();
        assertEquals(id,archived.getId());assertEquals("LEGACY_ARCHIVE",archived.getAvailability().name());assertFalse(archived.getPermissions().canEditResponses());
        http.perform(get("/api/v1/campaign-response/"+campaign.getId()+"/evidence/"+evidence.findAll().getFirst().getId()+"/download").header("Authorization",bearer(first)))
            .andExpect(status().isOk()).andExpect(content().bytes(content));
        deny(410,()->campaignRespondent.saveDraft(campaign.getId(),first,null,List.of(),List.of(),List.of()));
        deny(410,()->campaignRespondent.submitAssessment(campaign.getId(),first,null,List.of(),List.of(),List.of()));
        deny(409,()->shared.acquire(id,p1,first));assertEquals(1,assessments.count());
    }
    @Test void individualCampaignResponseBindsToAccountIdentityWhenAnEmailChanges() {
        var campaign=campaign(false); Long id=retainedCampaign(campaign.getId(),first); String original=first.getEmail();
        jdbc.update("UPDATE users SET email=? WHERE id=?","renamed@example.test",first.getId()); User renamed=users.findById(first.getId()).orElseThrow();
        User replacement=user(external.getOrganization(),false,"Replacement account"); jdbc.update("UPDATE users SET email=? WHERE id=?",original,replacement.getId()); replacement=users.findById(replacement.getId()).orElseThrow();
        assertEquals(id,campaignRespondent.openAssessment(campaign.getId(),renamed).getAssessment().getId());
        User wrongAccount=replacement; deny(403,()->campaignRespondent.openAssessment(campaign.getId(),wrongAccount));
        deny(403,()->assessmentService.getAssessmentById(id,wrongAccount)); assertEquals(1,assessments.count());
    }
    @Test void individualCampaignCorrectionsAndReviewContinueAfterDeadline() throws Exception {
        var campaign=campaign(false);Long id=retainedCampaign(campaign.getId(),first);
        jdbc.update("UPDATE assessments SET status='CHANGES_REQUESTED' WHERE id=?",id); expire(campaign.getId());
        assertEquals("CHANGES_REQUESTED",assessmentService.getAssessmentById(id,first).getStatus());
        deny(409,()->shared.acquire(id,p1,first));deny(409,()->shared.submit(id,admin,new Submit(true,true)));
        var curator=users.findById(admin.getId()).orElseThrow();curator.setRole(UserRole.CURATOR);users.saveAndFlush(curator);
        deny(409,()->assessmentService.saveEvaluationProgress(id,new ManualEvaluationRequest(),curator));
    }
    @Test void sharedCampaignCanBeReturnedCorrectedRestaffedAndResubmittedAfterExpiry() throws Exception {
        Long id = launchOrganization(); Long campaignId = assessmentService.getAssessmentById(id, externalAdmin).getCampaignId();
        shared.assign(id, moduleId, externalAdmin, new Assign(Set.of(external.getId()), revision(id))); shared.assign(id, otherModuleId, externalAdmin, new Assign(Set.of(external.getId()), revision(id)));
        for (Long practice : List.of(p1,p2,p3)) { Lease lease=shared.acquire(id,practice,external); save(id,practice,external,lease,"Saved " + practice); shared.release(id,practice,external,new Token(lease.token())); }
        shared.submit(id,externalAdmin,new Submit(true, true)); expire(campaignId);
        User evaluator=users.findById(admin.getId()).orElseThrow(); evaluator.setRole(UserRole.CURATOR); users.saveAndFlush(evaluator);
        var evaluation=new ManualEvaluationRequest(); Map<String,QuestionEvaluationRequest> reviews=new LinkedHashMap<>();
        for(Long practice:List.of(p1,p2,p3)) { var review=new QuestionEvaluationRequest(); review.setQuestionId(question(practice)); review.setManualScore(1.0); review.setValidationStatus(practice.equals(p1)?"FLAGGED":"ACCEPTED"); review.setReviewerNote(practice.equals(p1)?"Clarify":null); reviews.put(key(practice),review); }
        evaluation.setQuestionEvaluations(reviews); assessmentService.saveEvaluationProgress(id,evaluation,evaluator); assessmentService.sendEvaluationBack(id,new ManualEvaluationRequest(),evaluator);
        shared.assign(id,moduleId,externalAdmin,new Assign(Set.of(external.getId(),externalAdmin.getId()), revision(id)));
        Lease lease=shared.acquire(id,p1,external); assertTrue(lease.expiresAt().isAfter(Instant.now()));
        shared.save(id,p1,external,new PracticeWrite(lease.token(),lease.revision(),Map.of(key(p1),response(p1,"Corrected")),Set.of(key(p1))),List.of(note(p1,"Corrected evidence")),List.of(),List.of());
        deny(403,()->shared.submit(id,external,new Submit(true, true))); var submitted=shared.submit(id,externalAdmin,new Submit(true, true));
        assertEquals(id,submitted.getId()); assertEquals("PENDING_REVIEW",submitted.getStatus()); assertEquals("ACCEPTED",submitted.getQuestionEvaluations().get(key(p2)).getValidationStatus());
        assertTrue(shared.state(id,external).practices().isEmpty()); deny(409,()->save(id,p1,external,lease,"Delayed correction"));
    }
    @Test void individualSaveAndDeadlineExtensionSerializeWithoutInvertingCampaignLocks() throws Exception {
        var campaign=campaign(false);Long id=retainedCampaign(campaign.getId(),first);
        var results=race(()->campaignRespondent.saveDraft(campaign.getId(),first,null,List.of(),List.of(),List.of()),
            ()->campaignService.extend(campaign.getId(),new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Deadline(Instant.now().plusSeconds(7200)),admin));
        assertEquals(1,results.stream().filter(ResponseStatusException.class::isInstance).count());
        assertEquals(id,campaignRespondent.openAssessment(campaign.getId(),first).getAssessment().getId());
    }
    @Test void newTargetsAndOrganizationAcceptanceSerializeAgainstDeadlineChanges() throws Exception {
        var campaign=campaign(true); Long assignment=campaign.getParticipants().getFirst().getId();
        List<Object> results=race(()->campaignAssignments.decide(assignment,externalAdmin,true),
            ()->campaignService.extend(campaign.getId(),new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Deadline(Instant.now().plusSeconds(7200)),admin));
        assertEquals(1,results.stream().filter(com.master_thesis.maturity_assessment.campaigns.dto.CampaignParticipantResponse.class::isInstance).count(),results.toString());
        assertEquals(1,assessments.count());
        assertThrows(RuntimeException.class,()->campaignService.deleteCampaign(campaign.getId(),admin));
        var unused=campaign(false);campaignService.deleteCampaign(unused.getId(),admin);assertFalse(campaigns.existsById(unused.getId()));
    }
    @Test void organizationDeclineAndExpiredPendingTargetsCreateNoAssessment() {
        var campaign = campaign(true); Long assignment = campaign.getParticipants().getFirst().getId();
        assertEquals("DECLINED", campaignAssignments.decide(assignment, externalAdmin, false).getInvitationStatus());
        assertEquals("DECLINED", campaignAssignments.decide(assignment, externalAdmin, false).getInvitationStatus()); deny(409, () -> campaignAssignments.decide(assignment, externalAdmin, true));
        var pending = campaign(true); expire(pending.getId()); deny(410, () -> campaignAssignments.decide(pending.getParticipants().getFirst().getId(), externalAdmin, true));
        assertEquals(0, assessments.count()); assertEquals(1, campaignService.getCampaignResults(campaign.getId(), admin).getRequestedAssignmentCount());
    }
    @Test void campaignModeTargetsExtensionAndCreatorManagementAreEnforcedThroughHttp() throws Exception {
        var request = new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest(); request.setName("Wrong"); request.setMaturityModelId(modelId); request.setEndsAt(Instant.now().plusSeconds(3600)); request.setParticipantEmails(List.of(first.getEmail())); request.setOrganizationIds(List.of(external.getOrganization().getId()));
        http.perform(post("/api/v1/campaigns").header("Authorization", bearer(admin)).contentType("application/json").content(json.writeValueAsBytes(request))).andExpect(status().isBadRequest());
        request.setOrganizationIds(null);
        var created = http.perform(post("/api/v1/campaigns").header("Authorization", bearer(first)).contentType("application/json").content(json.writeValueAsBytes(request))).andExpect(status().isCreated()).andReturn();
        Long id = json.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        http.perform(get("/api/v1/campaigns/" + id).header("Authorization", bearer(admin))).andExpect(status().isNotFound());
        http.perform(patch("/api/v1/campaigns/" + id + "/deadline").header("Authorization", bearer(first)).contentType("application/json").content("{\"endsAt\":\"2000-01-01T00:00:00Z\"}")).andExpect(status().isBadRequest());
        var targets = new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Targets(List.of(second.getEmail()), null);
        campaignService.preview(id, targets, first); campaignService.addTargets(id, targets, first); assertEquals(2, campaignService.getCampaignResults(id, first).getRequestedAssignmentCount());
        assertThrows(RuntimeException.class, () -> campaignService.addTargets(id, targets, first));
        expire(id); deny(410, () -> campaignService.addTargets(id, new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Targets(List.of(reader.getEmail()), null), first));
    }
    @Test void campaignReportingSeparatesSixCollaboratorsFromTwoAssessmentResults() {
        var request = new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest(); request.setName("Two organizations"); request.setMaturityModelId(modelId); request.setEndsAt(Instant.now().plusSeconds(3600)); request.setMode(com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.SHARED_ORGANIZATION); request.setOrganizationIds(List.of(admin.getOrganization().getId(), external.getOrganization().getId()));
        var campaign = campaignService.createCampaign(request, admin);
        User thirdGuest = user(external.getOrganization(), false, "Third guest");
        for (var target : campaign.getParticipants()) {
            User host = target.getOrganizationId().equals(admin.getOrganization().getId()) ? admin : externalAdmin;
            Long id = campaignAssignments.decide(target.getId(), host, true).getAssessmentId();
            shared.assignmentMode(id,host,new AssignmentMode(true,revision(id)));
            shared.assign(id, moduleId, host, new Assign(host.getId().equals(admin.getId()) ? Set.of(admin.getId(),first.getId(),second.getId()) : Set.of(externalAdmin.getId(),external.getId(),thirdGuest.getId()), revision(id)));
            jdbc.update("UPDATE assessments SET status='COMPLETED', overall_average=?, score_state=? WHERE id=?", host.getId().equals(admin.getId()) ? 1.0 : 99.0, host.getId().equals(admin.getId()) ? "computed" : "withheld", id);
        }
        var result = campaignService.getCampaignResults(campaign.getId(), admin);
        assertEquals(2, result.getRequestedAssignmentCount()); assertEquals(2, result.getParticipatingOrganizationCount()); assertEquals(6, result.getActiveCollaboratorCount());
        assertEquals(2, result.getCompletedAssessmentCount()); assertEquals(1, result.getIncludedResultCount()); assertEquals(1, result.getWithheldResultCount()); assertEquals(1.0, result.getOverallAverage()); assertEquals(1.0, result.getCompletionRate());
        assertNull(result.getParticipants().stream().filter(r -> r.getScoreState().equals("withheld")).findFirst().orElseThrow().getOverallScore());
    }
    @Test void revokedOwnOrganizationAccessBlocksCampaignSummariesAndExternalAssessmentRoutes() throws Exception {
        Long id = launchOrganization(); Long campaignId = assessmentService.getAssessmentById(id, externalAdmin).getCampaignId();
        var invitation = shared.invite(id, externalAdmin, new Invite(first.getEmail(), null)); shared.decide(invitation.id(), first, true);
        String token = bearer(first); membership.changeMember(admin, first.getId(), new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED, null, null));
        http.perform(get("/api/v1/assessments/" + id).header("Authorization", token)).andExpect(status().isForbidden());
        http.perform(get("/api/v1/campaign-assignments").header("Authorization", token)).andExpect(status().isForbidden());
        http.perform(get("/api/v1/campaigns/" + campaignId + "/results").header("Authorization", token)).andExpect(status().isForbidden());
        assertEquals(1, assessments.count());
    }

    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService campaignProfiles;
    com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile target(String name) {
        return new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile("existing", name, "Campaign expectations", List.of(new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.Requirement("dimension", "D", null, 0.5)), 1);
    }
    @Test void campaignProfileCopiesExistingOrCustomTargetsToBothModesAndLocksAfterSubmission() throws Exception {
        var configured = new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration(1,"context",List.of(),List.of(target("Model profile")));
        new TransactionTemplate(transactions).executeWithoutResult(status -> models.findById(modelId).orElseThrow().setTargetProfiles(configured));
        var campaign=campaign(true); Long id=campaignAssignments.decide(campaign.getParticipants().getFirst().getId(),externalAdmin,true).getAssessmentId();
        campaignProfiles.update(campaign.getId(),admin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(0,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection("existing",null)));
        assertEquals("Model profile",assessmentService.getAssessmentById(id,external).getProfiling().profileName());
        assertThrows(RuntimeException.class,()->campaignProfiles.update(campaign.getId(),externalAdmin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(1,null)));
        assertThrows(RuntimeException.class,()->campaignProfiles.update(campaign.getId(),admin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(0,null)));
        campaignProfiles.update(campaign.getId(),admin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(1,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection(null,target("Custom profile"))));
        assertEquals("Custom profile",assessmentService.getAssessmentById(id,external).getProfiling().profileName());
        new TransactionTemplate(transactions).executeWithoutResult(status -> assertEquals("Model profile",models.findById(modelId).orElseThrow().getTargetProfiles().profiles().getFirst().name()));
        var organizationCampaign=campaign(true);
        campaignProfiles.update(organizationCampaign.getId(),admin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(0,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection(null,target("Inherited shared profile"))));
        Long sharedId=campaignAssignments.decide(organizationCampaign.getParticipants().getFirst().getId(),externalAdmin,true).getAssessmentId();
        assertEquals("Inherited shared profile",assessmentService.getAssessmentById(sharedId,external).getProfiling().profileName());
        shared.assignmentMode(sharedId,externalAdmin,new AssignmentMode(true,revision(sharedId)));
        shared.assign(sharedId,moduleId,externalAdmin,new Assign(Set.of(external.getId()), revision(sharedId)));shared.assign(sharedId,otherModuleId,externalAdmin,new Assign(Set.of(external.getId()), revision(sharedId)));
        for(Long practice:List.of(p1,p2,p3)){Lease lease=shared.acquire(sharedId,practice,external);save(sharedId,practice,external,lease,"Saved");shared.release(sharedId,practice,external,new Token(lease.token()));}
        new TransactionTemplate(transactions).executeWithoutResult(status -> models.findById(modelId).orElseThrow().setAutoEvaluated(true));
        var completed=shared.submit(sharedId,externalAdmin,new Submit(true,false));assertEquals("COMPLETED",completed.getStatus());assertNotNull(completed.getTargetProfileComparison());assertEquals("Inherited shared profile",completed.getTargetProfileComparison().profileName());
        assertThrows(RuntimeException.class,()->campaignProfiles.update(organizationCampaign.getId(),admin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(1,null)));
        assertEquals("Inherited shared profile",assessmentService.getAssessmentById(sharedId,external).getTargetProfileComparison().profileName());
    }
    @Test void campaignCreationAcceptsCustomProfileWithoutChangingAnUnprofiledModel() throws Exception {
        var request=new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest();request.setName("Custom expectations");request.setEndsAt(Instant.now().plusSeconds(3600));request.setMaturityModelId(modelId);request.setMode(com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.SHARED_ORGANIZATION);request.setOrganizationIds(List.of(external.getOrganization().getId()));request.setProfile(new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection(null,target("Fresh profile")));
        var campaign=campaignService.createCampaign(request,admin);assertEquals("Fresh profile",campaign.getTargetProfile().name());
        var assessment=assessmentService.getAssessmentById(campaignAssignments.decide(campaign.getParticipants().getFirst().getId(),externalAdmin,true).getAssessmentId(),external);assertEquals("Fresh profile",assessment.getProfiling().profileName());
        new TransactionTemplate(transactions).executeWithoutResult(status->assertNull(models.findById(modelId).orElseThrow().getTargetProfiles()));
        var bad=new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile("bad","Bad",null,List.of(new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.Requirement("dimension","missing",null,0.5)),null);
        request.setProfile(new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection(null,bad));assertThrows(RuntimeException.class,()->campaignService.createCampaign(request,admin));assertEquals(1,campaigns.count());
        http.perform(put("/api/v1/campaigns/"+campaign.getId()+"/profile").header("Authorization",bearer(externalAdmin)).contentType("application/json").content("{\"revision\":0,\"selection\":null}")).andExpect(status().isNotFound());
    }
    @Test void missingProfileRequiresExplicitConfirmationButProducesNormalMaturityWithoutComparison() throws Exception {
        Long id=filled();new TransactionTemplate(transactions).executeWithoutResult(status -> models.findById(modelId).orElseThrow().setAutoEvaluated(true));
        var failure=assertThrows(com.master_thesis.maturity_assessment.config.IllegalOperationException.class,()->shared.submit(id,admin,new Submit(true,false)));
        assertEquals("PROFILE_CONFIRMATION_REQUIRED",failure.getErrorCode());assertEquals("DRAFT",assessmentService.getAssessmentById(id,admin).getStatus());
        var completed=shared.submit(id,admin,new Submit(true,true));assertEquals("COMPLETED",completed.getStatus());assertNull(completed.getTargetProfileComparison());
        var campaign=campaign(false);retainedCampaign(campaign.getId(),first);
        deny(410,()->campaignRespondent.submitAssessment(campaign.getId(),first,null,List.of(),List.of(),List.of()));
    }

    Long filled() throws Exception {
        Long id = create(); assign(id, first); shared.assign(id, otherModuleId, admin, new Assign(Set.of(first.getId()), revision(id)));
        for (Long practice : List.of(p1, p2, p3)) { Lease lease = shared.acquire(id, practice, first); save(id, practice, first, lease, "Saved " + practice); shared.release(id, practice, first, new Token(lease.token())); }
        return id;
    }

    @Test void legacyDirectStartAndSubmissionCannotBypassHostManagement() throws Exception {
        http.perform(put("/api/v1/assessments/drafts/by-model/"+modelId).header("Authorization",bearer(first)))
            .andExpect(status().isGone()).andExpect(jsonPath("$.errorCode").value("INDIVIDUAL_ASSESSMENTS_REMOVED"));
        assertEquals(0,assessments.count());
    }

    @Test void deletedCreatorDoesNotHideExactDiscoveryLockingOrEvidence() throws Exception {
        Long id=create(); assign(id,first);
        Lease lease=shared.acquire(id,p1,first); save(id,p1,first,lease,"Retained response");
        shared.release(id,p1,first,new Token(lease.token()));
        jdbc.update("UPDATE assessments SET user_id=NULL WHERE id=?",id);
        new TransactionTemplate(transactions).executeWithoutResult(status -> assertTrue(assessments.findByIdForUpdate(id).isPresent()));
        AssessmentResponse detail=assessmentService.getAssessmentById(id,reader);
        assertTrue(detail.getCreator().accountDeleted());
        assertEquals(admin.getId(),detail.getCreator().userId());
        assertEquals("Host administrator",detail.getCreator().name());
        assertEquals(admin.getOrganization().getId(),detail.getAssessedOrganizationId());
        assertEquals(id,shared.visible(reader).getFirst().getId());
        assertEquals(id,assessmentService.getAssessmentsByUser(reader).getFirst().getId());
        assertFalse(evidenceService.getEvidenceByAssessment(id,reader).isEmpty());
        assertNotNull(shared.acquire(id,p1,first));
        http.perform(get("/api/v1/assessments/"+id).header("Authorization",bearer(reader)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.permissions.canRead").value(true))
            .andExpect(jsonPath("$.creator.accountDeleted").value(true));
    }

    @Test void pendingDeniedRevokedAccountsBrowseOnlyExactModelAndAccountOperations() throws Exception {
        Long id=create(); String token=bearer(first);
        for (OrganizationAccess state:List.of(OrganizationAccess.REQUESTED,OrganizationAccess.DENIED,OrganizationAccess.REVOKED)) {
            jdbc.update("UPDATE users SET organization_access=? WHERE id=?",state.name(),first.getId());
            for(String path:List.of("/api/v1/maturity-model","/api/v1/maturity-model/"+modelId,
                    "/api/v1/maturity-model/"+modelId+"/versions","/api/v1/domain","/api/v1/user/me"))
                http.perform(get(path).header("Authorization",token)).andExpect(status().isOk());
            for(String path:List.of("/api/v1/assessments","/api/v1/assessments/"+id,
                    "/api/v1/assessments/"+id+"/logs","/api/v1/organizations/me/members",
                    "/api/v1/maturity-model/"+modelId+"/editor","/api/v1/maturity-model/"+modelId+"/export.xlsx"))
                http.perform(get(path).header("Authorization",token)).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.errorCode").value("ORGANIZATION_ACCESS_REQUIRED"));
            http.perform(put("/api/v1/user/me/help-tour-preferences").header("Authorization",token)
                .contentType("application/json").content("{\"recommendationsEnabled\":false}"))
                .andExpect(status().isOk());
        }
        http.perform(get("/api/v1/assessments/999999").header("Authorization",bearer(admin))).andExpect(status().isNotFound());
    }

    @Test void closedHostDeniesReviewerAndExternalGrantsButRetainsCampaignSummary() throws Exception {
        var campaign=campaign(true);
        Long id=campaignAssignments.decide(campaign.getParticipants().getFirst().getId(),externalAdmin,true).getAssessmentId();
        var grant=shared.invite(id,externalAdmin,new Invite(first.getEmail(),null)); shared.decide(grant.id(),first,true);
        jdbc.update("UPDATE users SET role='CURATOR' WHERE id=?",reader.getId());
        jdbc.update("UPDATE organizations SET closed_at=now() WHERE id=?",external.getOrganization().getId());
        deny(403,()->assessmentService.getAssessmentById(id,first));
        http.perform(get("/api/v1/assessments/"+id).header("Authorization",bearer(reader))).andExpect(status().isForbidden());
        http.perform(get("/api/v1/assessments/"+id+"/open-answers").header("Authorization",bearer(reader))).andExpect(status().isForbidden());
        assertTrue(shared.visible(first).isEmpty());
        assertFalse(campaignService.getCampaign(campaign.getId(),admin).getParticipants().isEmpty());
        assertEquals(1,assessments.count());
        assertTrue(membership.directory("").stream().noneMatch(o->o.id().equals(external.getOrganization().getId())));
    }

    @Test void sharedOrganizationLocksAllowUnrelatedAssessmentsToProceedTogether() throws Exception {
        Long a=create(),b=create(); var executor=Executors.newSingleThreadExecutor();
        try {
            new TransactionTemplate(transactions).executeWithoutResult(status->{
                shared.metadata(a,admin,new Metadata(1,"First locked assessment",null,null,null));
                try {
                    var result=executor.submit(()->shared.metadata(b,reader,new Metadata(0,"Denied manager",null,null,null)));
                    // The second actor lacks management authority. It must reach that check
                    // while the first transaction holds its organization FOR SHARE lock.
                    var error=assertThrows(ExecutionException.class,()->result.get(5,TimeUnit.SECONDS));
                    assertInstanceOf(ResponseStatusException.class,error.getCause());
                } catch(Exception failure) { throw new RuntimeException(failure); }
            });
        } finally {executor.shutdownNow();}
    }
    List<Object> race(Callable<?> one, Callable<?> two) throws Exception {
        var executor = Executors.newFixedThreadPool(2); CountDownLatch ready = new CountDownLatch(2), start = new CountDownLatch(1);
        try {
            List<Future<Object>> futures = new ArrayList<>();
            for (Callable<?> action : List.of(one, two)) futures.add(executor.submit(() -> {
                ready.countDown(); start.await(); try { return action.call(); } catch (ResponseStatusException e) { return e; }
            }));
            assertTrue(ready.await(5, TimeUnit.SECONDS)); start.countDown();
            return List.of(futures.get(0).get(20, TimeUnit.SECONDS), futures.get(1).get(20, TimeUnit.SECONDS));
        } finally { executor.shutdownNow(); }
    }

    @Test void namedCreationIsOpenRetrySafeAndRechecksCurrentAuthority() throws Exception {
        var command=new Create(modelId,"  First assessment  ","Context",UUID.randomUUID());
        var results=race(()->shared.create(admin,command),()->shared.create(admin,command));
        assertEquals(2,results.stream().filter(AssessmentResponse.class::isInstance).count(),results.toString());
        Long id=((AssessmentResponse)results.getFirst()).getId();
        assertEquals(id,((AssessmentResponse)results.getLast()).getId());assertEquals(1,assessments.count());
        var created=assessmentService.getAssessmentById(id,reader);
        assertEquals("First assessment",created.getName());assertFalse(created.isModuleAssignmentsEnabled());assertTrue(created.getPermissions().canEditAllModules());
        assertEquals(admin.getId(),created.getCreator().userId());
        assertNotNull(shared.acquire(id,p1,reader));
        deny(409,()->shared.create(admin,new Create(modelId,"Changed",command.context(),command.operationKey())));
        deny(409,()->shared.create(admin,new Create(modelId,"First assessment",command.context(),command.operationKey())));
        jdbc.update("UPDATE maturity_models SET is_active=false WHERE id=?",modelId);
        assertEquals(id,shared.create(admin,command).getId());
        jdbc.update("UPDATE users SET organization_administrator=false WHERE id=?",admin.getId());
        deny(403,()->shared.create(admin,command));assertEquals(1,assessments.count());
    }
    @Test void sameModelInstancesStayIndependentAndOverlappingGrantsDeduplicate() throws Exception {
        Long a=shared.create(admin,new Create(modelId,"One",null)).getId(),b=shared.create(admin,new Create(modelId,"Two",null)).getId();
        var direct=shared.invite(a,admin,new Invite(external.getEmail(),null));shared.decide(direct.id(),external,true);
        var organization=shared.invite(a,admin,new Invite(null,external.getOrganization().getId()));shared.decide(organization.id(),externalAdmin,true);
        assertEquals(1,shared.visible(external).size());assertEquals(2,shared.visible(reader).size());
        Lease leaseA=shared.acquire(a,p1,first),leaseB=shared.acquire(b,p1,second);
        save(a,p1,first,leaseA,"First instance");save(b,p1,second,leaseB,"Second instance");
        assertEquals("First instance",assessmentService.getAssessmentById(a,reader).getQuestionEvaluations().get(key(p1)).getResponse());
        assertEquals("Second instance",assessmentService.getAssessmentById(b,reader).getQuestionEvaluations().get(key(p1)).getResponse());
        http.perform(get("/api/v1/assessments/drafts/by-model/"+modelId).header("Authorization",bearer(reader)))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("ASSESSMENT_SELECTION_REQUIRED"));
        assertEquals(2,assessments.count());
    }
    @Test void concurrentNamesAndRenamesReturnOnlyTheSpecificNameConflict() throws Exception {
        User another=user(admin.getOrganization(),true,"Second host admin");
        var created=race(()->http.perform(post("/api/v1/assessments/organization").header("Authorization",bearer(admin)).contentType("application/json")
                .content(json.writeValueAsString(new Create(modelId,"  Unique  ",null)))).andReturn(),
            ()->http.perform(post("/api/v1/assessments/shared").header("Authorization",bearer(another)).contentType("application/json")
                .content(json.writeValueAsString(new Create(modelId,"uNiQuE",null)))).andReturn());
        var responses=created.stream().map(result->((org.springframework.test.web.servlet.MvcResult)result).getResponse()).toList();
        assertEquals(Set.of(200,409),responses.stream().map(r->r.getStatus()).collect(java.util.stream.Collectors.toSet()));
        assertTrue(responses.stream().filter(r->r.getStatus()==409).findFirst().orElseThrow().getContentAsString().contains("ASSESSMENT_NAME_EXISTS"));
        Long a=shared.create(admin,new Create(modelId,"Rename A",null)).getId(),b=shared.create(admin,new Create(modelId,"Rename B",null)).getId();
        var rename=race(()->http.perform(put("/api/v1/assessments/"+a+"/details").header("Authorization",bearer(admin)).contentType("application/json").content(json.writeValueAsString(new Metadata(1,"Final",null,LocalDate.now(),null)))).andReturn(),
            ()->http.perform(put("/api/v1/assessments/"+b+"/shared-details").header("Authorization",bearer(another)).contentType("application/json").content(json.writeValueAsString(new Metadata(1," final ",null,LocalDate.now(),null)))).andReturn());
        assertEquals(Set.of(200,409),rename.stream().map(r->((org.springframework.test.web.servlet.MvcResult)r).getResponse().getStatus()).collect(java.util.stream.Collectors.toSet()));
        assertEquals(3,assessments.count());
    }
    @Test void modelDeactivationWinningTheLockRejectsCreationAndPreservesPinnedWork() throws Exception {
        Long existing=shared.create(admin,new Create(modelId,"Pinned",null)).getId();
        var locked=new CountDownLatch(1);var finish=new CountDownLatch(1);var executor=Executors.newFixedThreadPool(2);
        try {
            var deactivate=executor.submit(()->new TransactionTemplate(transactions).executeWithoutResult(status->{
                jdbc.update("UPDATE maturity_models SET is_active=false WHERE id=?",modelId);locked.countDown();
                try { assertTrue(finish.await(10,TimeUnit.SECONDS)); } catch(InterruptedException e){throw new RuntimeException(e);}
            }));
            assertTrue(locked.await(5,TimeUnit.SECONDS));
            var creation=executor.submit(()->{try{return (Object)shared.create(admin,new Create(modelId,"Too late",null));}catch(Exception e){return e;}});
            Thread.sleep(100);assertFalse(creation.isDone());finish.countDown();deactivate.get(10,TimeUnit.SECONDS);
            var rejected=(com.master_thesis.maturity_assessment.config.CodedResponseStatusException)creation.get(10,TimeUnit.SECONDS);
            assertEquals("MODEL_VERSION_NOT_ACTIVE",rejected.getErrorCode());assertEquals(1,assessments.count());
            assertEquals(modelId,assessmentService.getAssessmentById(existing,admin).getMaturityModelId());
        }finally{finish.countDown();executor.shutdownNow();}
    }
    @Test void creationRejectsOwnershipFieldsBlankNamesAndMissingKeysWithoutWriting() throws Exception {
        for(String body:List.of("{\"maturityModelId\":"+modelId+",\"name\":\"Valid\"}",
            "{\"maturityModelId\":"+modelId+",\"name\":\"   \",\"operationKey\":\""+UUID.randomUUID()+"\"}",
            "{\"maturityModelId\":"+modelId+",\"name\":\"Valid\",\"operationKey\":\""+UUID.randomUUID()+"\",\"organizationId\":999}",
            "{\"maturityModelId\":"+modelId+",\"name\":\"Valid\",\"operationKey\":\""+UUID.randomUUID()+"\",\"campaignId\":999}"))
            http.perform(post("/api/v1/assessments/organization").header("Authorization",bearer(admin)).contentType("application/json").content(body)).andExpect(status().isBadRequest());
        assertEquals(0,assessments.count());
    }
    @Test void submissionRacingPracticeSaveFreezesExactlyTheLastCommittedContent() throws Exception {
        Long id=filled();Lease lease=shared.acquire(id,p1,first);
        var results=race(()->save(id,p1,first,lease,"Concurrent final answer"),()->shared.submit(id,admin,new Submit(true,true)));
        assertEquals(1,results.stream().filter(AssessmentResponse.class::isInstance).count(),results.toString());
        var committed=assessmentService.getAssessmentById(id,reader);
        assertEquals("PENDING_REVIEW",committed.getStatus());
        assertEquals(results.stream().anyMatch(PracticeSaved.class::isInstance)?"Concurrent final answer":"Saved "+p1,committed.getQuestionEvaluations().get(key(p1)).getResponse());
        assertTrue(shared.state(id,admin).practices().isEmpty());deny(409,()->save(id,p1,first,lease,"Delayed"));
    }

    @Test void campaignProfileAdapterCannotRewriteRetainedArchiveContent() {
        var campaign=campaign(false);Long id=retainedCampaign(campaign.getId(),first);
        var before=assessmentService.getAssessmentById(id,first);
        deny(409,()->campaignProfiles.update(campaign.getId(),admin,
            new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(0,
                new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection(null,target("Changed archive")))));
        assertEquals(before.getMetadataRevision(),assessmentService.getAssessmentById(id,first).getMetadataRevision());
        assertNull(assessmentService.getAssessmentById(id,first).getTargetProfile());
        assertEquals(0,campaigns.findById(campaign.getId()).orElseThrow().getProfileRevision());
    }

    @Test void directNameBoundariesTrimBeforeCountingAndUseDatabaseCharacterSemantics() {
        String name="😀".repeat(255);
        var created=shared.create(admin,new Create(modelId,name,null));
        var renamed=shared.metadata(created.getId(),admin,new Metadata(created.getMetadataRevision(),"   "+name+"   ",null,LocalDate.now(),null));
        assertEquals(name,renamed.getName());
        deny(400,()->shared.create(admin,new Create(modelId,name+"x",null)));
        assertEquals(1,assessments.count());
    }
    Long open() { return shared.create(admin,new Create(modelId,"Open work "+UUID.randomUUID(),null)).getId(); }
    void mode(Long id, boolean enabled) { shared.assignmentMode(id,admin,new AssignmentMode(enabled,revision(id))); }
    @Test void explicitModesStartEmptyFenceTokensAndKeepHistoricalAssignmentsOnlyInAudit() throws Exception {
        Long id=open(); Lease old=shared.acquire(id,p1,first);
        save(id,p1,first,old,"Open contribution");
        mode(id,true); assertTrue(shared.state(id,admin).assignments().isEmpty());
        assertTrue(shared.state(id,admin).practices().isEmpty());
        deny(403,()->shared.acquire(id,p1,admin)); deny(403,()->shared.acquire(id,p1,first));
        assign(id,first,second); long assignedRevision=revision(id);
        shared.assignmentMode(id,admin,new AssignmentMode(true,assignedRevision));
        assertEquals(assignedRevision,revision(id)); assertEquals(2,shared.state(id,admin).assignments().getFirst().people().size());
        deny(409,()->shared.assignmentMode(id,admin,new AssignmentMode(false,assignedRevision-1)));
        mode(id,false); assertTrue(shared.state(id,reader).assignments().isEmpty());
        Lease fresh=shared.acquire(id,p1,reader); assertNotEquals(old.token(),fresh.token());
        mode(id,true); mode(id,false);
        deny(409,()->shared.heartbeat(id,p1,reader,new Token(fresh.token())));
        deny(409,()->save(id,p1,first,old,"Old token after toggles"));
        assertEquals("Open contribution",assessmentService.getAssessmentById(id,reader).getQuestionEvaluations().get(key(p1)).getResponse());
        assertEquals(1,shared.state(id,reader).contributors().getFirst().people().size());
        assertTrue(jdbc.queryForObject("SELECT count(*) FROM assessment_logs WHERE assessment_id=? AND action='MODULE_ASSIGNMENT_MODE_CHANGED' AND before_value::text LIKE '%userId%'",Long.class,id)>0);
    }
    @Test void collaborationHttpRequiresRevisionsAuthorityAndCurrentEligibility() throws Exception {
        Long id=open();
        http.perform(put("/api/v1/assessments/"+id+"/module-assignment-mode").header("Authorization",bearer(reader)).contentType("application/json").content("{\"enabled\":true,\"revision\":0}")).andExpect(status().isForbidden());
        http.perform(put("/api/v1/assessments/"+id+"/modules/"+moduleId+"/assignees").header("Authorization",bearer(admin)).contentType("application/json").content("{\"userIds\":[],\"revision\":0}")).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("MODULE_ASSIGNMENTS_DISABLED"));
        http.perform(put("/api/v1/assessments/"+id+"/module-assignment-mode").header("Authorization",bearer(admin)).contentType("application/json").content("{\"enabled\":true}")).andExpect(status().isBadRequest());
        http.perform(put("/api/v1/assessments/"+id+"/module-assignment-mode").header("Authorization",bearer(admin)).contentType("application/json").content("{\"enabled\":true,\"revision\":0}")).andExpect(status().isOk()).andExpect(jsonPath("$.assessment.moduleAssignmentsEnabled").value(true)).andExpect(jsonPath("$.collaboration.collaborationRevision").value(1));
        http.perform(put("/api/v1/assessments/"+id+"/modules/"+moduleId+"/assignees").header("Authorization",bearer(admin)).contentType("application/json").content("{\"userIds\":[],\"revision\":0}")).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("COLLABORATION_STALE"));
        long before=revision(id); membership.changeMember(admin,first.getId(),new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED,null,null));
        deny(400,()->shared.assign(id,moduleId,admin,new Assign(Set.of(first.getId()),before)));
        assertEquals(before,revision(id)); assertTrue(shared.state(id,admin).assignments().isEmpty());
        deny(400,()->shared.assign(id,999999L,admin,new Assign(Set.of(second.getId()),before)));
        jdbc.update("UPDATE modules SET visible=false WHERE id=?",moduleId);
        deny(400,()->shared.assign(id,moduleId,admin,new Assign(Set.of(second.getId()),before)));
    }
    @Test void openEditingIncludesNewlyAcceptedPeopleAndApprovedMembersWithoutAssignments() throws Exception {
        Long id=open(); var grant=shared.invite(id,admin,new Invite(external.getEmail(),null));
        deny(403,()->shared.acquire(id,p1,external)); shared.decide(grant.id(),external,true);
        Lease externalLease=shared.acquire(id,p1,external);save(id,p1,external,externalLease,"External saved");
        shared.release(id,p1,external,new Token(externalLease.token()));
        jdbc.update("UPDATE users SET organization_access='REQUESTED' WHERE id=?",first.getId());deny(403,()->shared.acquire(id,p1,first));
        membership.changeMember(admin,first.getId(),new OrganizationContracts.MemberChange(OrganizationAccess.ACTIVE,null,null));
        assertNotNull(shared.acquire(id,p1,first));assertTrue(shared.state(id,admin).assignments().isEmpty());
        shared.revoke(id,grant.id(),admin);deny(403,()->shared.state(id,external));
        assertEquals(external.getId(),shared.state(id,reader).contributors().getFirst().people().getFirst().userId());
    }
    @Test void projectionCountsOnlyCommittedContentAndRetainsFormerAndDeletedIdentity() throws Exception {
        Long id=open();Lease lease=shared.acquire(id,p1,first);shared.heartbeat(id,p1,first,new Token(lease.token()));
        assertTrue(shared.state(id,reader).contributors().isEmpty());
        var saved=save(id,p1,first,lease,"Saved answer");
        var contributor=shared.state(id,reader).contributors().getFirst().people().getFirst();
        var metadata=note(p1,"Evidence Saved answer");metadata.setEvidenceId(saved.assessment().getEvidence().getFirst().getId());
        var noop=shared.save(id,p1,first,write(p1,saved.lease(),"Saved answer"),List.of(metadata),List.of(),List.of());
        assertEquals(contributor.lastContributedAt(),shared.state(id,reader).contributors().getFirst().people().getFirst().lastContributedAt());
        deny(409,()->shared.save(id,p1,first,write(p1,saved.lease(),"Replayed"),List.of(),List.of(),List.of()));
        var invalid=note(p3,"Wrong practice");
        deny(400,()->shared.save(id,p1,first,write(p1,noop.lease(),"Must roll back"),List.of(invalid),List.of(),List.of()));
        assertEquals("Saved answer",assessmentService.getAssessmentById(id,reader).getQuestionEvaluations().get(key(p1)).getResponse());
        assertEquals(contributor.lastContributedAt(),shared.state(id,reader).contributors().getFirst().people().getFirst().lastContributedAt());
        jdbc.update("UPDATE users SET name='Renamed contributor' WHERE id=?",first.getId());
        assertEquals("Renamed contributor",shared.state(id,reader).contributors().getFirst().people().getFirst().name());
        shared.release(id,p1,first,new Token(noop.lease().token()));
        Lease secondLease=shared.acquire(id,p1,second);
        // Evidence deletion is saved work even though the answer did not change.
        shared.save(id,p1,second,write(p1,secondLease,"Saved answer"),List.of(),List.of(),List.of());
        assertEquals(0,evidenceService.getEvidenceByAssessment(id,reader).size());
        assertEquals(2,shared.state(id,reader).contributors().getFirst().people().size());
        membership.changeMember(admin,first.getId(),new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED,null,null));
        jdbc.update("UPDATE evidence SET uploaded_by_user_id=NULL WHERE uploaded_by_user_id=?",first.getId());
        jdbc.update("DELETE FROM users WHERE id=?",first.getId());
        var historical=shared.state(id,reader).contributors().getFirst().people().stream().filter(p->p.userId().equals(first.getId())).findFirst().orElseThrow();
        assertTrue(historical.accountDeleted());assertEquals("First contributor",historical.name());
        assertEquals(2,contributions.count(id));
        http.perform(get("/api/v1/assessments/"+id+"/collaboration").header("Authorization",bearer(reader))).andExpect(status().isOk()).andExpect(jsonPath("$.contributors[0].people[0].email").doesNotExist()).andExpect(jsonPath("$.eligiblePeople").isEmpty());
    }
    @Test void saveRacingActivationNeverPartiallyProjectsOrRevivesPriorTokens() throws Exception {
        Long id=open();Lease old=shared.acquire(id,p1,first);
        var result=race(()->save(id,p1,first,old,"Racing save"),()->shared.assignmentMode(id,admin,new AssignmentMode(true,0L)));
        assertEquals(1,result.stream().filter(ModeChanged.class::isInstance).count());
        boolean saved=result.stream().anyMatch(PracticeSaved.class::isInstance);
        assertEquals(saved?1:0,shared.state(id,reader).contributors().size());
        assertEquals(saved,assessmentService.getAssessmentById(id,reader).getQuestionEvaluations().containsKey(key(p1)));
        assertTrue(shared.state(id,reader).practices().isEmpty()); mode(id,false);
        deny(409,()->save(id,p1,first,old,"Delayed save"));
    }
    @Test void heartbeatRacingReassignmentAndRevocationCannotKeepAnOldLease() throws Exception {
        Long id=create();assign(id,first);Lease old=shared.acquire(id,p1,first);
        race(()->shared.heartbeat(id,p1,first,new Token(old.token())),()->shared.assign(id,moduleId,admin,new Assign(Set.of(second.getId()),revision(id))));
        assertTrue(shared.state(id,reader).practices().isEmpty());deny(403,()->shared.heartbeat(id,p1,first,new Token(old.token())));
        mode(id,false);Lease next=shared.acquire(id,p1,first);
        race(()->shared.heartbeat(id,p1,first,new Token(next.token())),()->membership.changeMember(admin,first.getId(),new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED,null,null)));
        assertTrue(shared.state(id,admin).practices().isEmpty()); assertTrue(shared.state(id,admin).contributors().isEmpty());
    }

    @Test void modulePrerequisitesHoldInBothModesAndSubmissionNeedsNoAdminAssignment() throws Exception {
        jdbc.update("INSERT INTO module_prerequisites(module_id,prerequisite_order,prerequisite_module_code) VALUES(?,0,'M')",otherModuleId);
        for (boolean strict:List.of(false,true)) {
            Long id=open(); if(strict){mode(id,true);assign(id,first);shared.assign(id,otherModuleId,admin,new Assign(Set.of(first.getId()),revision(id)));}
            assertThrows(com.master_thesis.maturity_assessment.config.IllegalOperationException.class,()->shared.acquire(id,p3,first));
            for(Long practice:List.of(p1,p2,p3)) {Lease lease=shared.acquire(id,practice,first);save(id,practice,first,lease,"Done");shared.release(id,practice,first,new Token(lease.token()));}
            if(strict) deny(403,()->shared.acquire(id,p1,admin));
            assertEquals("PENDING_REVIEW",shared.submit(id,admin,new Submit(true,true)).getStatus());
            assertEquals(1,contributions.count(id));
            long contributors=jdbc.queryForObject("SELECT count(*) FROM assessment_module_contributors WHERE assessment_id=?",Long.class,id);
            User evaluator=users.findById(admin.getId()).orElseThrow();evaluator.setRole(UserRole.CURATOR);users.saveAndFlush(evaluator);
            assessmentService.saveEvaluationProgress(id,new ManualEvaluationRequest(),evaluator);
            assertEquals(contributors,jdbc.queryForObject("SELECT count(*) FROM assessment_module_contributors WHERE assessment_id=?",Long.class,id));
            deny(409,()->shared.assignmentMode(id,admin,new AssignmentMode(!strict,revision(id))));
        }
    }
    @Test void selectingAnExternalAssigneeRacingGrantRemovalCannotRestoreAuthority() throws Exception {
        Long id=open();var grant=shared.invite(id,admin,new Invite(external.getEmail(),null));shared.decide(grant.id(),external,true);mode(id,true);long reviewed=revision(id);
        race(()->shared.assign(id,moduleId,admin,new Assign(Set.of(external.getId()),reviewed)),()->shared.revoke(id,grant.id(),admin));
        deny(403,()->shared.acquire(id,p1,external));deny(403,()->shared.state(id,external));
        assertFalse(assessmentService.getAssessmentById(id,admin).getPermissions().canEditResponses());
        deny(400,()->shared.assign(id,moduleId,admin,new Assign(Set.of(external.getId()),revision(id))));
        assertTrue(shared.state(id,admin).contributors().isEmpty());
    }

    @Test void externalMembershipRemovalWinningTheOrganizationLockInvalidatesSelectedPeople() throws Exception {
        Long id=open();var grant=shared.invite(id,admin,new Invite(external.getEmail(),null));shared.decide(grant.id(),external,true);mode(id,true);long reviewed=revision(id);
        var locked=new CountDownLatch(1);var finish=new CountDownLatch(1);var executor=Executors.newFixedThreadPool(2);
        try {
            var removal=executor.submit(()->new TransactionTemplate(transactions).executeWithoutResult(status->{
                membership.changeMember(externalAdmin,external.getId(),new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED,null,null));locked.countDown();
                try {assertTrue(finish.await(10,TimeUnit.SECONDS));}catch(InterruptedException e){throw new RuntimeException(e);}
            }));
            assertTrue(locked.await(5,TimeUnit.SECONDS));
            var assignment=executor.submit(()->{try{return (Object)shared.assign(id,moduleId,admin,new Assign(Set.of(external.getId()),reviewed));}catch(Exception e){return e;}});
            Thread.sleep(100);assertFalse(assignment.isDone());finish.countDown();removal.get(10,TimeUnit.SECONDS);
            var rejected=assertInstanceOf(com.master_thesis.maturity_assessment.config.CodedResponseStatusException.class,assignment.get(10,TimeUnit.SECONDS));
            assertEquals("ASSESSMENT_ASSIGNEE_INVALID",rejected.getErrorCode());assertEquals(reviewed,revision(id));assertTrue(shared.state(id,admin).assignments().isEmpty());
        }finally{finish.countDown();executor.shutdownNow();}
    }

}
