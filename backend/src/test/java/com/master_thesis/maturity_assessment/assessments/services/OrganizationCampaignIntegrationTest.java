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
}) @AutoConfigureMockMvc @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class OrganizationCampaignIntegrationTest {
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
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.OrganizationCampaignService organizationCampaigns;
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignPublicationService publications;
    User admin, first, second, reader, external, externalAdmin;
    Long modelId, moduleId, otherModuleId, p1, p2, p3, q1, q2, q3;

    @DynamicPropertySource static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("SHARED_TEST_DB_URL"));
        properties.add("spring.datasource.username", () -> System.getenv().getOrDefault("SHARED_TEST_DB_USER", "renato-desktop"));
        properties.add("spring.datasource.password", () -> "");
    }
    @BeforeEach void fixture() {
        org.mockito.Mockito.when(accountDeletionClock.instant()).thenAnswer(call->Instant.now());
        prepareDeletionSchema();
        prepareCampaignSchema();
        jdbc.execute("TRUNCATE campaign_participation_history,campaign_review_operations CASCADE");
        jdbc.execute("TRUNCATE account_deletion_operations CASCADE");
        jdbc.execute("TRUNCATE organizations, users, maturity_models, assessment_logs, platform_operation_records RESTART IDENTITY CASCADE");
        jdbc.execute("CREATE UNIQUE INDEX IF NOT EXISTS assessments_direct_org_name ON assessments(assessed_organization_id,lower(btrim(name))) WHERE campaign_id IS NULL");
        Organization host = organization("Host"), guest = organization("Guest");
        admin = user(host, true, "Host administrator"); first = user(host, false, "First contributor");
        second = user(host, false, "Second contributor"); reader = user(host, false, "Reader");
        external = user(guest, false, "Guest contributor"); externalAdmin = user(guest, true, "Guest administrator");
        externalAdmin.setRole(UserRole.CURATOR); externalAdmin = users.saveAndFlush(externalAdmin);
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

    @Autowired com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionService deletion;
    @Autowired com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;
    @Autowired com.master_thesis.maturity_assessment.auth.services.InvitationDeliveryPolicy delivery;
    @Autowired com.master_thesis.maturity_assessment.auth.services.RefreshTokenService refresh;
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignService campaignService;
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.master_thesis.maturity_assessment.memberimports.MemberImportService closureHook;
    @org.springframework.test.context.bean.override.mockito.MockitoBean java.time.Clock accountDeletionClock;
    boolean prepared;
    void prepareDeletionSchema() {
        if(prepared)return;
        jdbc.execute("DROP TABLE IF EXISTS account_deletion_targets,campaign_manager_changes,account_deletion_operations CASCADE");
        jdbc.execute("DROP FUNCTION IF EXISTS advance_campaign_management_revision(),advance_campaign_roster_revision(),protect_deletion_history(),validate_deletion_target_insert(),protect_invitation_recipient_identity() CASCADE");
        jdbc.execute("DROP TRIGGER IF EXISTS users_retained_rejection ON users");
        try {
            String migration=new String(getClass().getResourceAsStream("/db/migration/V71__reviewed_account_deletion.sql").readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);
            jdbc.execute(migration.substring(migration.indexOf("CREATE FUNCTION advance_campaign_management_revision()")));
            String v66=new String(getClass().getResourceAsStream("/db/migration/V66__retained_account_rejection.sql").readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);
            jdbc.execute(v66.substring(v66.indexOf("CREATE TRIGGER users_retained_rejection")));
            jdbc.execute("""
                DO $$ DECLARE fk record; BEGIN
                    FOR fk IN SELECT conname FROM pg_constraint WHERE contype='f' AND conrelid='campaign_participants'::regclass AND confrelid='users'::regclass
                    LOOP EXECUTE format('ALTER TABLE campaign_participants DROP CONSTRAINT %I',fk.conname); END LOOP;
                END $$;
                ALTER TABLE campaign_participants ADD CONSTRAINT participant_live_acceptor FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL;
                """);
            prepared=true;
        }catch(Exception e){throw new IllegalStateException(e);}
    }
    void platform(){jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?",externalAdmin.getId());}
    com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Preview preview(User u){platform();return deletion.preview(u.getId(),externalAdmin.getId());}
    com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Delete request(com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Preview p,boolean close,Long campaign,Long manager){
        return new com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Delete(p.previewId(),p.impactDigest(),close,campaign==null?List.of():List.of(new com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Replacement(campaign,manager)),UUID.randomUUID());
    }
    void conflict(String code,org.junit.jupiter.api.function.Executable action){var e=assertThrows(com.master_thesis.maturity_assessment.config.CodedResponseStatusException.class,action);assertEquals(409,e.getStatusCode().value());assertEquals(code,e.getErrorCode());}
    long campaign(User manager,Long assessmentId,User acceptor){return new TransactionTemplate(transactions).execute(status->{
        var c=new com.master_thesis.maturity_assessment.campaigns.models.Campaign();c.setName("Managed campaign");c.setMode(com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.SHARED_ORGANIZATION);
        c.setCreatedBy(users.findById(manager.getId()).orElseThrow());c.setMaturityModel(models.findById(modelId).orElseThrow());c.setEndsAt(Instant.now().plusSeconds(3600));campaigns.saveAndFlush(c);
        var p=new com.master_thesis.maturity_assessment.campaigns.models.CampaignParticipant();p.setCampaign(c);p.setOrganization(organizations.findById(admin.getOrganization().getId()).orElseThrow());p.setUser(users.findById(acceptor.getId()).orElseThrow());p.setInvitationStatus(com.master_thesis.maturity_assessment.campaigns.models.CampaignInvitationStatus.ACCEPTED);participants.saveAndFlush(p);
        if(assessmentId!=null)jdbc.update("UPDATE assessments SET campaign_id=?,campaign_participant_id=? WHERE id=?",c.getId(),p.getId(),assessmentId);return c.getId();
    });}
    long grant(long assessmentId,User recipient,String state){return jdbc.queryForObject("INSERT INTO assessment_collaboration_grants(assessment_id,email,status,expires_at,created_at,recipient_user_id,accepted_by) VALUES(?,?,?,now()+interval '1 day',now(),?,?) RETURNING id",Long.class,assessmentId,recipient.getEmail(),state,recipient.getId(),state.equals("ACCEPTED")?recipient.getId():null);}
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService lifecycle;
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignAssignmentService decisions;
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignFileCleanupWorker fileWorker;
    boolean campaignPrepared;
    void prepareCampaignSchema() {
        if(campaignPrepared)return;
        try {
            jdbc.execute("DROP TABLE IF EXISTS campaign_participation_history,campaign_file_cleanup,campaign_review_operations CASCADE");
            jdbc.execute("DROP FUNCTION IF EXISTS protect_campaign_configuration(),validate_campaign_assignment(),validate_campaign_assessment(),protect_campaign_review_history() CASCADE");
            String v72=new String(getClass().getResourceAsStream("/db/migration/V72__organization_campaign_lifecycle.sql").readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);
            String v64=new String(getClass().getResourceAsStream("/db/migration/V64__campaign_assignments.sql").readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);
            jdbc.execute(v64.substring(v64.indexOf("CREATE FUNCTION protect_campaign_configuration()"),v64.indexOf("CREATE FUNCTION validate_campaign_assignment()")));
            jdbc.execute(v72.substring(v72.indexOf("-- STORAGE:")));
            String assessment=v72.substring(v72.indexOf("CREATE OR REPLACE FUNCTION validate_campaign_assessment()"),v72.indexOf("UPDATE assessments SET shared=true"));
            jdbc.execute(assessment);jdbc.execute("CREATE TRIGGER campaign_assessment_identity BEFORE INSERT OR UPDATE ON assessments FOR EACH ROW EXECUTE FUNCTION validate_campaign_assessment()");
            campaignPrepared=true;
        }catch(Exception e){throw new IllegalStateException(e);}
    }
    com.master_thesis.maturity_assessment.campaigns.dto.CampaignDetailResponse newCampaign(User manager,Long... organizations) {
        var r=new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest();r.setName("Organization campaign");r.setMaturityModelId(modelId);r.setEndsAt(Instant.now().plusSeconds(3600));r.setOrganizationIds(List.of(organizations));return campaignService.createCampaign(r,manager);
    }
    long management(long id){return jdbc.queryForObject("SELECT management_revision FROM campaigns WHERE id=?",Long.class,id);}
    com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Revision rev(long id){return new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Revision(management(id));}
    void remove(long c,long p){lifecycle.remove(c,p,externalAdmin,rev(c));}
    void reinvite(long c,long org){campaignService.addTargets(c,new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Targets(null,List.of(org),management(c)),externalAdmin);}
    void completed(long assessment,double score){jdbc.update("UPDATE assessments SET status='COMPLETED',overall_average=?,score_state='computed',overall_maturity_level='Initial' WHERE id=?",score,assessment);}
    @Test void organizationOnlyPayloadsAndClosedTargetsFailOverHttp()throws Exception {
        http.perform(post("/api/v1/campaigns").header("Authorization",bearer(externalAdmin)).contentType("application/json").content("{\"name\":\"Bad\",\"maturityModelId\":"+modelId+",\"endsAt\":\"2099-01-01T00:00:00Z\",\"mode\":\"INDIVIDUAL\",\"participantEmails\":[\"person@example.test\"]}"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("INVALID_CAMPAIGN_TARGETS"));
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());assertEquals("ORGANIZATION",c.getKind().name());assertEquals(1,c.getParticipants().size());
        jdbc.update("UPDATE organizations SET closed_at=now() WHERE id=?",admin.getOrganization().getId());
        deny(400,()->newCampaign(externalAdmin,admin.getOrganization().getId()));
    }
    @Test void removalDeniesAllContentAndFreshRoundRestoresExactWorkAndFencesLeases()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long target=c.getParticipants().getFirst().getId();
        long id=decisions.decide(target,admin,true,1).getAssessmentId();Lease old=shared.acquire(id,p1,first);save(id,p1,first,old,"Retained answer");grant(id,external,"ACCEPTED");
        remove(c.getId(),target);assertEquals(0,campaignService.getCampaignResults(c.getId(),externalAdmin).getRequestedAssignmentCount());
        for(User actor:List.of(admin,first,external))http.perform(get("/api/v1/assessments/"+id).header("Authorization",bearer(actor))).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("CAMPAIGN_PARTICIPATION_INACTIVE"));
        http.perform(get("/api/v1/assessments/"+id+"/logs").header("Authorization",bearer(externalAdmin))).andExpect(status().isForbidden());
        http.perform(put("/api/v1/assessments/"+id+"/evaluation/finish").header("Authorization",bearer(platformActor()))).andExpect(status().isForbidden());
        reinvite(c.getId(),admin.getOrganization().getId());assertEquals(1,campaignService.getCampaignResults(c.getId(),externalAdmin).getRequestedAssignmentCount());assertEquals(0,campaignService.getCampaignResults(c.getId(),externalAdmin).getCompletedAssessmentCount());
        conflict("CAMPAIGN_INVITATION_STALE",()->decisions.decide(target,admin,true,1));deny(403,()->assessmentService.getAssessmentById(id,external));
        assertEquals(id,decisions.decide(target,admin,true,2).getAssessmentId());assertEquals(id,decisions.decide(target,admin,true,2).getAssessmentId());assertEquals(1,assessments.count());
        assertEquals("Retained answer",jdbc.queryForObject("SELECT response #>> '{}' FROM question_evaluations WHERE assessment_id=?",String.class,id));
        deny(409,()->shared.save(id,p1,first,write(p1,old,"Stale"),List.of(),List.of(),List.of()));Lease fresh=shared.acquire(id,p1,first);assertNotEquals(old.token(),fresh.token());
        assertEquals(4,jdbc.queryForObject("SELECT count(*) FROM campaign_participation_history",Integer.class));
    }
    User platformActor(){jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?",externalAdmin.getId());return users.findById(externalAdmin.getId()).orElseThrow();}
    @Test void doubleAcceptanceCreatesOneAssessmentAndOldDecisionsCannotAdvanceRounds()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId();
        var results=race(()->decisions.decide(p,admin,true,1),()->decisions.decide(p,admin,true,1));assertTrue(results.stream().noneMatch(Throwable.class::isInstance));assertEquals(1,assessments.count());assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM campaign_participation_history",Integer.class));
        remove(c.getId(),p);reinvite(c.getId(),admin.getOrganization().getId());conflict("CAMPAIGN_INVITATION_STALE",()->decisions.decide(p,admin,false,1));assertEquals("PENDING",jdbc.queryForObject("SELECT invitation_status FROM campaign_participants WHERE id=?",String.class,p));
    }
    @Test void retainedAcceptanceAfterDeadlineAllowsReadButNewStartsNeedExtension() {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId();long id=decisions.decide(p,admin,true,1).getAssessmentId();remove(c.getId(),p);
        jdbc.execute("ALTER TABLE campaigns DISABLE TRIGGER campaign_fixed_configuration");jdbc.update("UPDATE campaigns SET ends_at=now()-interval '1 hour' WHERE id=?",c.getId());jdbc.execute("ALTER TABLE campaigns ENABLE TRIGGER campaign_fixed_configuration");
        reinvite(c.getId(),admin.getOrganization().getId());assertEquals(id,decisions.decide(p,admin,true,2).getAssessmentId());assertFalse(assessmentService.getAssessmentById(id,first).getPermissions().canEditResponses());
        var extra=organization("New target");User extraAdmin=user(extra,true,"Extra administrator");reinvite(c.getId(),extra.getId());var incoming=decisions.incoming(extraAdmin).getFirst();deny(410,()->decisions.decide(incoming.getId(),extraAdmin,true,1));
        campaignService.extend(c.getId(),new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Deadline(Instant.now().plusSeconds(7200),management(c.getId())),externalAdmin);
        assertNotNull(decisions.decide(incoming.getId(),extraAdmin,true,1).getAssessmentId());
    }
    @Test void oneCohortControlsEveryMetricDimensionAndClosedOrganizationResult() {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId(),externalAdmin.getOrganization().getId());var host=c.getParticipants().stream().filter(p->p.getOrganizationId().equals(admin.getOrganization().getId())).findFirst().orElseThrow();var guest=c.getParticipants().stream().filter(p->!p.getId().equals(host.getId())).findFirst().orElseThrow();
        long included=decisions.decide(host.getId(),admin,true,1).getAssessmentId(),removed=decisions.decide(guest.getId(),externalAdmin,true,1).getAssessmentId();completed(included,0.75);completed(removed,0.1);
        jdbc.update("INSERT INTO dimension_results(assessment_id,dimension_id,dimension_name,dimension_description,average_score,total_questions,total_score,score_state) VALUES(?,'D','Dimension','',0.75,1,1,'computed'),(?,'D','Dimension','',0.1,1,1,'computed')",included,removed);
        remove(c.getId(),guest.getId());jdbc.update("UPDATE organizations SET closed_at=now() WHERE id=?",admin.getOrganization().getId());
        var r=campaignService.getCampaignResults(c.getId(),externalAdmin);assertEquals(1,r.getRequestedAssignmentCount());assertEquals(1,r.getCompletedAssessmentCount());assertEquals(0.75,r.getOverallAverage());assertEquals(0.75,r.getDimensions().getFirst().getAverageScore());assertEquals(1,r.getDimensions().getFirst().getResponseCount());assertTrue(r.getParticipants().getFirst().isOrganizationClosed());
        assertEquals(1,campaignService.getCampaignsCreatedBy(externalAdmin).getFirst().getCompletedParticipantCount());reinvite(c.getId(),externalAdmin.getOrganization().getId());r=campaignService.getCampaignResults(c.getId(),externalAdmin);assertEquals(2,r.getRequestedAssignmentCount());assertEquals(1,r.getCompletedAssessmentCount());assertEquals(0.75,r.getDimensions().getFirst().getAverageScore());
    }
    @Test void finalizationRequiresReviewedDispositionsRechecksSaveAndFreezesAllWriters()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId(),id=decisions.decide(p,admin,true,1).getAssessmentId();Lease lease=shared.acquire(id,p1,first);
        var preview=lifecycle.preview(c.getId(),externalAdmin,false);var empty=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(preview.revision(),preview.impactDigest(),Map.of(),UUID.randomUUID());deny(400,()->lifecycle.finalizeCampaign(c.getId(),externalAdmin,empty));
        save(id,p1,first,lease,"Saved after review");var stale=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(preview.revision(),preview.impactDigest(),Map.of(p,"INCOMPLETE"),UUID.randomUUID());conflict("CAMPAIGN_STALE",()->lifecycle.finalizeCampaign(c.getId(),externalAdmin,stale));
        preview=lifecycle.preview(c.getId(),externalAdmin,false);var request=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(preview.revision(),preview.impactDigest(),Map.of(p,"INCOMPLETE"),UUID.randomUUID());var outcome=lifecycle.finalizeCampaign(c.getId(),externalAdmin,request);assertEquals(outcome,lifecycle.finalizeCampaign(c.getId(),externalAdmin,request));
        conflict("CAMPAIGN_FINALIZED",()->shared.acquire(id,p1,first));conflict("CAMPAIGN_FINALIZED",()->remove(c.getId(),p));conflict("CAMPAIGN_FINALIZED",()->reinvite(c.getId(),admin.getOrganization().getId()));conflict("CAMPAIGN_FINALIZED",()->campaignService.extend(c.getId(),new com.master_thesis.maturity_assessment.campaigns.services.CampaignService.Deadline(Instant.now().plusSeconds(9999),management(c.getId())),externalAdmin));
        assertEquals("DRAFT",jdbc.queryForObject("SELECT status FROM assessments WHERE id=?",String.class,id));assertTrue(campaignService.getCampaignResults(c.getId(),externalAdmin).isFrozenMetrics());assertNull(jdbc.queryForObject("SELECT token FROM assessment_practice_sessions WHERE assessment_id=?",String.class,id));
        http.perform(put("/api/v1/assessments/"+id+"/evaluation/finish").header("Authorization",bearer(platformActor()))).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("CAMPAIGN_FINALIZED"));
    }
    @Test void reviewedCleanupRetainsIncludedBlockedSharedFilesAndImmutableFinalReport()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId(),externalAdmin.getOrganization().getId());long hp=c.getParticipants().stream().filter(p->p.getOrganizationId().equals(admin.getOrganization().getId())).findFirst().orElseThrow().getId(),gp=c.getParticipants().stream().filter(p->p.getId()!=hp).findFirst().orElseThrow().getId();
        long included=decisions.decide(hp,admin,true,1).getAssessmentId(),excluded=decisions.decide(gp,externalAdmin,true,1).getAssessmentId();completed(included,0.8);remove(c.getId(),gp);
        var review=lifecycle.preview(c.getId(),externalAdmin,false);lifecycle.finalizeCampaign(c.getId(),externalAdmin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(review.revision(),review.impactDigest(),Map.of(),UUID.randomUUID()));
        var before=json.valueToTree(campaignService.getCampaignResults(c.getId(),externalAdmin));
        jdbc.update("UPDATE assessments SET status='CHANGES_REQUESTED' WHERE id=?",excluded);var blocked=lifecycle.preview(c.getId(),externalAdmin,true);assertEquals(List.of("UNRESOLVED_REVIEW"),blocked.targets().getFirst().blockers());
        jdbc.update("UPDATE assessments SET status='DRAFT' WHERE id=?",excluded);var preview=lifecycle.preview(c.getId(),externalAdmin,true);assertEquals(excluded,preview.targets().getFirst().assessmentId());var request=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Cleanup(preview.previewId(),preview.impactDigest(),UUID.randomUUID());var outcome=lifecycle.cleanup(c.getId(),externalAdmin,request);assertEquals(1,outcome.assessmentCount());assertEquals(outcome,lifecycle.cleanup(c.getId(),externalAdmin,request));assertFalse(assessments.existsById(excluded));assertTrue(assessments.existsById(included));assertEquals(before,json.valueToTree(campaignService.getCampaignResults(c.getId(),externalAdmin)));assertNotNull(jdbc.queryForObject("SELECT cleaned_at FROM campaign_participants WHERE id=?",java.sql.Timestamp.class,gp));
    }
    @Test void finalManagerDeletionPreservesFrozenSummaryAndSuccessorAccess() {
        first.setRole(UserRole.CURATOR); first=users.saveAndFlush(first);
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long id=decisions.decide(c.getParticipants().getFirst().getId(),admin,true,1).getAssessmentId();completed(id,0.9);var review=lifecycle.preview(c.getId(),externalAdmin,false);lifecycle.finalizeCampaign(c.getId(),externalAdmin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(review.revision(),review.impactDigest(),Map.of(),UUID.randomUUID()));
        var original=campaignService.getCampaignResults(c.getId(),externalAdmin);jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?",admin.getId());var preview=deletion.preview(externalAdmin.getId(),admin.getId());var request=new com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Delete(preview.previewId(),preview.impactDigest(),true,List.of(new com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Replacement(c.getId(),first.getId())),UUID.randomUUID());deletion.delete(externalAdmin.getId(),admin.getId(),request);assertEquals(original,campaignService.getCampaignResults(c.getId(),first));
    }
    @Test void removalAndSaveSerializeWithoutContentOrLeaseEscape()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId(),id=decisions.decide(p,admin,true,1).getAssessmentId();var lease=shared.acquire(id,p1,first);
        var outcomes=race(()->{remove(c.getId(),p);return "removed";},()->save(id,p1,first,lease,"Racing save"));
        assertEquals(1,outcomes.stream().filter("removed"::equals).count());deny(403,()->assessmentService.getAssessmentById(id,first));assertNull(jdbc.queryForObject("SELECT token FROM assessment_practice_sessions WHERE assessment_id=?",String.class,id));
        assertEquals(0,campaignService.getCampaignResults(c.getId(),externalAdmin).getParticipantCount());
    }
    @Test void finalizationAndSaveOrRosterChangeCannotCommitAgainstAnOldReview()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId(),id=decisions.decide(p,admin,true,1).getAssessmentId();var lease=shared.acquire(id,p1,first);var preview=lifecycle.preview(c.getId(),externalAdmin,false);
        var request=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(preview.revision(),preview.impactDigest(),Map.of(p,"INCOMPLETE"),UUID.randomUUID());
        var outcomes=race(()->lifecycle.finalizeCampaign(c.getId(),externalAdmin,request),()->save(id,p1,first,lease,"Concurrent save"));
        assertEquals(1,outcomes.stream().filter(Throwable.class::isInstance).count());
        if(jdbc.queryForObject("SELECT finalized_at IS NOT NULL FROM campaigns WHERE id=?",Boolean.class,c.getId()))conflict("CAMPAIGN_FINALIZED",()->shared.acquire(id,p1,first));
        else {var current=lifecycle.preview(c.getId(),externalAdmin,false);var retry=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(current.revision(),current.impactDigest(),Map.of(p,"INCOMPLETE"),UUID.randomUUID());var roster=race(()->lifecycle.finalizeCampaign(c.getId(),externalAdmin,retry),()->{remove(c.getId(),p);return "removed";});assertEquals(1,roster.stream().filter(Throwable.class::isInstance).count());}
    }
    @Test void cleanupBlocksSharedFilesAndUnresolvedReferencesAndRetriesPhysicalRemoval()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId(),id=decisions.decide(p,admin,true,1).getAssessmentId();var lease=shared.acquire(id,p1,first);save(id,p1,first,lease,"Excluded content");remove(c.getId(),p);
        var review=lifecycle.preview(c.getId(),externalAdmin,false);lifecycle.finalizeCampaign(c.getId(),externalAdmin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(review.revision(),review.impactDigest(),Map.of(),UUID.randomUUID()));
        long other=create();assign(other,first);var otherLease=shared.acquire(other,p1,first);save(other,p1,first,otherLease,"Unrelated content");
        String path="campaign-cleanup-"+UUID.randomUUID()+"/evidence.pdf";var disk=java.nio.file.Path.of("/tmp/shared-assessment-test-evidence",path);java.nio.file.Files.createDirectories(disk.getParent());java.nio.file.Files.writeString(disk,"Retained bytes");
        jdbc.update("UPDATE evidence SET file_path=? WHERE assessment_id IN (?,?)",path,id,other);var blocked=lifecycle.preview(c.getId(),externalAdmin,true);assertTrue(blocked.targets().getFirst().blockers().contains("RETAINED_FILE_REFERENCE"));
        jdbc.execute("CREATE TABLE retained_reference(id bigint PRIMARY KEY,assessment_id bigint REFERENCES assessments(id))");jdbc.update("INSERT INTO retained_reference VALUES(1,?)",id);jdbc.update("UPDATE evidence SET file_path=NULL WHERE assessment_id=?",other);blocked=lifecycle.preview(c.getId(),externalAdmin,true);assertTrue(blocked.targets().getFirst().blockers().contains("RETAINED_REFERENCE:retained_reference"));jdbc.execute("DROP TABLE retained_reference");
        var eligible=lifecycle.preview(c.getId(),externalAdmin,true);var request=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Cleanup(eligible.previewId(),eligible.impactDigest(),UUID.randomUUID());var outcome=lifecycle.cleanup(c.getId(),externalAdmin,request);assertEquals(1,outcome.fileCount());assertTrue(java.nio.file.Files.exists(disk));assertEquals("PENDING",jdbc.queryForObject("SELECT status FROM campaign_file_cleanup",String.class));
        // Force one filesystem failure and prove the durable queue retries without reprovisioning/deleting other work.
        java.nio.file.Files.delete(disk);java.nio.file.Files.createDirectory(disk);var blocker=disk.resolve("child");java.nio.file.Files.writeString(blocker,"block");fileWorker.run();assertEquals("FAILED",jdbc.queryForObject("SELECT status FROM campaign_file_cleanup",String.class));java.nio.file.Files.delete(blocker);java.nio.file.Files.delete(disk);java.nio.file.Files.writeString(disk,"Retry bytes");fileWorker.run();assertEquals("COMPLETED",jdbc.queryForObject("SELECT status FROM campaign_file_cleanup",String.class));assertFalse(java.nio.file.Files.exists(disk));assertTrue(assessments.existsById(other));assertNotNull(campaignService.getCampaign(c.getId(),externalAdmin).getParticipants().getFirst().getCleanedAt());java.nio.file.Files.delete(disk.getParent());
    }
    @Test void finalizationAndReviewerSaveSerializeAgainstTheSameReviewDigest()throws Exception {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId(),id=decisions.decide(p,admin,true,1).getAssessmentId();var lease=shared.acquire(id,p1,first);save(id,p1,first,lease,"Review this answer");jdbc.update("UPDATE assessments SET status='PENDING_REVIEW' WHERE id=?",id);
        var reviewer=platformActor();var preview=lifecycle.preview(c.getId(),externalAdmin,false);var request=new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(preview.revision(),preview.impactDigest(),Map.of(p,"UNAVAILABLE"),UUID.randomUUID());
        var evaluation=new ManualEvaluationRequest();var item=new QuestionEvaluationRequest();item.setQuestionId(q1);item.setManualScore(1.0);item.setValidationStatus("ACCEPTED");evaluation.setQuestionEvaluations(Map.of(key(p1),item));
        var outcomes=race(()->lifecycle.finalizeCampaign(c.getId(),externalAdmin,request),()->assessmentService.saveEvaluationProgress(id,evaluation,reviewer));assertEquals(1,outcomes.stream().filter(Throwable.class::isInstance).count());
        if(jdbc.queryForObject("SELECT finalized_at IS NOT NULL FROM campaigns WHERE id=?",Boolean.class,c.getId()))conflict("CAMPAIGN_FINALIZED",()->assessmentService.finishEvaluation(id,new ManualEvaluationRequest(),reviewer));
        else conflict("CAMPAIGN_STALE",()->lifecycle.finalizeCampaign(c.getId(),externalAdmin,request));
    }
    @Test void allAggregateScopesAgreeForMixedParticipationLifecycleAndScoreDispositions() {
        List<User> administrators=new ArrayList<>(List.of(admin,externalAdmin));for(int n=3;n<=8;n++)administrators.add(user(organization("Target "+n),true,"Administrator "+n));
        var c=newCampaign(externalAdmin,administrators.stream().map(u->u.getOrganization().getId()).toArray(Long[]::new));var rows=c.getParticipants();
        List<Long> assessmentIds=new ArrayList<>();
        for(int n=0;n<6;n++){
            User host=administrators.get(n);long target=rows.stream().filter(p->p.getOrganizationId().equals(host.getOrganization().getId())).findFirst().orElseThrow().getId();long id=decisions.decide(target,host,true,1).getAssessmentId();assessmentIds.add(id);completed(id,n==0?0.8:n==4?0.1:0.2);
            String state=n==1?"withheld":n==2?"unavailable":"computed";jdbc.update("UPDATE assessments SET score_state=? WHERE id=?",state,id);
            jdbc.update("INSERT INTO dimension_results(assessment_id,dimension_id,dimension_name,dimension_description,average_score,total_questions,total_score,score_state) VALUES(?,'D','Dimension','',?,1,1,?)",id,n==0?0.8:0.1,state);
            if(n==3)jdbc.update("UPDATE assessments SET status='CHANGES_REQUESTED' WHERE id=?",id);
            if(n>=4)remove(c.getId(),target);
            if(n==5)reinvite(c.getId(),host.getOrganization().getId());
        }
        var declined=rows.stream().filter(p->p.getOrganizationId().equals(administrators.get(7).getOrganization().getId())).findFirst().orElseThrow();decisions.decide(declined.getId(),administrators.get(7),false,1);
        jdbc.update("UPDATE organizations SET closed_at=now() WHERE id=?",admin.getOrganization().getId());var r=campaignService.getCampaignResults(c.getId(),externalAdmin);
        assertEquals(7,r.getRequestedAssignmentCount());assertEquals(3,r.getCompletedAssessmentCount());assertEquals(3,r.getSubmittedAssessmentCount());assertEquals(1,r.getReturnedAssessmentCount());assertEquals(1,r.getIncludedResultCount());assertEquals(1,r.getWithheldResultCount());assertEquals(1,r.getUnavailableResultCount());assertEquals(0.8,r.getOverallAverage());assertEquals(3,r.getParticipants().size());
        var dimension=r.getDimensions().getFirst();assertEquals(0.8,dimension.getAverageScore());assertEquals(1,dimension.getResponseCount());assertEquals(1,dimension.getWithheldResultCount());assertEquals(1,dimension.getUnavailableResultCount());assertEquals(7,campaignService.getCampaignsCreatedBy(externalAdmin).getFirst().getParticipantCount());assertEquals(3,campaignService.getCampaignsCreatedBy(externalAdmin).getFirst().getCompletedParticipantCount());
        assertEquals(7,campaignService.getCampaignsCreatedBy(externalAdmin).getFirst().getStageCounts().values().stream().mapToLong(Long::longValue).sum());
    }
    @Autowired com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService campaignProfiles;
    @Test void campaignProfileChangesCannotRewriteRemovedOrReacceptancePendingWork() {
        var c=newCampaign(externalAdmin,admin.getOrganization().getId());long p=c.getParticipants().getFirst().getId(),id=decisions.decide(p,admin,true,1).getAssessmentId();assertNull(assessmentService.getAssessmentById(id,admin).getTargetProfile());remove(c.getId(),p);
        var profile=new com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.TargetProfile("custom","New campaign target",null,List.of(),null);
        campaignProfiles.update(c.getId(),externalAdmin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update(0,new com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection(null,profile),management(c.getId())));
        assertEquals("New campaign target",campaignService.getCampaign(c.getId(),externalAdmin).getTargetProfile().name());assertNull(jdbc.queryForObject("SELECT target_profile FROM assessments WHERE id=?",String.class,id));
        reinvite(c.getId(),admin.getOrganization().getId());assertEquals(id,decisions.decide(p,admin,true,2).getAssessmentId());assertNull(assessmentService.getAssessmentById(id,admin).getTargetProfile());
    }
    List<Object> race(Callable<?> a,Callable<?> b)throws Exception {var pool=Executors.newFixedThreadPool(2);var go=new CountDownLatch(1);try{var x=pool.submit(()->{go.await();try{return a.call();}catch(Throwable e){return e;}});var y=pool.submit(()->{go.await();try{return b.call();}catch(Throwable e){return e;}});go.countDown();return List.of(x.get(15,TimeUnit.SECONDS),y.get(15,TimeUnit.SECONDS));}finally{pool.shutdownNow();}}
    @Test void membersDiscoverSeveralCampaignsAndOnlyExplicitlyPublishedAggregatesArePublic() throws Exception {
        var firstCampaign=newCampaign(externalAdmin,admin.getOrganization().getId());
        var secondCampaign=newCampaign(externalAdmin,admin.getOrganization().getId());
        long firstAssignment=firstCampaign.getParticipants().getFirst().getId();
        long secondAssignment=secondCampaign.getParticipants().getFirst().getId();
        long assessment=decisions.decide(firstAssignment,admin,true,1).getAssessmentId();
        decisions.decide(secondAssignment,admin,true,1);
        assertEquals(2,organizationCampaigns.list(first).size());
        assertTrue(organizationCampaigns.list(external).isEmpty());
        assertEquals(assessment,organizationCampaigns.detail(firstCampaign.getId(),firstAssignment,first).assessmentId());
        http.perform(get("/api/v1/organizations/me/campaigns/"+firstCampaign.getId()).param("assignmentId",String.valueOf(secondAssignment)).header("Authorization",bearer(first))).andExpect(status().isNotFound());
        http.perform(get("/api/v1/campaigns").header("Authorization",bearer(first))).andExpect(status().isUnauthorized());
        http.perform(get("/api/v1/public/campaign-reports/"+firstCampaign.getId())).andExpect(status().isNotFound());
        completed(assessment,0.8);
        var review=lifecycle.preview(firstCampaign.getId(),externalAdmin,false);
        lifecycle.finalizeCampaign(firstCampaign.getId(),externalAdmin,new com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize(review.revision(),review.impactDigest(),Map.of(),UUID.randomUUID()));
        assertEquals("COMPLETED",organizationCampaigns.detail(firstCampaign.getId(),firstAssignment,first).status());
        assertNull(organizationCampaigns.detail(firstCampaign.getId(),firstAssignment,first).reportPublishedAt());
        var report=publications.publish(firstCampaign.getId(),externalAdmin,management(firstCampaign.getId()));
        assertNotNull(report.publishedAt());
        assertEquals(report,publications.publicReport(firstCampaign.getId()));
        assertNotNull(organizationCampaigns.detail(firstCampaign.getId(),firstAssignment,first).reportPublishedAt());
        http.perform(get("/api/v1/public/campaign-reports/"+firstCampaign.getId())).andExpect(status().isOk()).andExpect(jsonPath("$.overallAverage").value(0.8)).andExpect(jsonPath("$.participants").doesNotExist()).andExpect(jsonPath("$.assessmentId").doesNotExist());
    }

}
