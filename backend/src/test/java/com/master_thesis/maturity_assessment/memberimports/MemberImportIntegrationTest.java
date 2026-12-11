package com.master_thesis.maturity_assessment.memberimports;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.services.*;
import com.master_thesis.maturity_assessment.auth.deletion.*;
import com.master_thesis.maturity_assessment.campaigns.email.CampaignMailProperties;
import com.master_thesis.maturity_assessment.config.*;
import com.master_thesis.maturity_assessment.organizations.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static com.master_thesis.maturity_assessment.memberimports.ImportContracts.*;
import static com.master_thesis.maturity_assessment.memberimports.MemberWorkbookParserTest.members;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Opt-in disposable PostgreSQL only. Real commits, HTTP authorization, worker and identity races. */
@EnabledIfEnvironmentVariable(named="MEMBER_IMPORT_TEST_DB_URL",matches=".+")
@SpringBootTest(properties={"spring.jpa.hibernate.ddl-auto=create-drop","spring.flyway.enabled=false","spring.jpa.show-sql=false",
    "jwt.secret=member-import-integration-secret-at-least-32-bytes","logging.level.root=WARN","logging.level.org.hibernate.SQL=OFF",
    "app.mail.enabled=false","app.member-imports.worker-ms=3600000","app.campaigns.file-cleanup-ms=3600000","app.campaigns.deadline-cleanup-ms=3600000",
    "app.member-imports.delivery-keys={\"v1\":\"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=\"}"})
@AutoConfigureMockMvc @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class MemberImportIntegrationTest {
    @DynamicPropertySource static void database(DynamicPropertyRegistry p) {
        p.add("spring.datasource.url",()->System.getenv("MEMBER_IMPORT_TEST_DB_URL"));p.add("spring.datasource.username",()->System.getenv().getOrDefault("MEMBER_IMPORT_TEST_DB_USER","renato-desktop"));p.add("spring.datasource.password",()->"");
    }
    @Autowired MemberImportService imports;
    @Autowired ImportDeliveryWorker worker;
    @Autowired ImportDeliveryTransactions delivery;
    @Autowired UserRepository users;
    @Autowired OrganizationRepository organizations;
    @Autowired OrganizationService membership;
    @Autowired AccountIdentityLock identities;
    @Autowired AccountDeletionService deletion;
    @Autowired PlatformTransactionManager transactions;
    @Autowired JdbcTemplate db;
    @Autowired MockMvc http;
    @Autowired JwtUtils jwt;
    @Autowired ObjectMapper json;
    @Autowired CampaignMailProperties mail;
    @MockitoBean PasswordEmailService email;
    User platform,admin,member,otherAdmin;
    @BeforeAll void schema()throws Exception {
        db.execute("DROP TABLE IF EXISTS member_import_deliveries,member_import_rows,member_import_batches CASCADE");
        db.execute("DROP FUNCTION IF EXISTS protect_member_import_history() CASCADE");
        db.execute("ALTER TABLE users DROP COLUMN member_import_batch_id,DROP COLUMN import_administrator_requested");
        db.execute(resource("V73__reviewed_member_imports.sql"));
        // Hibernate provides tables; install the real deletion guards for actual closure integration.
        db.execute("DROP TABLE IF EXISTS account_deletion_targets,campaign_manager_changes,account_deletion_operations CASCADE");
        db.execute("DROP FUNCTION IF EXISTS advance_campaign_management_revision(),advance_campaign_roster_revision(),protect_deletion_history(),validate_deletion_target_insert(),protect_invitation_recipient_identity() CASCADE");
        String migration=resource("V71__reviewed_account_deletion.sql");db.execute(migration.substring(migration.indexOf("CREATE FUNCTION advance_campaign_management_revision()")));
    }
    String resource(String name)throws Exception{return new String(getClass().getResourceAsStream("/db/migration/"+name).readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);}
    @BeforeEach void fixture() {
        reset(email);mail.setEnabled(false);mail.setFrom("sender@example.test");
        db.execute("TRUNCATE organizations,users RESTART IDENTITY CASCADE");
        platform=user(org("Platform"),true,"Platform",UserRole.ADMIN);admin=user(org("Host"),true,"Owner",UserRole.USER);member=user(admin.getOrganization(),false,"Member",UserRole.USER);otherAdmin=user(org("Other"),true,"Other owner",UserRole.USER);
    }
    Organization org(String name){var o=new Organization();o.setName(name);return organizations.saveAndFlush(o);}
    User user(Organization org,boolean isAdmin,String name,UserRole role){var u=new User();u.setName(name);u.setEmail(name.replace(" ",".").toLowerCase()+"@example.test");u.setPassword("unchanged");u.setRole(role);u.setOrganization(org);u.setOrganizationAccess(OrganizationAccess.ACTIVE);u.setOrganizationAdministrator(isAdmin);return users.saveAndFlush(u);}
    Batch draft(User actor,Object[]... rows)throws Exception {return imports.upload(actor,members(rows),actor==platform?admin.getOrganization().getId():null,null,null);}
    Batch apply(Batch b){return imports.accept(platform,b.id(),new Accept(b.revision(),UUID.randomUUID()));}
    void code(String code,org.junit.jupiter.api.function.Executable action){assertEquals(code,assertThrows(CodedResponseStatusException.class,action).getErrorCode());}
    long count(String table){return db.queryForObject("SELECT count(*) FROM "+table,Long.class);}
    User account(String address){return users.findByEmailIgnoreCase(address).orElseThrow();}
    @Test void organizationSubmissionHasNoEffectsAndAcceptsOnlyTheWholeReviewedList()throws Exception {
        Batch b=draft(admin,new Object[]{"New","new@example.test",false});assertEquals(4,count("users"));verifyNoInteractions(email);
        b=imports.submit(admin,b.id(),new Revision(b.revision()));assertEquals("SUBMITTED",b.status());assertEquals(4,count("users"));assertEquals(0,count("member_import_deliveries"));
        Batch result=apply(b);assertEquals("APPLIED",result.status());User newUser=account("new@example.test");assertEquals(UserRole.USER,newUser.getRole());assertEquals(OrganizationAccess.ACTIVE,newUser.getOrganizationAccess());assertTrue(newUser.isPasswordChangeRequired());assertTrue(newUser.isProfileCompletionRequired());assertEquals("QUEUED",result.rows().getFirst().delivery());verifyNoInteractions(email);
        worker.run();verifyNoInteractions(email);assertEquals("QUEUED",imports.get(platform,b.id()).rows().getFirst().delivery());
    }
    @Test void platformExistingOrganizationRequiresExplicitAccessAndAdministratorConsent()throws Exception {
        Batch applied=apply(draft(platform,new Object[]{"Requested","requested@example.test",true}));User u=account("requested@example.test");
        assertEquals(OrganizationAccess.REQUESTED,u.getOrganizationAccess());assertFalse(u.isOrganizationAdministrator());assertTrue(u.isImportAdministratorRequested());
        Long importedId=u.getId();var dto=membership.members(admin).stream().filter(m->m.id().equals(importedId)).findFirst().orElseThrow();assertTrue(dto.administratorRequested());assertEquals(applied.id(),dto.importBatchId());
        membership.changeMember(admin,u.getId(),new OrganizationContracts.MemberChange(OrganizationAccess.ACTIVE,true,null));u=account(u.getEmail());assertTrue(u.isOrganizationAdministrator());assertFalse(u.isImportAdministratorRequested());
    }
    @Test void newOrganizationRosterAndAdminAreAtomicAndPlatformRoleIsFixed()throws Exception {
        Batch invalid=imports.upload(platform,members(new Object[]{"No admin","new@example.test",false}),null,"New organization",null);assertTrue(invalid.errors().contains("INITIAL_ADMIN_REQUIRED"));code("IMPORT_VALIDATION_FAILED",()->apply(invalid));assertEquals(3,count("organizations"));
        Batch valid=imports.upload(platform,members(new Object[]{"New admin","new.admin@example.test",true},new Object[]{"New member","new.member@example.test",false}),null,"New organization",null);
        Batch applied=apply(valid);assertNotNull(applied.organizationId());User owner=account("new.admin@example.test");assertTrue(owner.isOrganizationAdministrator());assertEquals(OrganizationAccess.ACTIVE,owner.getOrganizationAccess());assertEquals(UserRole.USER,owner.getRole());assertEquals(2,db.queryForObject("SELECT count(*) FROM users WHERE organization_id=?",Long.class,applied.organizationId()));
    }
    @Test void invalidNominationsDuplicatesAndCrossOrganizationBlockTheWholeList()throws Exception {
        Batch b=draft(admin,new Object[]{"Member",member.getEmail(),true},new Object[]{"A","same@example.test",false},new Object[]{"B"," SAME@example.test ",false},new Object[]{"Other",otherAdmin.getEmail(),false});
        assertTrue(b.rows().get(0).errors().contains("ADMIN_NOMINATION_FORBIDDEN"));assertTrue(b.rows().get(1).errors().contains("DUPLICATE_EMAIL"));assertTrue(b.rows().get(2).errors().contains("DUPLICATE_EMAIL"));assertTrue(b.rows().get(3).errors().contains("OTHER_ORGANIZATION"));assertNull(b.rows().get(3).expectedAccountId());
        code("IMPORT_VALIDATION_FAILED",()->imports.submit(admin,b.id(),new Revision(b.revision())));assertEquals(4,count("users"));verifyNoInteractions(email);
    }
    @Test void sameOrganizationSkipsEveryAccountStateAndNeverChangesCredentialsOrPermissions()throws Exception {
        for(String state:List.of("PENDING","REJECTED","APPROVED")) {
            db.update("UPDATE users SET approval_status=?,organization_access='REVOKED' WHERE id=?",state,member.getId());
            Batch b=draft(platform,new Object[]{"Replacement name",member.getEmail(),true});assertEquals("SKIP_EXISTING",b.rows().getFirst().action());code("IMPORT_NO_NEW_MEMBERS",()->apply(b));
            User unchanged=account(member.getEmail());assertEquals("Member",unchanged.getName());assertEquals("unchanged",unchanged.getPassword());assertFalse(unchanged.isOrganizationAdministrator());assertEquals(OrganizationAccess.REVOKED,unchanged.getOrganizationAccess());
        }
        assertEquals(0,count("member_import_deliveries"));
    }
    @Test void registrationDuringReviewReturnsRefreshedDiffAndRequiresANewReview()throws Exception {
        Batch b=draft(platform,new Object[]{"New","new@example.test",false});membership.register(new RegistrationRequest("new@example.test","long-password-1234","Registrant",null,admin.getOrganization().getId(),null,null));
        ImportProblem conflict=assertThrows(ImportProblem.class,()->apply(b));assertEquals("IMPORT_STALE",conflict.getErrorCode());assertEquals("SKIP_EXISTING",conflict.preview().rows().getFirst().action());assertEquals(0,count("member_import_deliveries"));
        Batch fresh=imports.refresh(platform,b.id(),new Revision(b.revision()));assertEquals(b.id(),fresh.previousBatchId());assertEquals("CANCELLED",imports.get(platform,b.id()).status());assertEquals("SKIP_EXISTING",fresh.rows().getFirst().action());
    }
    @Test void consentLossNeedsCurrentAdministratorResubmissionAndRejectionAndCancellationSendNothing()throws Exception {
        Batch b=imports.submit(admin,draft(admin,new Object[]{"New","new@example.test",false}).id(),new Revision(1L));
        db.update("UPDATE users SET organization_administrator=false WHERE id=?",admin.getId());code("IMPORT_CONSENT_REQUIRED",()->apply(b));
        db.update("UPDATE users SET organization_administrator=true WHERE id=?",member.getId());Batch fresh=imports.refresh(member,b.id(),new Revision(imports.get(member,b.id()).revision()));fresh=imports.submit(member,fresh.id(),new Revision(fresh.revision()));
        imports.reject(platform,fresh.id(),new Reject(fresh.revision(),"Correct the roster"));Batch rejected=imports.get(platform,fresh.id());assertEquals("REJECTED",rejected.status());code("IMPORT_STALE",()->apply(rejected));
        Batch cancelled=imports.cancel(member,draft(member,new Object[]{"Other new","other.new@example.test",false}).id(),new Revision(1L));code("IMPORT_STALE",()->apply(cancelled));assertEquals(4,count("users"));verifyNoInteractions(email);
    }
    @Test void insertFailureRollsBackNewOrganizationEveryAccountAndEveryDelivery()throws Exception {
        Batch b=imports.upload(platform,members(new Object[]{"Owner","first@example.test",true},new Object[]{"Fail","second@example.test",false}),null,"Atomic organization",null);
        db.execute("CREATE FUNCTION fail_import_row() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.email='second@example.test' THEN RAISE EXCEPTION 'fixture failure'; END IF; RETURN NEW; END $$;CREATE TRIGGER fail_import_row BEFORE INSERT ON users FOR EACH ROW EXECUTE FUNCTION fail_import_row()");
        try{assertThrows(Exception.class,()->apply(b));assertEquals(4,count("users"));assertEquals(3,count("organizations"));assertEquals(0,count("member_import_deliveries"));assertEquals("DRAFT",imports.get(platform,b.id()).status());assertNull(imports.get(platform,b.id()).rows().getFirst().resultAccountId());}
        finally{db.execute("DROP FUNCTION fail_import_row() CASCADE");}
    }
    @Test void operationReplayAndConcurrentAcceptReturnExactAccountOnce()throws Exception {
        Batch b=draft(platform,new Object[]{"New","new@example.test",false});Accept request=new Accept(b.revision(),UUID.randomUUID());
        try(var pool=Executors.newFixedThreadPool(2)) {
            var a=pool.submit(()->imports.accept(platform,b.id(),request));var c=pool.submit(()->imports.accept(platform,b.id(),request));
            assertEquals(a.get(15,TimeUnit.SECONDS).rows().getFirst().resultAccountId(),c.get(15,TimeUnit.SECONDS).rows().getFirst().resultAccountId());
        }
        assertEquals(5,count("users"));assertEquals(1,count("member_import_deliveries"));
        code("OPERATION_KEY_CONFLICT",()->imports.accept(platform,b.id(),new Accept(b.revision()+1,request.operationKey())));
        Batch other=draft(platform,new Object[]{"Other new","other.new@example.test",false});code("OPERATION_KEY_CONFLICT",()->imports.accept(platform,other.id(),new Accept(other.revision(),request.operationKey())));
    }
    @Test void failedMailRetriesSamePayloadOutsideIdentityLocksAndThenPurgesIt()throws Exception {
        Batch b=apply(draft(platform,new Object[]{"New","new@example.test",false}));String hash=account("new@example.test").getPassword();mail.setEnabled(true);
        doThrow(new RuntimeException("not logged")).doAnswer(call->{
            // Another exclusive transaction can complete while SMTP is executing.
            try(var pool=Executors.newSingleThreadExecutor()){pool.submit(()->new TransactionTemplate(transactions).executeWithoutResult(s->identities.registration())).get(5,TimeUnit.SECONDS);}return null;
        }).when(email).sendWelcomePassword(anyString(),anyString());
        worker.run();assertEquals("FAILED",imports.get(platform,b.id()).rows().getFirst().delivery());imports.retry(platform,b.id(),new Revision(b.revision()));worker.run();
        var passwords=org.mockito.ArgumentCaptor.forClass(String.class);verify(email,times(2)).sendWelcomePassword(eq("new@example.test"),passwords.capture());assertEquals(passwords.getAllValues().get(0),passwords.getAllValues().get(1));assertEquals(hash,account("new@example.test").getPassword());assertEquals("SENT",imports.get(platform,b.id()).rows().getFirst().delivery());assertNull(db.queryForObject("SELECT encrypted_payload FROM member_import_deliveries",String.class));assertEquals(5,count("users"));
    }
    @Test void crashRecoveryExpiryAndCredentialChangeCancelWithoutResettingAccounts()throws Exception {
        Batch b=apply(draft(platform,new Object[]{"A","a@example.test",false},new Object[]{"B","b@example.test",false},new Object[]{"C","c@example.test",false}));mail.setEnabled(true);
        UUID first=db.queryForObject("SELECT id FROM member_import_deliveries WHERE row_number=2",UUID.class);assertNotNull(delivery.claim(first));
        db.update("UPDATE member_import_deliveries SET claimed_at=now()-interval '10 minutes' WHERE id=?",first);
        db.update("UPDATE member_import_deliveries SET expires_at=now()-interval '1 minute' WHERE row_number=3");
        db.update("UPDATE users SET password_version=password_version+1,password_change_required=false WHERE email='c@example.test'");worker.run();
        Batch status=imports.get(platform,b.id());assertEquals(List.of("SENT","EXPIRED","CANCELLED"),status.rows().stream().map(Row::delivery).toList());verify(email,times(1)).sendWelcomePassword(eq("a@example.test"),anyString());assertEquals(0,db.queryForObject("SELECT count(*) FROM member_import_deliveries WHERE encrypted_payload IS NOT NULL",Long.class));
    }
    AccountDeletionContracts.Delete request(AccountDeletionContracts.Preview preview,boolean close){return new AccountDeletionContracts.Delete(preview.previewId(),preview.impactDigest(),close,List.of(),UUID.randomUUID());}
    @Test void actualClosureCancelsSubmittedDraftAndAppliedDeliveriesInTheDeletionTransaction()throws Exception {
        Batch applied=apply(draft(platform,new Object[]{"New","new@example.test",false}));Batch pending=imports.submit(admin,draft(admin,new Object[]{"Future","future@example.test",false}).id(),new Revision(1L));
        var preview=deletion.preview(admin.getId(),platform.getId());deletion.delete(admin.getId(),platform.getId(),request(preview,true));
        assertEquals("CANCELLED",imports.get(platform,pending.id()).status());assertEquals("CANCELLED",imports.get(platform,applied.id()).rows().getFirst().delivery());assertEquals(2,count("users"));assertNull(db.queryForObject("SELECT encrypted_payload FROM member_import_deliveries",String.class));code("IMPORT_STALE",()->apply(pending));mail.setEnabled(true);worker.run();verifyNoInteractions(email);
    }
    @Test void exactAccountDeletionCancelsClaimEvenAfterEmailReuse()throws Exception {
        Batch applied=apply(draft(platform,new Object[]{"New","new@example.test",false}));User u=account("new@example.test");UUID id=db.queryForObject("SELECT id FROM member_import_deliveries",UUID.class);UUID token=delivery.claim(id);
        var preview=deletion.preview(u.getId(),platform.getId());deletion.delete(u.getId(),platform.getId(),request(preview,false));
        User fresh=membership.register(new RegistrationRequest(u.getEmail(),"long-password-1234","Fresh",null,admin.getOrganization().getId(),null,null));assertNotEquals(u.getId(),fresh.getId());assertNull(delivery.prepare(id,token));assertEquals("CANCELLED",imports.get(platform,applied.id()).rows().getFirst().delivery());
    }
    @Test void registrationSerializesAgainstAcceptanceAtTheIdentityBarrier()throws Exception {
        Batch b=draft(platform,new Object[]{"New","new@example.test",false});var entered=new CountDownLatch(1);var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(2)) {
            var register=pool.submit(()->new TransactionTemplate(transactions).execute(s->{identities.registration();entered.countDown();try{release.await(10,TimeUnit.SECONDS);}catch(InterruptedException e){throw new RuntimeException(e);}return membership.register(new RegistrationRequest("new@example.test","long-password-1234","Race",null,admin.getOrganization().getId(),null,null));}));
            assertTrue(entered.await(5,TimeUnit.SECONDS));var accept=pool.submit(()->apply(b));Thread.sleep(150);assertFalse(accept.isDone());release.countDown();register.get(10,TimeUnit.SECONDS);assertInstanceOf(ImportProblem.class,assertThrows(ExecutionException.class,()->accept.get(10,TimeUnit.SECONDS)).getCause());
        }finally{release.countDown();}
    }
    @Test void revokedConsentDoesNotReviveWhenTheSameAdministratorIsRestored()throws Exception {
        db.update("UPDATE users SET organization_administrator=true WHERE id=?",member.getId());
        Batch b=imports.submit(admin,draft(admin,new Object[]{"New","new@example.test",false}).id(),new Revision(1L));
        membership.changeMember(member,admin.getId(),new OrganizationContracts.MemberChange(null,false,null));
        Batch revoked=imports.get(platform,b.id());assertEquals("CANCELLED",revoked.status());assertEquals("CONSENT_REVOKED",revoked.decisionReason());
        membership.changeMember(member,admin.getId(),new OrganizationContracts.MemberChange(null,true,null));
        code("IMPORT_CONSENT_REQUIRED",()->apply(b));
        Batch fresh=imports.refresh(admin,b.id(),new Revision(revoked.revision()));fresh=imports.submit(admin,fresh.id(),new Revision(fresh.revision()));
        assertEquals("APPLIED",apply(fresh).status());assertEquals("CANCELLED",imports.get(platform,b.id()).status());
    }
    @Test void dualRoleAdministratorCanExplicitlySubmitFromOrganizationPeople()throws Exception {
        Batch b=imports.upload(platform,members(new Object[]{"Own member","own.member@example.test",false}),null,null,null,"ORGANIZATION_ADMIN");
        assertEquals("ORGANIZATION_ADMIN",b.origin());assertEquals(platform.getOrganization().getId(),b.organizationId());
        b=imports.submit(platform,b.id(),new Revision(b.revision()));Batch applied=apply(b);
        assertEquals("ACTIVE",applied.rows().getFirst().membership());
        code("ACTION_NOT_ALLOWED",()->imports.upload(admin,members(new Object[]{"No","no@example.test",false}),admin.getOrganization().getId(),null,null,"PLATFORM_ADMIN"));
    }
    @Autowired DeliveryCipher cipher;
    @Test void missingKeyFailsBeforeCreatingAnyAccountOrOrganization()throws Exception {
        Batch b=imports.upload(platform,members(new Object[]{"Owner","owner.new@example.test",true}),null,"Key protected organization",null);
        @SuppressWarnings("unchecked") var keys=(Map<String,byte[]>)org.springframework.test.util.ReflectionTestUtils.getField(cipher,"keys");
        var saved=new HashMap<>(keys);keys.clear();
        try{code("IMPORT_DELIVERY_CONFIGURATION",()->apply(b));assertEquals(4,count("users"));assertEquals(3,count("organizations"));assertEquals(0,count("member_import_deliveries"));assertEquals("DRAFT",imports.get(platform,b.id()).status());}
        finally{keys.putAll(saved);}
    }
    @Test void closureWaitsForAcceptanceAndCancelsAllCommittedDelivery()throws Exception {
        Batch b=draft(platform,new Object[]{"New","new@example.test",false});var entered=new CountDownLatch(1);var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(2)) {
            var accepting=pool.submit(()->new TransactionTemplate(transactions).execute(s->{identities.registration();Batch applied=apply(b);entered.countDown();try{release.await(10,TimeUnit.SECONDS);}catch(InterruptedException e){throw new RuntimeException(e);}return applied;}));
            assertTrue(entered.await(5,TimeUnit.SECONDS));var closing=pool.submit(()->{var p=deletion.preview(admin.getId(),platform.getId());return deletion.delete(admin.getId(),platform.getId(),request(p,true));});
            Thread.sleep(150);assertFalse(closing.isDone());release.countDown();accepting.get(10,TimeUnit.SECONDS);closing.get(10,TimeUnit.SECONDS);
            assertEquals("CANCELLED",imports.get(platform,b.id()).rows().getFirst().delivery());assertFalse(users.findByEmailIgnoreCase("new@example.test").isPresent());
        }finally{release.countDown();}
    }
    @Test void closureWinningTheBarrierPreventsAnySubsequentProvisioning()throws Exception {
        Batch b=draft(platform,new Object[]{"New","new@example.test",false});var p=deletion.preview(admin.getId(),platform.getId());var entered=new CountDownLatch(1);var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(2)) {
            var closing=pool.submit(()->new TransactionTemplate(transactions).execute(s->{identities.rejection();entered.countDown();try{release.await(10,TimeUnit.SECONDS);}catch(InterruptedException e){throw new RuntimeException(e);}return deletion.delete(admin.getId(),platform.getId(),request(p,true));}));
            assertTrue(entered.await(5,TimeUnit.SECONDS));var accepting=pool.submit(()->apply(b));Thread.sleep(150);assertFalse(accepting.isDone());release.countDown();closing.get(10,TimeUnit.SECONDS);
            assertInstanceOf(ImportProblem.class,assertThrows(ExecutionException.class,()->accepting.get(10,TimeUnit.SECONDS)).getCause());assertEquals(0,count("member_import_deliveries"));assertEquals("CANCELLED",imports.get(platform,b.id()).status());
        }finally{release.countDown();}
    }
    @Test void realCancellationCallbackFailureRollsBackTheEntireDeletion()throws Exception {
        Batch b=apply(draft(platform,new Object[]{"New","new@example.test",false}));var p=deletion.preview(admin.getId(),platform.getId());
        db.execute("CREATE FUNCTION fail_import_cancel() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status='CANCELLED' THEN RAISE EXCEPTION 'fixture cancellation failure'; END IF; RETURN NEW; END $$;CREATE TRIGGER fail_import_cancel BEFORE UPDATE ON member_import_deliveries FOR EACH ROW EXECUTE FUNCTION fail_import_cancel()");
        try{assertThrows(Exception.class,()->deletion.delete(admin.getId(),platform.getId(),request(p,true)));assertEquals(5,count("users"));assertNull(organizations.findById(admin.getOrganization().getId()).orElseThrow().getClosedAt());assertEquals("QUEUED",imports.get(platform,b.id()).rows().getFirst().delivery());}
        finally{db.execute("DROP FUNCTION fail_import_cancel() CASCADE");}
    }
    @Test void httpHidesOtherOrganizationListsAndRejectsRoleEscalationAndStaleRevisions()throws Exception {
        Batch b=draft(admin,new Object[]{"New","new@example.test",false});
        http.perform(get("/api/v1/member-imports/"+b.id()).header("Authorization","Bearer "+jwt.generateAccessToken(otherAdmin))).andExpect(status().isNotFound()).andExpect(header().string("Cache-Control","no-store"));
        http.perform(post("/api/v1/admin/member-imports/"+b.id()+"/accept").header("Authorization","Bearer "+jwt.generateAccessToken(admin)).contentType("application/json").content(json.writeValueAsString(new Accept(b.revision(),UUID.randomUUID())))).andExpect(status().isForbidden());
        http.perform(post("/api/v1/member-imports/"+b.id()+"/submit").header("Authorization","Bearer "+jwt.generateAccessToken(admin)).contentType("application/json").content("{\"revision\":99}")).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("IMPORT_STALE"));
        code("ACTION_NOT_ALLOWED",()->draft(member,new Object[]{"New","new@example.test",false}));
    }
}
