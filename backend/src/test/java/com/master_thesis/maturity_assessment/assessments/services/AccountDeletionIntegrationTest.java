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
class AccountDeletionIntegrationTest {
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
        org.mockito.Mockito.when(accountDeletionClock.instant()).thenAnswer(call->Instant.now());
        prepareDeletionSchema();
        jdbc.execute("TRUNCATE account_deletion_operations CASCADE");
        jdbc.execute("TRUNCATE organizations, users, maturity_models, assessment_logs, platform_operation_records RESTART IDENTITY CASCADE");
        jdbc.execute("CREATE UNIQUE INDEX IF NOT EXISTS assessments_direct_org_name ON assessments(assessed_organization_id,lower(btrim(name))) WHERE campaign_id IS NULL");
        Organization host = organization("Host"), guest = organization("Guest");
        admin = user(host, true, "Host administrator"); first = user(host, false, "First contributor");
        second = user(host, false, "Second contributor"); reader = user(host, false, "Reader");
        external = user(guest, false, "Guest contributor"); externalAdmin = user(guest, true, "Guest administrator");
        external.setRole(UserRole.CURATOR); external=users.saveAndFlush(external);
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
    @Test void contributorDeletionRetainsContentAttributionAndHistoricalIdentity()throws Exception{
        Long id=create();assign(id,first);Lease lease=shared.acquire(id,p1,first);save(id,p1,first,lease,"Original answer");
        var retainedFile=java.nio.file.Files.createTempFile("retained-account-evidence-",".pdf");
        java.nio.file.Files.writeString(retainedFile,"Original evidence bytes");
        jdbc.update("UPDATE evidence SET file_path=? WHERE assessment_id=?",retainedFile.toString(),id);
        jdbc.update("UPDATE maturity_models SET created_by_user_id=?,creator_user_id_snapshot=?,creator_name_snapshot=? WHERE id=?",first.getId(),first.getId(),first.getName(),modelId);
        var oldRefresh=refresh.createRefreshToken(first);var oldInvite=membership.invite(admin,first.getEmail());
        long grant=grant(id,first,"ACCEPTED"),orgGrant=jdbc.queryForObject("INSERT INTO assessment_collaboration_grants(assessment_id,organization_id,status,expires_at,created_at,accepted_by) VALUES(?,?,'ACCEPTED',now()+interval '1 day',now(),?) RETURNING id",Long.class,id,external.getOrganization().getId(),first.getId());
        long c=campaign(first,id,first);var p=preview(first);assertFalse(p.closesOrganization());assertEquals(1,p.campaignsRequiringReplacement().size());
        var r=request(p,false,c,external.getId());var outcome=deletion.delete(first.getId(),externalAdmin.getId(),r);
        assertEquals(1,outcome.deletedAccountCount());assertFalse(users.existsById(first.getId()));assertEquals(outcome,deletion.delete(first.getId(),externalAdmin.getId(),r));
        conflict("OPERATION_KEY_CONFLICT",()->deletion.delete(second.getId(),externalAdmin.getId(),r));
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM refresh_tokens",Integer.class));
        assertEquals("REVOKED",jdbc.queryForObject("SELECT status FROM organization_invitations WHERE id=?",String.class,oldInvite.id()));
        assertEquals(first.getId(),jdbc.queryForObject("SELECT recipient_user_id FROM organization_invitations WHERE id=?",Long.class,oldInvite.id()));
        assertEquals(1,assessments.count());assertEquals(1,evidence.count());assertEquals(1,contributions.count(id));
        assertEquals("Original evidence bytes",java.nio.file.Files.readString(retainedFile));java.nio.file.Files.delete(retainedFile);
        assertEquals(first.getId(),jdbc.queryForObject("SELECT uploader_user_id_snapshot FROM evidence WHERE assessment_id=?",Long.class,id));assertNull(jdbc.queryForObject("SELECT uploaded_by_user_id FROM evidence WHERE assessment_id=?",Long.class,id));
        assertEquals("Original answer",jdbc.queryForObject("SELECT response #>> '{}' FROM question_evaluations WHERE assessment_id=?",String.class,id));
        assertEquals("REVOKED",jdbc.queryForObject("SELECT status FROM assessment_collaboration_grants WHERE id=?",String.class,grant));assertEquals("ACCEPTED",jdbc.queryForObject("SELECT status FROM assessment_collaboration_grants WHERE id=?",String.class,orgGrant));
        assertEquals(first.getId(),jdbc.queryForObject("SELECT accepted_by FROM assessment_collaboration_grants WHERE id=?",Long.class,grant));
        assertEquals(first.getId(),jdbc.queryForObject("SELECT original_creator_user_id_snapshot FROM campaigns WHERE id=?",Long.class,c));assertEquals(external.getId(),jdbc.queryForObject("SELECT created_by_user_id FROM campaigns WHERE id=?",Long.class,c));
        assertEquals(first.getId(),jdbc.queryForObject("SELECT acceptor_user_id_snapshot FROM campaign_participants WHERE campaign_id=?",Long.class,c));assertNull(jdbc.queryForObject("SELECT user_id FROM campaign_participants WHERE campaign_id=?",Long.class,c));
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM assessment_practice_sessions WHERE editor_id IS NOT NULL",Integer.class));assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM campaign_manager_changes",Integer.class));
        User fresh=user(admin.getOrganization(),false,"New identity");jdbc.update("UPDATE users SET email=? WHERE id=?",first.getEmail(),fresh.getId());assertNotEquals(first.getId(),fresh.getId());
        http.perform(get("/api/v1/user/me").header("Authorization",bearer(first))).andExpect(status().isUnauthorized());deny(403,()->shared.acquire(id,p1,fresh));
    }
    @Test void closureDeletesEveryApprovalStateRetainsIncludedResultsAndInvokesHook(){
        Long id=create();long c=campaign(external,id,first);jdbc.update("UPDATE assessments SET status='COMPLETED',overall_average=0.75,score_state='computed' WHERE id=?",id);
        jdbc.update("UPDATE users SET approval_status='PENDING' WHERE id=?",second.getId());jdbc.update("UPDATE users SET approval_status='REJECTED',rejected_at=now(),rejected_by_user_id=? WHERE id=?",externalAdmin.getId(),reader.getId());
        var p=preview(admin);assertTrue(p.closesOrganization());assertEquals(4,p.accountsToDelete().size());assertEquals(1,p.retained().campaignResults());
        conflict("ORGANIZATION_CLOSURE_CONFIRMATION_REQUIRED",()->deletion.delete(admin.getId(),externalAdmin.getId(),request(p,false,null,null)));
        var out=deletion.delete(admin.getId(),externalAdmin.getId(),request(p,true,null,null));assertEquals(4,out.deletedAccountCount());assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM users WHERE organization_id=?",Integer.class,admin.getOrganization().getId()));
        assertTrue(jdbc.queryForObject("SELECT closed_at IS NOT NULL FROM organizations WHERE id=?",Boolean.class,admin.getOrganization().getId()));assertEquals("COMPLETED",jdbc.queryForObject("SELECT status FROM assessments WHERE id=?",String.class,id));
        assertEquals("ACCEPTED",jdbc.queryForObject("SELECT invitation_status FROM campaign_participants WHERE campaign_id=?",String.class,c));var results=campaignService.getCampaignResults(c,external);assertEquals(1,results.getIncludedResultCount());assertTrue(results.getParticipants().getFirst().isOrganizationClosed());
        deny(403,()->assessmentService.getAssessmentById(id,external));org.mockito.Mockito.verify(closureHook).closeOrganization(org.mockito.ArgumentMatchers.eq(admin.getOrganization().getId()),org.mockito.ArgumentMatchers.anySet(),org.mockito.ArgumentMatchers.eq(out.operationId()));
        for(var a:p.accountsToDelete())assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM users WHERE email=?",Integer.class,a.email()));
    }
    @Test void multipleAdministratorsDoNotCloseAndSelfSweepIsBlocked(){
        jdbc.update("UPDATE users SET organization_administrator=true WHERE id=?",second.getId());var p=preview(admin);assertFalse(p.closesOrganization());deletion.delete(admin.getId(),externalAdmin.getId(),request(p,false,null,null));
        assertFalse(jdbc.queryForObject("SELECT closed_at IS NOT NULL FROM organizations WHERE id=?",Boolean.class,second.getOrganization().getId()));jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?",reader.getId());
        var self=deletion.preview(second.getId(),reader.getId());assertFalse(self.blockers().isEmpty());conflict("DELETION_SELF_FORBIDDEN",()->deletion.delete(second.getId(),reader.getId(),request(self,true,null,null)));
    }
    @Test void replacementsMustBeCurrentEligibleAndOutsideSweep(){
        long c=campaign(admin,null,admin);var p=preview(admin);conflict("DELETION_REPLACEMENT_INVALID",()->deletion.delete(admin.getId(),externalAdmin.getId(),request(p,true,c,first.getId())));
        jdbc.update("UPDATE users SET password_change_required=true WHERE id=?",external.getId());conflict("DELETION_REPLACEMENT_INVALID",()->deletion.delete(admin.getId(),externalAdmin.getId(),request(p,true,c,external.getId())));conflict("DELETION_REPLACEMENT_INVALID",()->deletion.delete(admin.getId(),externalAdmin.getId(),request(p,true,null,null)));
        assertTrue(users.existsById(admin.getId()));assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM campaign_manager_changes",Integer.class));
    }
    @Test void staleMembershipCampaignAndSaveChangeNothing()throws Exception{
        Long id=create();var member=preview(first);user(admin.getOrganization(),false,"New member");conflict("DELETION_PREVIEW_STALE",()->deletion.delete(first.getId(),externalAdmin.getId(),request(member,false,null,null)));
        long c=campaign(first,null,first);var managed=preview(first);jdbc.update("UPDATE campaigns SET name='Changed after preview' WHERE id=?",c);conflict("DELETION_PREVIEW_STALE",()->deletion.delete(first.getId(),externalAdmin.getId(),request(managed,false,c,external.getId())));
        assign(id,first);var saved=preview(first);Lease lease=shared.acquire(id,p1,first);save(id,p1,first,lease,"Late save");conflict("DELETION_PREVIEW_STALE",()->deletion.delete(first.getId(),externalAdmin.getId(),request(saved,false,c,external.getId())));
    }
    @Test void closureFailureRollsBackManagersAccountsAndOperation(){
        long c=campaign(admin,null,admin);var p=preview(admin);var request=request(p,true,c,external.getId());org.mockito.Mockito.doThrow(new IllegalStateException("Injected rollback")).when(closureHook).closeOrganization(org.mockito.ArgumentMatchers.anyLong(),org.mockito.ArgumentMatchers.anySet(),org.mockito.ArgumentMatchers.any());
        assertThrows(IllegalStateException.class,()->deletion.delete(admin.getId(),externalAdmin.getId(),request));assertTrue(users.existsById(admin.getId()));assertEquals(admin.getId(),jdbc.queryForObject("SELECT created_by_user_id FROM campaigns WHERE id=?",Long.class,c));assertEquals("PREVIEW",jdbc.queryForObject("SELECT status FROM account_deletion_operations WHERE id=?",String.class,p.previewId()));assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM campaign_manager_changes",Integer.class));
        org.mockito.Mockito.reset(closureHook);assertTrue(deletion.delete(admin.getId(),externalAdmin.getId(),request).organizationClosed());
    }
    @Test void currentPlatformAuthorityAndReviewedRoutesAreRequired()throws Exception{
        deny(403,()->deletion.preview(first.getId(),admin.getId()));platform();http.perform(post("/api/v1/admin/users/"+first.getId()+"/deletion-preview").header("Authorization",bearer(externalAdmin))).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
        http.perform(delete("/api/v1/admin/users/"+second.getId()).header("Authorization",bearer(externalAdmin))).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("DELETION_PREVIEW_REQUIRED"));
        http.perform(post("/api/v1/admin/users/"+second.getId()+"/deletion-preview").header("Authorization",bearer(admin))).andExpect(status().isUnauthorized());http.perform(post("/api/v1/admin/users/"+second.getId()+"/delete").header("Authorization",bearer(externalAdmin)).contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        var p=preview(second);jdbc.update("UPDATE users SET role='USER' WHERE id=?",externalAdmin.getId());deny(403,()->deletion.delete(second.getId(),externalAdmin.getId(),request(p,false,null,null)));
    }
    @Test void simultaneousDeletesAndRepeatedKeyAreAtomic()throws Exception{
        var p=preview(first);var request=request(p,false,null,null);var out=race(()->deletion.delete(first.getId(),externalAdmin.getId(),request),()->deletion.delete(first.getId(),externalAdmin.getId(),request));assertEquals(out.getFirst(),out.getLast());assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM account_deletion_operations WHERE status='COMPLETED'",Integer.class));
        var a=preview(second);var b=preview(reader);out=race(()->deletion.delete(second.getId(),externalAdmin.getId(),request(a,false,null,null)),()->deletion.delete(reader.getId(),externalAdmin.getId(),request(b,false,null,null)));assertEquals(1,out.stream().filter(ResponseStatusException.class::isInstance).count());
    }
    @Test void saveWaitsForDeletionBarrierAndStalePrincipalCannotSave()throws Exception{
        Long id=create();assign(id,first);Lease lease=shared.acquire(id,p1,first);var p=preview(first);var started=new CountDownLatch(1);var release=new CountDownLatch(1);var pool=Executors.newFixedThreadPool(2);
        try{
            var deleting=pool.submit(()->new TransactionTemplate(transactions).execute(status->{identities.rejection();started.countDown();try{release.await(10,TimeUnit.SECONDS);}catch(InterruptedException e){throw new RuntimeException(e);}return deletion.delete(first.getId(),externalAdmin.getId(),request(p,false,null,null));}));assertTrue(started.await(5,TimeUnit.SECONDS));
            var saving=pool.submit(()->{try{return save(id,p1,first,lease,"Stale principal");}catch(Exception e){return e;}});assertThrows(TimeoutException.class,()->saving.get(200,TimeUnit.MILLISECONDS));release.countDown();assertNotNull(deleting.get(10,TimeUnit.SECONDS));assertInstanceOf(ResponseStatusException.class,saving.get(10,TimeUnit.SECONDS));assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM question_evaluations",Integer.class));
        }finally{release.countDown();pool.shutdownNow();}
    }
    @Test void queuedInvitationsCannotFollowDeletedEmailOrClosedHost(){
        Long id=create();long grant=grant(id,first,"PENDING");var p=preview(first);deletion.delete(first.getId(),externalAdmin.getId(),request(p,false,null,null));var sent=new java.util.concurrent.atomic.AtomicInteger();delivery.deliverInvitation("collaboration",grant,first.getId(),first.getEmail(),sent::incrementAndGet);assertEquals(0,sent.get());
        User fresh=user(admin.getOrganization(),false,"New identity");jdbc.update("UPDATE users SET email=? WHERE id=?",first.getEmail(),fresh.getId());delivery.deliverInvitation("collaboration",grant,first.getId(),first.getEmail(),sent::incrementAndGet);assertEquals(0,sent.get());
        long current=grant(id,fresh,"PENDING");delivery.deliverInvitation("collaboration",current,fresh.getId(),first.getEmail(),sent::incrementAndGet);assertEquals(1,sent.get());var close=preview(admin);deletion.delete(admin.getId(),externalAdmin.getId(),request(close,true,null,null));delivery.deliverInvitation("collaboration",current,fresh.getId(),first.getEmail(),sent::incrementAndGet);assertEquals(1,sent.get());
    }
    @Test void expiredAndActorBoundPreviewsNeverExecute() {
        var p=preview(first);jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?",external.getId());
        conflict("DELETION_PREVIEW_STALE",()->deletion.delete(first.getId(),external.getId(),request(p,false,null,null)));
        org.mockito.Mockito.when(accountDeletionClock.instant()).thenReturn(p.expiresAt().plusSeconds(1));
        conflict("DELETION_PREVIEW_STALE",()->deletion.delete(first.getId(),externalAdmin.getId(),request(p,false,null,null)));
        assertTrue(users.existsById(first.getId()));
    }
    @Test void registrationAfterDeletionGetsFreshIdentityAndNoOldInvitations()throws Exception {
        Long id=create();long grant=grant(id,first,"ACCEPTED");var p=preview(first);
        var result=afterLockedDeletion(first,request(p,false,null,null),()->membership.register(new com.master_thesis.maturity_assessment.organizations.RegistrationRequest(first.getEmail(),"a-secure-password","Fresh account",null,external.getOrganization().getId(),null,null)));
        assertInstanceOf(User.class,result);User fresh=(User)result;assertNotEquals(first.getId(),fresh.getId());assertEquals(UserApprovalStatus.PENDING,fresh.getApprovalStatus());assertEquals(OrganizationAccess.REQUESTED,fresh.getOrganizationAccess());
        assertEquals(first.getId(),jdbc.queryForObject("SELECT accepted_by FROM assessment_collaboration_grants WHERE id=?",Long.class,grant));
        deny(403,()->assessmentService.getAssessmentById(id,fresh));
    }
    @Test void closurePreventsLateInvitationsMembershipChangesAndRegistration()throws Exception {
        var p=preview(admin);
        var result=afterLockedDeletion(admin,request(p,true,null,null),()->membership.invite(admin,"late@example.test"));assertInstanceOf(com.master_thesis.maturity_assessment.config.ResourceNotFoundException.class,result);
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM organization_invitations",Integer.class));
        assertThrows(com.master_thesis.maturity_assessment.config.ResourceNotFoundException.class,()->membership.register(new com.master_thesis.maturity_assessment.organizations.RegistrationRequest("late@example.test","a-secure-password","Late account",null,admin.getOrganization().getId(),null,null)));
    }
    @Test void lastAdministratorRevokeStaysBlockedAndConcurrentDeletionWinsAtomically()throws Exception {
        conflict("ORGANIZATION_LAST_ADMINISTRATOR",()->membership.changeMember(admin,admin.getId(),new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED,null,null)));
        var p=preview(admin);var result=afterLockedDeletion(admin,request(p,true,null,null),()->membership.changeMember(admin,admin.getId(),new OrganizationContracts.MemberChange(null,false,null)));assertInstanceOf(com.master_thesis.maturity_assessment.config.ResourceNotFoundException.class,result);
    }
    Object afterLockedDeletion(User target,com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Delete request,Callable<?> writer)throws Exception {
        var acquired=new CountDownLatch(1);var release=new CountDownLatch(1);var pool=Executors.newFixedThreadPool(2);
        try {
            var deleting=pool.submit(()->new TransactionTemplate(transactions).execute(status->{identities.rejection();acquired.countDown();try{release.await(10,TimeUnit.SECONDS);}catch(InterruptedException e){throw new RuntimeException(e);}return deletion.delete(target.getId(),externalAdmin.getId(),request);}));
            assertTrue(acquired.await(5,TimeUnit.SECONDS));var writing=pool.submit(()->{try{return writer.call();}catch(Exception e){return e;}});
            assertThrows(TimeoutException.class,()->writing.get(200,TimeUnit.MILLISECONDS));release.countDown();assertNotNull(deleting.get(10,TimeUnit.SECONDS));return writing.get(10,TimeUnit.SECONDS);
        }finally{release.countDown();pool.shutdownNow();}
    }
    @Test void pendingAndRejectedPermanentDeletionStaySeparateFromRetainedRejection()throws Exception {
        jdbc.update("UPDATE users SET approval_status='PENDING' WHERE id=?",first.getId());
        var pending=preview(first);var request=request(pending,false,null,null);
        http.perform(post("/api/v1/admin/users/"+first.getId()+"/delete").header("Authorization",bearer(externalAdmin)).contentType("application/json").content(json.writeValueAsString(request)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.deletedAccountCount").value(1));assertFalse(users.existsById(first.getId()));
        jdbc.update("UPDATE users SET approval_status='REJECTED',rejected_at=now(),rejected_by_user_id=? WHERE id=?",externalAdmin.getId(),second.getId());
        var rejected=preview(second);deletion.delete(second.getId(),externalAdmin.getId(),request(rejected,false,null,null));assertFalse(users.existsById(second.getId()));
        org.mockito.Mockito.verify(closureHook,org.mockito.Mockito.times(2)).deleteAccounts(org.mockito.ArgumentMatchers.anySet(),org.mockito.ArgumentMatchers.any());
    }
    @Test void legacyExpiredCampaignsAlsoRequireSuccessorsAndRosterChangesInvalidateReview() {
        long c=campaign(first,null,first);jdbc.update("UPDATE campaigns SET mode='INDIVIDUAL',ends_at=now()-interval '1 day' WHERE id=?",c);
        var before=preview(first);jdbc.update("UPDATE campaign_participants SET invitation_status='DECLINED' WHERE campaign_id=?",c);
        conflict("DELETION_PREVIEW_STALE",()->deletion.delete(first.getId(),externalAdmin.getId(),request(before,false,c,external.getId())));
        var after=preview(first);deletion.delete(first.getId(),externalAdmin.getId(),request(after,false,c,external.getId()));
        assertEquals("INDIVIDUAL",jdbc.queryForObject("SELECT mode FROM campaigns WHERE id=?",String.class,c));assertEquals("DECLINED",jdbc.queryForObject("SELECT invitation_status FROM campaign_participants WHERE campaign_id=?",String.class,c));
    }
    @Test void deletedModelAuthorCannotCreateThroughStaleEditorPrincipal() {
        jdbc.update("UPDATE users SET role='CURATOR' WHERE id=?",first.getId());var p=preview(first);deletion.delete(first.getId(),externalAdmin.getId(),request(p,false,null,null));
        deny(401,()->modelService.createFromEditor(new com.master_thesis.maturity_assessment.maturity_models.dto.MaturityModelEditorDTO(),first));
    }
    @Autowired com.master_thesis.maturity_assessment.maturity_models.services.MaturityModelService modelService;
    @Test void roleMutationRevalidatesPrincipalAfterDeletionWinsTheBarrier()throws Exception {
        jdbc.update("UPDATE users SET role='CURATOR' WHERE id=?",first.getId());first.setRole(UserRole.CURATOR);var p=preview(first);
        var result=afterLockedDeletion(first,request(p,false,null,null),()->{
            var context=org.springframework.security.core.context.SecurityContextHolder.createEmptyContext();
            context.setAuthentication(new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(first,null,first.getAuthorities()));
            org.springframework.security.core.context.SecurityContextHolder.setContext(context);
            try{return modelService.deactivateMaturityModel(modelId);}finally{org.springframework.security.core.context.SecurityContextHolder.clearContext();}
        });
        assertInstanceOf(ResponseStatusException.class,result);assertTrue(models.findById(modelId).orElseThrow().getIsActive());
    }
    List<Object> race(Callable<?> a,Callable<?> b)throws Exception{
        var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);try{java.util.function.Function<Callable<?>,Callable<Object>> run=call->()->{start.await();try{return call.call();}catch(Exception e){return e;}};var first=pool.submit(run.apply(a));var second=pool.submit(run.apply(b));start.countDown();return List.of(first.get(15,TimeUnit.SECONDS),second.get(15,TimeUnit.SECONDS));}finally{pool.shutdownNow();}
    }
}
