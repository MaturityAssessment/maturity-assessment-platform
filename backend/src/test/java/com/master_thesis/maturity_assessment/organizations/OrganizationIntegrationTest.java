package com.master_thesis.maturity_assessment.organizations;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.services.*;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.repository.*;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.campaigns.services.*;
import com.master_thesis.maturity_assessment.config.JwtUtils;
import com.master_thesis.maturity_assessment.maturity_models.models.MaturityModel;
import com.master_thesis.maturity_assessment.maturity_models.repository.MaturityModelRepository;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import static com.master_thesis.maturity_assessment.organizations.OrganizationContracts.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Explicit disposable database only. Exercises real transactions and bearer authentication. */
@EnabledIfEnvironmentVariable(named = "ORGANIZATIONS_TEST_DB_URL", matches = ".+")
@SpringBootTest(properties = {
    "spring.jpa.hibernate.ddl-auto=create-drop", "spring.flyway.enabled=false", "spring.jpa.show-sql=false",
    "jwt.secret=organization-integration-test-secret-at-least-32-bytes", "app.mail.enabled=false",
    "app.evidence.upload-dir=/tmp/organizations-integration-evidence", "logging.level.root=WARN", "logging.level.org.hibernate.SQL=OFF"
})
@AutoConfigureMockMvc
class OrganizationIntegrationTest {
    @jakarta.persistence.PersistenceContext jakarta.persistence.EntityManager entities;
    @Autowired OrganizationService service;
    @Autowired AccountRejectionService rejection;
    @Autowired AccountIdentityLock identityLock;
    @Autowired RefreshTokenService refreshTokens;
    @Autowired InvitationDeliveryPolicy delivery;
    @Autowired CampaignAssignmentService campaignAssignments;
    @Autowired com.master_thesis.maturity_assessment.assessments.services.SharedAssessmentService shared;
    @Autowired OrganizationRepository organizations;
    @Autowired OrganizationInvitationRepository invitations;
    @Autowired UserRepository users;
    @Autowired AccountProvisioningService provisioning;
    @Autowired AdminUserService adminUsers;
    @Autowired PasswordService passwords;
    @Autowired UserHelpTourService tours;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;
    @Autowired CampaignService campaigns;
    @Autowired CampaignRespondentService responses;
    @Autowired CampaignRepository campaignRepository;
    @Autowired CampaignParticipantRepository participants;
    @Autowired AssessmentRepository assessments;
    @Autowired EvidenceRepository evidence;
    @Autowired com.master_thesis.maturity_assessment.maturity_models.repository.PracticeRepository practices;
    @Autowired MaturityModelRepository models;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired JwtUtils jwt;
    @MockitoBean PasswordEmailService mail;

    @DynamicPropertySource static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("ORGANIZATIONS_TEST_DB_URL"));
        properties.add("spring.datasource.username", () -> System.getenv().getOrDefault("ORGANIZATIONS_TEST_DB_USER", "postgres"));
        properties.add("spring.datasource.password", () -> "");
    }
    @BeforeEach void reset() {
        jdbc.execute("TRUNCATE organizations, users RESTART IDENTITY CASCADE");
    }
    Organization organization(String name) {
        Organization org = new Organization(); org.setName(name); return organizations.saveAndFlush(org);
    }
    User member(Organization org, boolean admin) {
        User user = new User(); user.setEmail(UUID.randomUUID() + "@example.test"); user.setName("Test member");
        user.setPassword("unused"); user.setRole(UserRole.USER); user.setOrganization(org);
        user.setOrganizationAdministrator(admin); user.setOrganizationAccess(OrganizationAccess.ACTIVE);
        return users.saveAndFlush(user);
    }
    RegistrationRequest registration(String email, Long org, String name, String token) {
        return new RegistrationRequest(email, "chosen-password-123", "Registrant", name, org, token, "Engineer");
    }
    String token(Invitation invitation) { return invitation.registrationUrl().split("invitation=", 2)[1]; }
    User reload(User user) { return users.findById(user.getId()).orElseThrow(); }

    @Test void founderActivationAndExistingJoinRequireDifferentOrganizationDecisions() {
        User founder = service.register(registration("founder@example.test", null, " Founding Org ", null));
        assertNotNull(founder.getOrganization()); assertFalse(founder.hasOrganizationDataAccess());
        assertFalse(founder.isOrganizationAdministrator());
        founder = provisioning.approve(founder.getId());
        assertTrue(founder.hasOrganizationDataAccess()); assertTrue(founder.isOrganizationAdministrator());
        assertFalse(founder.isOrganizationFounder());
        User joiner = service.register(registration("joiner@example.test", founder.getOrganization().getId(), null, null));
        joiner = provisioning.approve(joiner.getId());
        assertFalse(joiner.hasOrganizationDataAccess());
        service.changeMember(founder, joiner.getId(), new MemberChange(OrganizationAccess.ACTIVE, null, null));
        assertTrue(reload(joiner).hasOrganizationDataAccess()); assertFalse(reload(joiner).isOrganizationAdministrator());
        assertThrows(ResponseStatusException.class, () -> service.register(registration("other@example.test", null, "founding org", null)));
    }
    @Test void organizationMayApproveBeforePlatformWithoutGrantingPrematureDataAccess() {
        User admin = member(organization("Host"), true);
        User pending = service.register(registration("pending@example.test", admin.getOrganization().getId(), null, null));
        service.changeMember(admin, pending.getId(), new MemberChange(OrganizationAccess.ACTIVE, null, null));
        assertFalse(reload(pending).hasOrganizationDataAccess());
        assertTrue(provisioning.approve(pending.getId()).hasOrganizationDataAccess());
    }
    @Test void invitedRegistrationSuppliesOrganizationApprovalButNeverPlatformApproval() {
        User admin = member(organization("Host"), true);
        String token = token(service.invite(admin, " Invited@Example.test "));
        User invited = service.register(registration("invited@example.test", null, null, token));
        assertEquals(OrganizationAccess.ACTIVE, invited.getOrganizationAccess());
        assertEquals(UserApprovalStatus.PENDING, invited.getApprovalStatus());
        assertFalse(invited.hasOrganizationDataAccess()); assertFalse(invited.isOrganizationAdministrator());
        assertEquals(OrganizationInvitation.Status.ACCEPTED, service.preview(token).status());
        assertTrue(provisioning.approve(invited.getId()).hasOrganizationDataAccess());
    }
    @Test void invitationReplaysAndOldPendingInvitationsCannotUndoRevocation() {
        User admin = member(organization("Host"), true);
        User user = member(admin.getOrganization(), false);
        String accepted = token(service.invite(admin, user.getEmail()));
        service.accept(user, accepted);
        String pending = token(service.invite(admin, user.getEmail()));
        service.changeMember(admin, user.getId(), new MemberChange(OrganizationAccess.REVOKED, null, null));
        service.accept(user, accepted); // Idempotent acknowledgement; never regrants access.
        assertEquals(OrganizationAccess.REVOKED, reload(user).getOrganizationAccess());
        assertEquals(OrganizationInvitation.Status.REVOKED, service.preview(pending).status());
        assertThrows(ResponseStatusException.class, () -> service.accept(user, pending));
        service.changeMember(admin, user.getId(), new MemberChange(OrganizationAccess.ACTIVE, null, null));
        assertEquals(OrganizationInvitation.Status.REVOKED, service.preview(pending).status());
    }
    @Test void invitationLifecycleRejectsWrongAccountExpiredAndReissuedTokens() {
        User admin = member(organization("Host"), true);
        User intended = member(admin.getOrganization(), false);
        User wrong = member(admin.getOrganization(), false);
        String first = token(service.invite(admin, intended.getEmail()));
        assertThrows(ResponseStatusException.class, () -> service.accept(wrong, first));
        String second = token(service.invite(admin, intended.getEmail()));
        assertEquals(OrganizationInvitation.Status.REVOKED, service.preview(first).status());
        assertThrows(ResponseStatusException.class, () -> service.accept(intended, first));
        assertEquals(OrganizationInvitation.Status.DECLINED, service.decline(second).status());
        assertEquals(OrganizationInvitation.Status.DECLINED, service.decline(second).status());
        Invitation expiring = service.invite(admin, intended.getEmail());
        jdbc.update("UPDATE organization_invitations SET expires_at = ? WHERE id = ?", java.sql.Timestamp.from(Instant.now().minusSeconds(1)), expiring.id());
        assertEquals(OrganizationInvitation.Status.EXPIRED, service.preview(token(expiring)).status());
        assertThrows(ResponseStatusException.class, () -> service.accept(intended, token(expiring)));
    }
    @Test void affiliationEmailAndInformativeRolesCannotEscalateAuthority() {
        User admin = member(organization("Host"), true);
        User otherAdmin = member(organization("Other"), true);
        User user = member(admin.getOrganization(), false);
        assertThrows(ResponseStatusException.class, () -> service.invite(admin, otherAdmin.getEmail()));
        assertThrows(ResponseStatusException.class, () -> service.register(registration(otherAdmin.getEmail().toUpperCase(), admin.getOrganization().getId(), null, null)));
        assertThrows(ResponseStatusException.class, () -> provisioning.completeProfile(user.getId(), "Name", "Other"));
        service.ownRole(user, "Platform ADMIN and organization administrator");
        assertFalse(reload(user).isOrganizationAdministrator()); assertEquals(UserRole.USER, reload(user).getRole());
        assertThrows(ResponseStatusException.class, () -> service.members(user));
        assertThrows(ResponseStatusException.class, () -> service.changeMember(user, admin.getId(), new MemberChange(null, null, "edited")));
        assertThrows(ResponseStatusException.class, () -> service.changeMember(admin, otherAdmin.getId(), new MemberChange(OrganizationAccess.REVOKED, null, null)));
        assertThrows(ResponseStatusException.class, () -> service.changeMember(admin, admin.getId(), new MemberChange(null, false, null)));
        assertThrows(ResponseStatusException.class, () -> service.guardAccountRemoval(admin.getId()));
    }
    @Test void simultaneousAdministratorChangesLeaveOneActiveAdministrator() throws Exception {
        User first = member(organization("Host"), true); User second = member(first.getOrganization(), true);
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var one = pool.submit(() -> demote(start, first, second));
            var two = pool.submit(() -> demote(start, second, first));
            start.countDown();
            assertEquals(1, (one.get(10, TimeUnit.SECONDS) ? 1 : 0) + (two.get(10, TimeUnit.SECONDS) ? 1 : 0));
        }
        assertEquals(1, users.countByOrganizationIdAndOrganizationAdministratorTrueAndOrganizationAccessAndApprovalStatus(
            first.getOrganization().getId(), OrganizationAccess.ACTIVE, UserApprovalStatus.APPROVED));
    }
    boolean demote(CountDownLatch start, User actor, User target) throws Exception {
        start.await();
        try { service.changeMember(actor, target.getId(), new MemberChange(null, false, null)); return true; }
        catch (ResponseStatusException expected) { assertTrue(Set.of(403, 409).contains(expected.getStatusCode().value())); return false; }
    }
    @Test void promotedAdministratorCanDemoteFounderWithoutSpecialCreatorAuthority() {
        User founder = service.register(registration("founder@example.test", null, "Founded", null));
        founder = provisioning.approve(founder.getId());
        User successor = member(founder.getOrganization(), false);
        service.changeMember(founder, successor.getId(), new MemberChange(null, true, null));
        service.changeMember(successor, founder.getId(), new MemberChange(null, false, null));
        assertFalse(reload(founder).isOrganizationAdministrator());
        assertTrue(reload(successor).isOrganizationAdministrator());
        assertThrows(ResponseStatusException.class, () -> service.changeMember(successor, successor.getId(), new MemberChange(OrganizationAccess.REVOKED, null, null)));
    }
    @Test void competingRegistrationsCannotMoveOrDuplicateAnEmailAcrossOrganizations() throws Exception {
        Organization first = organization("First"); Organization second = organization("Second");
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var one = pool.submit(() -> registerConcurrently(start, "race@example.test", first.getId()));
            var two = pool.submit(() -> registerConcurrently(start, "RACE@EXAMPLE.TEST", second.getId()));
            start.countDown();
            Long a = one.get(10, TimeUnit.SECONDS), b = two.get(10, TimeUnit.SECONDS);
            assertTrue((a == null) != (b == null));
            assertEquals(a == null ? b : a, users.findByEmailIgnoreCase("race@example.test").orElseThrow().getOrganization().getId());
        }
        assertEquals(1, users.count());
    }
    Long registerConcurrently(CountDownLatch start, String email, Long org) throws Exception {
        start.await();
        try { return service.register(registration(email, org, null, null)).getOrganization().getId(); }
        catch (ResponseStatusException expected) { assertEquals(409, expected.getStatusCode().value()); return null; }
    }
    @Test void organizationEvidenceReadingAndDownloadsDoNotGrantDeletionAndRevocationPreservesTheFile() throws Exception {
        User owner = member(organization("Host"), true); User reader = member(owner.getOrganization(), false);
        User outsider = member(organization("Other"), false);
        Assessment work = new Assessment(); work.setUser(owner); work.setStatus(AssessmentStatus.DRAFT); work = assessments.saveAndFlush(work);
        var practice = new com.master_thesis.maturity_assessment.maturity_models.models.Practice(); practice.setName("Evidence"); practice.setCode("P1"); practice = practices.saveAndFlush(practice);
        java.nio.file.Path directory = java.nio.file.Path.of("/tmp/organizations-integration-evidence"); java.nio.file.Files.createDirectories(directory);
        String filename = UUID.randomUUID() + ".txt"; java.nio.file.Files.writeString(directory.resolve(filename), "retained evidence");
        try {
            Evidence file = new Evidence(); file.setAssessment(work); file.setPractice(practice); file.setUploadedBy(owner);
            file.setFilePath(filename); file.setFileName("evidence.txt"); file.setFileType("text/plain"); file = evidence.saveAndFlush(file);
            String token = "Bearer " + jwt.generateAccessToken(reader); String route = "/api/v1/evidence/" + file.getId() + "/download";
            http.perform(get("/api/v1/evidence/assessment/" + work.getId()).header("Authorization", token)).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(file.getId()));
            http.perform(get(route).header("Authorization", token)).andExpect(status().isOk()).andExpect(content().string("retained evidence")).andExpect(header().string("Cache-Control", "no-store"));
            http.perform(delete("/api/v1/evidence/" + file.getId()).header("Authorization", token)).andExpect(status().isGone());
            http.perform(get(route).header("Authorization", "Bearer " + jwt.generateAccessToken(outsider))).andExpect(status().isForbidden());
            service.changeMember(owner, reader.getId(), new MemberChange(OrganizationAccess.REVOKED, null, null));
            http.perform(get(route).header("Authorization", token)).andExpect(status().isForbidden());
            assertTrue(evidence.existsById(file.getId())); assertTrue(java.nio.file.Files.exists(directory.resolve(filename)));
            service.changeMember(owner, reader.getId(), new MemberChange(OrganizationAccess.ACTIVE, null, null));
            http.perform(get(route).header("Authorization", token)).andExpect(status().isOk());
        } finally { java.nio.file.Files.deleteIfExists(directory.resolve(filename)); }
    }
    @Test void staleProfileMetadataSaveCannotUndoOrganizationRevocation() throws Exception {
        User administrator = member(organization("Host"), true); User user = member(administrator.getOrganization(), false);
        try (var pool = Executors.newSingleThreadExecutor()) {
            new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status -> {
                User cached = users.findById(user.getId()).orElseThrow();
                try { pool.submit(() -> service.changeMember(administrator, user.getId(), new MemberChange(OrganizationAccess.REVOKED, null, null))).get(5, TimeUnit.SECONDS); }
                catch (Exception e) { throw new RuntimeException(e); }
                // A request authorized before revocation still has the older entity.
                // Saving unrelated help state must never restore its stale permission fields.
                tours.completeTour(cached, "dashboard", 1);
            });
        }
        User stored = reload(user); assertEquals(OrganizationAccess.REVOKED, stored.getOrganizationAccess());
        assertEquals(1, stored.getCompletedHelpTours().get("dashboard"));
    }

    @Test void passwordResetDoesNotInvertTheOrganizationThenUserLockOrder() throws Exception {
        User user = member(organization("Host"), true);
        CountDownLatch organizationLocked = new CountDownLatch(1), release = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var holder = pool.submit(() -> new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status -> {
                organizations.lock(user.getOrganization().getId()); organizationLocked.countDown();
                try { assertTrue(release.await(10, TimeUnit.SECONDS)); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new RuntimeException(e); }
            }));
            assertTrue(organizationLocked.await(10, TimeUnit.SECONDS));
            var reset = pool.submit(() -> passwords.resetPassword(user.getId()));
            try { assertThrows(java.util.concurrent.TimeoutException.class, () -> reset.get(250, TimeUnit.MILLISECONDS)); }
            finally { release.countDown(); }
            holder.get(10, TimeUnit.SECONDS);
            reset.get(10, TimeUnit.SECONDS);
        } finally { release.countDown(); }
        assertEquals(1, reload(user).getPasswordVersion());
    }

    @Test void informativeRoleUpdatePreservesAConcurrentPasswordResetAndItsTokenRevocation() throws Exception {
        User user = member(organization("Host"), true);
        String previousToken = jwt.generateAccessToken(user);
        CountDownLatch passwordChanged = new CountDownLatch(1), release = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var reset = pool.submit(() -> new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status -> {
                passwords.resetPassword(user.getId()); passwordChanged.countDown();
                try { assertTrue(release.await(10, TimeUnit.SECONDS)); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new RuntimeException(e); }
            }));
            assertTrue(passwordChanged.await(10, TimeUnit.SECONDS));
            var update = pool.submit(() -> service.ownRole(user, "Engineer"));
            try { assertThrows(TimeoutException.class, () -> update.get(200, TimeUnit.MILLISECONDS)); }
            finally { release.countDown(); }
            reset.get(10, TimeUnit.SECONDS); update.get(10, TimeUnit.SECONDS);
        } finally { release.countDown(); }
        User stored = reload(user);
        assertEquals(1, stored.getPasswordVersion()); assertTrue(stored.isPasswordChangeRequired());
        assertNotEquals("unused", stored.getPassword()); assertEquals("Engineer", stored.getInformativeRole());
        assertFalse(jwt.validateToken(previousToken, stored));
    }

    @Test void existingBearerTokenIsBlockedOnEveryDataRouteAfterRevocationAndWorksAfterRestoration() throws Exception {
        User admin = member(organization("Host"), true); User user = member(admin.getOrganization(), false);
        String token = jwt.generateAccessToken(user);
        http.perform(get("/api/v1/assessments").header("Authorization", "Bearer " + token)).andExpect(status().isOk());
        service.changeMember(admin, user.getId(), new MemberChange(OrganizationAccess.REVOKED, null, null));
        for (String route : List.of("/api/v1/assessments", "/api/v1/assessments/organization", "/api/v1/assessments/42",
                "/api/v1/assessments/42/logs", "/api/v1/evidence/42/download", "/api/v1/campaign-response/42",
                "/api/v1/campaign-response/42/evidence/1/download", "/api/v1/organizations/me/members")) {
            http.perform(get(route).header("Authorization", "Bearer " + token)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ORGANIZATION_ACCESS_REQUIRED"));
        }
        http.perform(get("/api/v1/user/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.organizationAccess").value("REVOKED"));
        http.perform(get("/api/v1/organizations/me").header("Authorization", "Bearer " + token)).andExpect(status().isOk());
        service.changeMember(admin, user.getId(), new MemberChange(OrganizationAccess.ACTIVE, null, null));
        http.perform(get("/api/v1/assessments").header("Authorization", "Bearer " + token)).andExpect(status().isOk());
    }
    @Test void organizationMembersReadAssessmentsAndLogsWithoutWriteOrOtherOrganizationAccess() throws Exception {
        User owner = member(organization("Host"), true); User reader = member(owner.getOrganization(), false);
        User stranger = member(organization("Other"), false);
        Assessment work = new Assessment(); work.setUser(owner); work.setStatus(AssessmentStatus.DRAFT); work = assessments.saveAndFlush(work);
        String readToken = jwt.generateAccessToken(reader); String otherToken = jwt.generateAccessToken(stranger);
        http.perform(get("/api/v1/assessments/" + work.getId()).header("Authorization", "Bearer " + readToken)).andExpect(status().isOk());
        http.perform(get("/api/v1/assessments/organization").header("Authorization", "Bearer " + readToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(work.getId()));
        http.perform(get("/api/v1/assessments/" + work.getId() + "/logs").header("Authorization", "Bearer " + readToken)).andExpect(status().isOk());
        http.perform(put("/api/v1/assessments/drafts/" + work.getId() + "/reset").header("Authorization", "Bearer " + readToken)).andExpect(status().isGone());
        http.perform(delete("/api/v1/assessments/" + work.getId()).header("Authorization", "Bearer " + readToken)).andExpect(status().isGone());
        http.perform(get("/api/v1/assessments/" + work.getId()).header("Authorization", "Bearer " + otherToken)).andExpect(status().isForbidden());
        http.perform(patch("/api/v1/organizations/me/members/" + owner.getId()).header("Authorization", "Bearer " + readToken)
            .contentType("application/json").content("{\"administrator\":true}" )).andExpect(status().isForbidden());
    }
    @Test void publicRegistrationAndPlatformCreationBothRequireAffiliation() throws Exception {
        http.perform(post("/api/v1/auth/register").contentType("application/json")
            .content("{\"email\":\"new@example.test\",\"name\":\"Name\",\"password\":\"password-123\"}" )).andExpect(status().isBadRequest());
        http.perform(post("/api/v1/auth/register").contentType("application/json")
            .content("{\"email\":\"new@example.test\",\"name\":\"Name\",\"password\":\"password-123\",\"organizationName\":\"Fresh\"}" )).andExpect(status().isOk());
        var request = new com.master_thesis.maturity_assessment.auth.dto.CreateUserRequest(); request.setEmail("created@example.test"); request.setName("Created");
        assertThrows(ResponseStatusException.class, () -> adminUsers.createUser(request));
        request.setOrganizationId(users.findByEmailIgnoreCase("new@example.test").orElseThrow().getOrganization().getId());
        User created = adminUsers.createUser(request); assertTrue(created.isEnabled());
        assertEquals(OrganizationAccess.REQUESTED, created.getOrganizationAccess()); assertFalse(created.isOrganizationAdministrator());
    }
    @Test void campaignEmailInvitationWaitsForRegistrationThenAttachesExactAccount() {
        User creator = member(organization("Host"), true); creator.setRole(UserRole.CURATOR); creator = users.saveAndFlush(creator);
        MaturityModel model = new MaturityModel(); model.setName("Campaign model"); model.setIsActive(true); model = models.saveAndFlush(model);
        var request = new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest();
        request.setName("Campaign"); request.setEndsAt(Instant.now().plusSeconds(3600)); request.setMaturityModelId(model.getId()); request.setParticipantEmails(List.of("future@example.test"));
        var created = campaigns.createCampaign(request, creator);
        assertFalse(users.existsByEmailIgnoreCase("future@example.test"));
        CampaignParticipant invited = participants.findByCampaignIdOrderByCreatedAtAsc(created.getId()).getFirst();
        assertNull(invited.getUser());
        User recipient = service.register(registration("future@example.test", null, "Recipient", null)); recipient = provisioning.approve(recipient.getId());
        User registeredRecipient=recipient;
        assertThrows(com.master_thesis.maturity_assessment.config.ResourceNotFoundException.class,
            () -> responses.openAssessment(created.getId(), registeredRecipient));
        assertEquals(recipient.getId(), participants.findById(invited.getId()).orElseThrow().getUser().getId());
        assertEquals(0, assessments.count()); // Legacy bookmarks never create work while reading.
        assertEquals("Recipient", reload(recipient).getOrganizationName());
    }

    User platformAdministrator() {
        User admin = member(organization("Rejection host"), true); admin.setRole(UserRole.ADMIN);
        return users.saveAndFlush(admin);
    }
    Long reviewCampaign(User admin, String email) {
        MaturityModel model = new MaturityModel(); model.setName("Rejection model"); model.setIsActive(true);
        model = models.saveAndFlush(model);
        var request = new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest();
        request.setName("Rejection campaign"); request.setEndsAt(Instant.now().plusSeconds(3600));
        request.setMaturityModelId(model.getId()); request.setParticipantEmails(List.of(email));
        return campaigns.createCampaign(request, admin).getId();
    }
    void assertClosed(Long campaign, Long account, User admin) throws Exception {
        CampaignParticipant row = participants.findByCampaignIdOrderByCreatedAtAsc(campaign).getFirst();
        assertEquals(account, row.getUser().getId()); assertTrue(row.isRecipientRejected());
        assertEquals(CampaignInvitationStatus.ACCOUNT_REJECTED, row.getInvitationStatus());
        assertEquals(1, campaigns.getCampaignResults(campaign, admin).getRequestedAssignmentCount());
        assertEquals(1, campaigns.getCampaignResults(campaign, admin).getInvitedPeopleCount());
        var detail = campaigns.getCampaign(campaign, admin).getParticipants().getFirst();
        assertNull(detail.getEmail()); assertEquals("Rejected account", detail.getDisplayName());
        String body = http.perform(get("/api/v1/campaigns/" + campaign)
            .header("Authorization", "Bearer " + jwt.generateAccessToken(admin)))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertFalse(body.contains(reload(users.findById(account).orElseThrow()).getEmail()));
        assertThrows(RuntimeException.class, () -> campaigns.reissueInvitation(campaign, row.getId(), admin));
        assertThrows(RuntimeException.class, () -> campaignAssignments.open(row.getId(), admin));
        assertThrows(RuntimeException.class, () -> campaignAssignments.decide(row.getId(), admin, true));
        assertEquals(0, assessments.count());
    }
    @Test void rejectionRetainsAccountAssignmentCountsAndAuditWhileReservingEmail() throws Exception {
        User admin = platformAdministrator();
        User pending = service.register(registration("pending@example.test", admin.getOrganization().getId(), null, null));
        Long campaign = reviewCampaign(admin, pending.getEmail());
        Long assignment = participants.findByCampaignIdOrderByCreatedAtAsc(campaign).getFirst().getId();
        // Historical token fixture: current login cannot issue credentials for pending accounts.
        var retainedToken = new com.master_thesis.maturity_assessment.auth.models.RefreshToken();
        retainedToken.setUser(pending); retainedToken.setToken(UUID.randomUUID().toString());
        retainedToken.setPasswordVersion(pending.getPasswordVersion()); retainedToken.setRevoked(false);
        retainedToken.setCreatedAt(new java.util.Date()); retainedToken.setExpiryDate(new java.util.Date(System.currentTimeMillis()+60000));
        String refresh = new org.springframework.transaction.support.TransactionTemplate(transactions).execute(status -> {
            entities.persist(retainedToken); return retainedToken.getToken();
        });
        String bearer = jwt.generateAccessToken(pending);
        http.perform(patch("/api/v1/admin/users/" + pending.getId() + "/reject")
            .header("Authorization", "Bearer " + jwt.generateAccessToken(admin))).andExpect(status().isOk());
        User stored = reload(pending); assertEquals(UserApprovalStatus.REJECTED, stored.getApprovalStatus());
        assertEquals(admin.getId(), stored.getRejectedByUserId()); assertNotNull(stored.getRejectedAt());
        assertEquals(1, stored.getPasswordVersion()); assertFalse(stored.isEnabled());
        assertTrue(participants.existsById(assignment)); assertClosed(campaign, pending.getId(), admin);
        assertFalse(refreshTokens.validateRefreshToken(refresh));
        http.perform(get("/api/v1/assessments").header("Authorization", "Bearer " + bearer)).andExpect(status().isUnauthorized());
        assertThrows(ResponseStatusException.class, () -> service.register(registration(" PENDING@EXAMPLE.TEST ", admin.getOrganization().getId(), null, null)));
        var create = new com.master_thesis.maturity_assessment.auth.dto.CreateUserRequest();
        create.setName("Replacement"); create.setEmail("PENDING@EXAMPLE.TEST"); create.setOrganizationId(admin.getOrganization().getId());
        assertThrows(ResponseStatusException.class, () -> adminUsers.createUser(create));
        assertThrows(ResponseStatusException.class, () -> provisioning.approve(pending.getId()));
        assertThrows(com.master_thesis.maturity_assessment.config.IllegalOperationException.class, () -> passwords.resetPassword(pending.getId()));
        http.perform(delete("/api/v1/admin/users/" + pending.getId()).header("Authorization", "Bearer " + jwt.generateAccessToken(admin)))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("DELETION_PREVIEW_REQUIRED"));
        http.perform(put("/api/v1/admin/users/" + pending.getId()).header("Authorization", "Bearer " + jwt.generateAccessToken(admin))
            .contentType("application/json").content("{\"email\":\"released@example.test\"}"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("REJECTED_ACCOUNT_RETAINED"));
        java.time.Instant decision = stored.getRejectedAt(); rejection.reject(pending.getId(), admin.getId());
        assertEquals(decision, reload(pending).getRejectedAt());
        var sent = new java.util.concurrent.atomic.AtomicBoolean(); delivery.deliver(pending.getEmail(), () -> sent.set(true)); assertFalse(sent.get());
    }
    @Test void emailOnlyRequestsAndLaterRequestsForRejectedRecipientsStayClosed() throws Exception {
        User admin = platformAdministrator(); Long campaign = reviewCampaign(admin, "future@example.test");
        User pending = service.register(registration("future@example.test", admin.getOrganization().getId(), null, null));
        assertEquals(pending.getId(),participants.findByCampaignIdOrderByCreatedAtAsc(campaign).getFirst().getUser().getId());
        rejection.reject(pending.getId(), admin.getId()); assertClosed(campaign, pending.getId(), admin);
        Long later = reviewCampaign(admin, pending.getEmail()); assertClosed(later, pending.getId(), admin);
        http.perform(get("/api/v1/admin/users?approvalStatus=REJECTED").header("Authorization", "Bearer " + jwt.generateAccessToken(admin)))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(pending.getId()));
    }
    @Test void legacyDeleteRequiresReviewAndDoesNotInterpretDeletionAsRejection() throws Exception {
        User admin = platformAdministrator();
        User pending = service.register(registration("removed@example.test", admin.getOrganization().getId(), null, null));
        http.perform(delete("/api/v1/admin/users/" + pending.getId()).header("Authorization", "Bearer " + jwt.generateAccessToken(admin)))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("DELETION_PREVIEW_REQUIRED"));
        assertEquals(UserApprovalStatus.PENDING, reload(pending).getApprovalStatus());
    }
    @Test void rejectionClosesPersonalCollaborationAndMembershipButPreservesOrganizationTargets() {
        User admin = platformAdministrator();
        User pending = service.register(registration("collaborator@example.test", admin.getOrganization().getId(), null, null));
        String membership = token(service.invite(admin, pending.getEmail()));
        Long campaign = reviewCampaign(admin, "other@example.test");
        Long model = campaigns.getCampaign(campaign, admin).getMaturityModelId();
        Long assessment = shared.create(admin, new com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Create(model,"Shared review",null)).getId();
        var grant = shared.invite(assessment, admin, new com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Invite(pending.getEmail(), null));
        var request = new com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest(); request.setName("Organization request");
        request.setMode(CampaignMode.SHARED_ORGANIZATION); request.setOrganizationIds(List.of(admin.getOrganization().getId()));
        request.setMaturityModelId(model); request.setEndsAt(Instant.now().plusSeconds(3600));
        Long organizationCampaign = campaigns.createCampaign(request, admin).getId();
        rejection.reject(pending.getId(), admin.getId());
        assertEquals(OrganizationInvitation.Status.ACCOUNT_REJECTED, service.preview(membership).status());
        assertThrows(ResponseStatusException.class, () -> service.accept(reload(pending), membership));
        assertEquals("ACCOUNT_REJECTED", jdbc.queryForObject("SELECT status FROM assessment_collaboration_grants WHERE id=?",String.class,grant.id()));
        assertThrows(ResponseStatusException.class, () -> shared.invite(assessment,admin,new com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Invite(pending.getEmail(),null)));
        var target = participants.findByCampaignIdOrderByCreatedAtAsc(organizationCampaign).getFirst();
        assertFalse(target.isRecipientRejected()); assertEquals(CampaignInvitationStatus.PENDING,target.getInvitationStatus());
        assertNotNull(campaignAssignments.decide(target.getId(),admin,true).getAssessmentId());
    }
    @Test void invitationWritersAndRejectionSerializeInBothOrders() throws Exception {
        User admin = platformAdministrator();
        User pending = service.register(registration("race@example.test",admin.getOrganization().getId(),null,null));
        CountDownLatch issued = new CountDownLatch(1), release = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var issuing = pool.submit(() -> new org.springframework.transaction.support.TransactionTemplate(transactions).execute(status -> {
                Long campaign = reviewCampaign(admin,pending.getEmail()); issued.countDown(); awaitReview(release); return campaign;
            }));
            assertTrue(issued.await(10,TimeUnit.SECONDS));
            var rejecting = pool.submit(() -> rejection.reject(pending.getId(),admin.getId()));
            try { assertThrows(TimeoutException.class, () -> rejecting.get(200,TimeUnit.MILLISECONDS)); }
            finally { release.countDown(); }
            Long campaign = issuing.get(15,TimeUnit.SECONDS); rejecting.get(15,TimeUnit.SECONDS); assertClosed(campaign,pending.getId(),admin);
        } finally { release.countDown(); }
        User next = service.register(registration("race-after@example.test",admin.getOrganization().getId(),null,null));
        CountDownLatch rejected = new CountDownLatch(1), finish = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var rejecting = pool.submit(() -> new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status -> {
                rejection.reject(next.getId(),admin.getId()); rejected.countDown(); awaitReview(finish);
            }));
            assertTrue(rejected.await(10,TimeUnit.SECONDS)); var issuing = pool.submit(() -> reviewCampaign(admin,next.getEmail()));
            try { assertThrows(TimeoutException.class, () -> issuing.get(200,TimeUnit.MILLISECONDS)); }
            finally { finish.countDown(); }
            rejecting.get(15,TimeUnit.SECONDS); assertClosed(issuing.get(15,TimeUnit.SECONDS),next.getId(),admin);
        } finally { finish.countDown(); }
    }
    @Test void approvalAndRejectionRaceMakesOneDecisionWithoutGrantingRejectedAccess() throws Exception {
        User admin = platformAdministrator(); User pending = service.register(registration("decision@example.test",admin.getOrganization().getId(),null,null));
        CountDownLatch start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var approve = pool.submit(() -> { start.await(); try { provisioning.approve(pending.getId()); return true; } catch(ResponseStatusException e) { return false; } });
            var reject = pool.submit(() -> { start.await(); try { rejection.reject(pending.getId(),admin.getId()); return true; } catch(ResponseStatusException e) { return false; } });
            start.countDown(); assertNotEquals(approve.get(15,TimeUnit.SECONDS),reject.get(15,TimeUnit.SECONDS));
        }
        User stored = reload(pending); assertNotEquals(UserApprovalStatus.PENDING,stored.getApprovalStatus());
        if(stored.getApprovalStatus()==UserApprovalStatus.REJECTED) assertFalse(stored.hasOrganizationDataAccess());
    }
    void awaitReview(CountDownLatch latch) {
        try { if(!latch.await(15,TimeUnit.SECONDS)) throw new AssertionError("Review transaction timed out"); }
        catch(InterruptedException e) { Thread.currentThread().interrupt(); throw new RuntimeException(e); }
    }

    @Test void rejectionAlsoSerializesWithTargetAdditionAndPersonalInvitationIssuance() throws Exception {
        User admin=platformAdministrator();Long campaign=reviewCampaign(admin,"other@example.test");
        Long model=campaigns.getCampaign(campaign,admin).getMaturityModelId();
        Long assessment=shared.create(admin,new com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Create(model,"Race",null)).getId();
        for(int operation=0;operation<3;operation++) {
            User pending=service.register(registration("writer-"+operation+"@example.test",admin.getOrganization().getId(),null,null));
            final int kind=operation;CountDownLatch written=new CountDownLatch(1),release=new CountDownLatch(1);
            try(var pool=Executors.newFixedThreadPool(2)) {
                var writer=pool.submit(()->new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status->{
                    if(kind==0) campaigns.addTargets(campaign,new CampaignService.Targets(List.of(pending.getEmail()),null),admin);
                    if(kind==1) shared.invite(assessment,admin,new com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Invite(pending.getEmail(),null));
                    if(kind==2) service.invite(admin,pending.getEmail());
                    written.countDown();awaitReview(release);
                }));
                assertTrue(written.await(10,TimeUnit.SECONDS));var reject=pool.submit(()->rejection.reject(pending.getId(),admin.getId()));
                try { assertThrows(TimeoutException.class,()->reject.get(200,TimeUnit.MILLISECONDS)); }
                finally { release.countDown(); }
                writer.get(15,TimeUnit.SECONDS);reject.get(15,TimeUnit.SECONDS);
            } finally { release.countDown(); }
            if(kind==0) assertTrue(participants.findByCampaignIdAndUserId(campaign,pending.getId()).orElseThrow().isRecipientRejected());
            if(kind==1) assertEquals("ACCOUNT_REJECTED",jdbc.queryForObject("SELECT status FROM assessment_collaboration_grants WHERE email=?",String.class,pending.getEmail()));
            if(kind==2) assertEquals("ACCOUNT_REJECTED",jdbc.queryForObject("SELECT status FROM organization_invitations WHERE email=?",String.class,pending.getEmail()));
        }
    }

    @Test void pendingPersonalInvitationsFollowAccountIdentityAcrossEmailChangesAndReuse() throws Exception {
        User admin=platformAdministrator(); User orgAdmin=member(organization("Recipient organization"),true);
        User intended=member(orgAdmin.getOrganization(),false);String originalAddress=intended.getEmail();
        String originalToken=jwt.generateAccessToken(intended);String membership=token(service.invite(orgAdmin,originalAddress));
        Long campaign=reviewCampaign(admin,originalAddress);Long model=campaigns.getCampaign(campaign,admin).getMaturityModelId();
        Long assessment=shared.create(admin,new com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Create(model,"Identity",null)).getId();
        var invitation=shared.invite(assessment,admin,new com.master_thesis.maturity_assessment.assessments.shared.SharedContracts.Invite(originalAddress,null));
        http.perform(put("/api/v1/admin/users/"+intended.getId()).header("Authorization","Bearer "+jwt.generateAccessToken(admin))
            .contentType("application/json").content("{\"email\":\"changed@example.test\"}")).andExpect(status().isOk());
        User replacement=service.register(registration(originalAddress,null,"Replacement organization",null));replacement=provisioning.approve(replacement.getId());
        User other=replacement;assertFalse(jwt.validateToken(originalToken,other));
        assertTrue(shared.incoming(reload(intended)).stream().anyMatch(i->i.id().equals(invitation.id())));
        assertTrue(shared.incoming(other).isEmpty());
        assertThrows(ResponseStatusException.class,()->shared.decide(invitation.id(),other,true));
        assertThrows(ResponseStatusException.class,()->service.accept(other,membership));
        assertThrows(ResponseStatusException.class,()->responses.openAssessment(campaign,other));
        shared.decide(invitation.id(),reload(intended),true);service.accept(reload(intended),membership);
        http.perform(get("/api/v1/assessments/"+assessment).header("Authorization","Bearer "+jwt.generateAccessToken(other)))
            .andExpect(status().isForbidden());
    }
}
