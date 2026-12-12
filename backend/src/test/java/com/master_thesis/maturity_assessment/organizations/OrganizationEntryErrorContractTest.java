package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock;
import com.master_thesis.maturity_assessment.auth.services.AccountProvisioningService;
import com.master_thesis.maturity_assessment.auth.services.PasswordService;
import com.master_thesis.maturity_assessment.auth.services.PasswordEmailService;
import com.master_thesis.maturity_assessment.assessments.shared.PracticeSessionRepository;
import com.master_thesis.maturity_assessment.config.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class OrganizationEntryErrorContractTest {
    @Mock OrganizationRepository organizations;
    @Mock OrganizationInvitationRepository invitations;
    @Mock UserRepository users;
    @Mock PasswordEncoder passwords;
    @Mock EntityManager entities;
    @Mock ApplicationEventPublisher events;
    @Mock PracticeSessionRepository practiceSessions;
    @Mock AccountIdentityLock identities;
    @InjectMocks OrganizationService service;
    final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    Organization org;
    OrganizationInvitation invite;

    @BeforeEach void setup() {
        ReflectionTestUtils.setField(service, "identities", identities);
        org = new Organization(); org.setId(1L); org.setName("Authored organization");
        invite = new OrganizationInvitation(); invite.setOrganization(org); invite.setEmail("invited@example.test");
        invite.setExpiresAt(Instant.now().plusSeconds(3600));
    }
    RegistrationRequest registration(String password) {
        return new RegistrationRequest("invited@example.test", password, "Authored name", "New org", null, null, null);
    }
    @Test void adminDirectoryIncludesAllOrganizationsWithoutThePublicPickerLimit() {
        var records = java.util.stream.LongStream.rangeClosed(1, 55).mapToObj(id -> {
            Organization organization = new Organization();
            organization.setId(id); organization.setName("Organization " + id);
            if (id == 55) organization.setClosedAt(Instant.now());
            return organization;
        }).toList();
        when(organizations.findAll(any(org.springframework.data.domain.Sort.class))).thenReturn(records);
        var result = service.adminDirectory();
        assertEquals(55, result.size());
        assertEquals("Organization 55", result.getLast().name());
        assertTrue(result.getLast().closed());
        assertFalse(result.getFirst().closed());
    }
    void invitationLookup() {
        when(invitations.findByTokenHash(anyString())).thenReturn(Optional.of(invite));
        when(organizations.lock(1L)).thenReturn(Optional.of(org));
        when(invitations.lockByHash(anyString())).thenReturn(Optional.of(invite));
    }
    void rejected(Runnable operation, HttpStatus status, String code) {
        var failure = assertThrows(CodedResponseStatusException.class, operation::run);
        var response = handler.handleResponseStatusException(failure);
        assertEquals(status, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(code, response.getBody().getErrorCode());
    }
    @Test void duplicateEmailKeepsSignInRemedy() {
        when(users.existsByEmailIgnoreCase("invited@example.test")).thenReturn(true);
        rejected(() -> service.register(registration("chosen-password")), HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS");
        verify(users, never()).saveAndFlush(any());
    }
    @Test void byteLimitIsNotCharacterLimit() {
        rejected(() -> service.register(registration("á".repeat(37))), HttpStatus.BAD_REQUEST, "INVALID_NEW_PASSWORD");
    }
    @Test void existingOrganizationKeepsSelectExistingRemedy() {
        when(organizations.findByNormalizedName("New org")).thenReturn(Optional.of(org));
        rejected(() -> service.register(registration("chosen-password")), HttpStatus.CONFLICT, "ORGANIZATION_ALREADY_EXISTS");
    }
    @Test void uniqueOrganizationRaceKeepsSameRemedy() {
        when(organizations.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("race", new SQLException("unique", "23505")));
        rejected(() -> service.register(registration("chosen-password")), HttpStatus.CONFLICT, "ORGANIZATION_ALREADY_EXISTS");
    }
    @Test void uniqueEmailRaceKeepsSameRemedy() {
        when(organizations.saveAndFlush(any())).thenReturn(org);
        when(users.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("race", new SQLException("unique", "23505")));
        rejected(() -> service.register(registration("chosen-password")), HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS");
    }
    @Test void invitationSelectionAndExistingAccountHaveDistinctRemedies() {
        rejected(() -> service.associate(new User(), 1L, null, "token"), HttpStatus.BAD_REQUEST, "INVITATION_SELECTION_CONFLICT");
        invitationLookup(); invite.setRecipientUserId(7L);
        rejected(() -> service.associate(new User(), null, null, "token"), HttpStatus.CONFLICT, "INVITATION_EXISTING_ACCOUNT");
    }
    @Test void wrongEmailAndClosedInvitationsHaveDistinctRemedies() {
        invitationLookup();
        User user = new User(); user.setEmail("wrong@example.test");
        rejected(() -> service.associate(user, null, null, "token"), HttpStatus.FORBIDDEN, "INVITATION_WRONG_RECIPIENT");
        user.setEmail(invite.getEmail()); invite.setStatus(OrganizationInvitation.Status.REVOKED);
        rejected(() -> service.associate(user, null, null, "token"), HttpStatus.CONFLICT, "INVITATION_NOT_PENDING");
        invite.setStatus(OrganizationInvitation.Status.PENDING); invite.setExpiresAt(Instant.now().minusSeconds(1));
        rejected(() -> service.associate(user, null, null, "token"), HttpStatus.CONFLICT, "INVITATION_NOT_PENDING");
    }
    @Test void acceptingCannotChangeAccountOrAffiliation() {
        invitationLookup();
        User user = new User(); user.setId(2L); user.setEmail(invite.getEmail());
        Organization other = new Organization(); other.setId(3L); user.setOrganization(other);
        when(users.findByIdForUpdate(2L)).thenReturn(Optional.of(user));
        invite.setRecipientUserId(4L);
        rejected(() -> service.accept(user, "token"), HttpStatus.FORBIDDEN, "INVITATION_WRONG_RECIPIENT");
        invite.setRecipientUserId(2L);
        rejected(() -> service.accept(user, "token"), HttpStatus.CONFLICT, "ACCOUNT_AFFILIATION_FIXED");
        verify(users, never()).save(any());
    }
    @Test void invalidAndMissingInvitationsAreActionableAndStatusIsPreserved() {
        rejected(() -> service.preview(" "), HttpStatus.BAD_REQUEST, "INVALID_INVITATION");
        var failure = assertThrows(ResourceNotFoundException.class, () -> service.preview("missing"));
        var response = handler.handleResourceNotFoundException(failure);
        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertEquals("INVITATION_NOT_FOUND", response.getBody().getErrorCode());
        assertEquals("REQUEST_REJECTED", handler.handleResponseStatusException(
                new ResponseStatusException(HttpStatus.CONFLICT, "Other feature diagnostic")).getBody().getErrorCode());
    }
    @Test void profileCannotChangeAffiliationAndReturnsStableConflict() {
        User user = new User(); user.setOrganization(org);
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(user));
        var provisioning = new AccountProvisioningService(users, mock(PasswordService.class), mock(PasswordEmailService.class), entities);
        ReflectionTestUtils.setField(provisioning,"identities",identities);
        rejected(() -> provisioning.completeProfile(1L, "Authored name", "Another organization"), HttpStatus.CONFLICT, "ACCOUNT_AFFILIATION_FIXED");
        verify(users, never()).save(any());
    }
    User administrator() {
        User actor = new User(); actor.setId(1L); actor.setOrganization(org);
        actor.setOrganizationAccess(OrganizationAccess.ACTIVE); actor.setOrganizationAdministrator(true);
        when(organizations.lock(1L)).thenReturn(Optional.of(org));
        when(users.findById(1L)).thenReturn(Optional.of(actor));
        return actor;
    }
    @Test void lastAdministratorCannotBeDemotedOrLoseAccess() {
        User actor = administrator();
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(actor));
        when(users.countByOrganizationIdAndOrganizationAdministratorTrueAndOrganizationAccessAndApprovalStatus(
                1L, OrganizationAccess.ACTIVE, UserApprovalStatus.APPROVED)).thenReturn(1L);
        for (var change : java.util.List.of(
                new OrganizationContracts.MemberChange(null, false, "Unsaved role"),
                new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED, null, null),
                new OrganizationContracts.MemberChange(OrganizationAccess.DENIED, null, null))) {
            rejected(() -> service.changeMember(actor, 1L, change), HttpStatus.CONFLICT, "ORGANIZATION_LAST_ADMINISTRATOR");
        }
        assertTrue(actor.isOrganizationAdministrator());
        assertEquals(OrganizationAccess.ACTIVE, actor.getOrganizationAccess());
        assertNull(actor.getInformativeRole());
        verify(users, never()).saveAndFlush(any()); verifyNoInteractions(practiceSessions);
    }
    @Test void accountRemovalUsesTheSameLastAdministratorContract() {
        User actor = new User(); actor.setId(1L); actor.setOrganization(org);
        actor.setOrganizationAccess(OrganizationAccess.ACTIVE); actor.setOrganizationAdministrator(true);
        when(users.findById(1L)).thenReturn(Optional.of(actor));
        when(organizations.lock(1L)).thenReturn(Optional.of(org));
        when(users.countByOrganizationIdAndOrganizationAdministratorTrueAndOrganizationAccessAndApprovalStatus(
                1L, OrganizationAccess.ACTIVE, UserApprovalStatus.APPROVED)).thenReturn(1L);
        rejected(() -> service.guardAccountRemoval(1L), HttpStatus.CONFLICT, "ORGANIZATION_LAST_ADMINISTRATOR");
    }
    @Test void accessRemovalWithAnotherAdministratorStillInvalidatesSessionsAndPendingGrants() {
        User actor = administrator();
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(actor));
        when(users.countByOrganizationIdAndOrganizationAdministratorTrueAndOrganizationAccessAndApprovalStatus(
                1L, OrganizationAccess.ACTIVE, UserApprovalStatus.APPROVED)).thenReturn(2L);
        actor.setEmail(invite.getEmail());
        when(invitations.findByOrganizationIdAndEmailAndStatus(1L, invite.getEmail(), OrganizationInvitation.Status.PENDING))
                .thenReturn(java.util.List.of(invite));
        when(users.saveAndFlush(actor)).thenReturn(actor);
        var result = service.changeMember(actor, 1L, new OrganizationContracts.MemberChange(OrganizationAccess.REVOKED, null, " Authored role "));
        assertEquals(OrganizationAccess.REVOKED, result.access()); assertEquals("Authored role", result.informativeRole());
        assertEquals(OrganizationInvitation.Status.REVOKED, invite.getStatus());
        verify(practiceSessions).invalidateUser(1L);
    }
    @Test void reservedEmailAndOtherAffiliationHaveDifferentInvitationRemediesWithoutWrites() {
        User actor = administrator();
        User existing = new User(); existing.setApprovalStatus(UserApprovalStatus.REJECTED);
        when(users.findByEmailIgnoreCase(invite.getEmail())).thenReturn(Optional.of(existing));
        rejected(() -> service.invite(actor, " INVITED@example.test "), HttpStatus.CONFLICT, "INVITEE_EMAIL_RESERVED");
        existing.setApprovalStatus(UserApprovalStatus.APPROVED);
        Organization other = new Organization(); other.setId(2L); existing.setOrganization(other);
        rejected(() -> service.invite(actor, invite.getEmail()), HttpStatus.CONFLICT, "INVITEE_AFFILIATION_FIXED");
        verify(invitations, never()).saveAndFlush(any()); verifyNoInteractions(events);
    }
    @Test void reissueStillRevokesThePreviousLinkAndKeepsTheRecipient() {
        User actor = administrator();
        User existing = new User(); existing.setId(2L); existing.setOrganization(org);
        when(users.findByEmailIgnoreCase(invite.getEmail())).thenReturn(Optional.of(existing));
        when(invitations.findByOrganizationIdAndEmailAndStatus(1L, invite.getEmail(), OrganizationInvitation.Status.PENDING))
                .thenReturn(java.util.List.of(invite));
        var result = service.invite(actor, " INVITED@example.test ");
        assertEquals(invite.getEmail(), result.email()); assertEquals(org.getId(), result.organization().id());
        assertEquals(OrganizationInvitation.Status.PENDING, result.status()); assertNotNull(result.registrationUrl());
        assertEquals(OrganizationInvitation.Status.REVOKED, invite.getStatus());
        var saved = ArgumentCaptor.forClass(OrganizationInvitation.class);
        verify(invitations).saveAndFlush(saved.capture()); assertEquals(2L, saved.getValue().getRecipientUserId());
        verify(events).publishEvent(any(OrganizationInvitationMail.class));
    }
    @Test void administratorReconciliationKeepsDistinctRecoveryCodes() {
        when(organizations.lock(1L)).thenReturn(Optional.of(org));
        when(users.countByOrganizationIdAndOrganizationAdministratorTrueAndOrganizationAccessAndApprovalStatus(
                1L, OrganizationAccess.ACTIVE, UserApprovalStatus.APPROVED)).thenReturn(1L, 0L);
        rejected(() -> service.reconcileAdministrator(1L, 2L), HttpStatus.CONFLICT, "ORGANIZATION_ADMINISTRATOR_EXISTS");
        User pending = new User(); pending.setOrganization(org); pending.setApprovalStatus(UserApprovalStatus.PENDING);
        when(users.findByIdForUpdate(2L)).thenReturn(Optional.of(pending));
        rejected(() -> service.reconcileAdministrator(1L, 2L), HttpStatus.BAD_REQUEST, "ORGANIZATION_ADMINISTRATOR_INVALID");
        verify(users, never()).saveAndFlush(any());
    }
    @Test void publicEndpointSerializesTheStableCodeAndOriginalStatus() throws Exception {
        var http = MockMvcBuilders.standaloneSetup(new OrganizationPublicController(service))
                .setControllerAdvice(handler).build();
        http.perform(get("/api/v1/auth/organization-invitations/{token}", "x".repeat(129)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("INVALID_INVITATION"));
        http.perform(get("/api/v1/auth/organization-invitations/{token}", "missing"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.errorCode").value("INVITATION_NOT_FOUND"));
    }
}
