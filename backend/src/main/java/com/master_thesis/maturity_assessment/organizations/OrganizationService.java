package com.master_thesis.maturity_assessment.organizations;

import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import static com.master_thesis.maturity_assessment.organizations.OrganizationContracts.*;

@Service @RequiredArgsConstructor
public class OrganizationService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;
    private final OrganizationRepository organizations;
    private final OrganizationInvitationRepository invitations;
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final EntityManager entities;
    private final ApplicationEventPublisher events;
    private final com.master_thesis.maturity_assessment.assessments.shared.PracticeSessionRepository practiceSessions;
    @Value("${app.mail.frontend-base-url:http://localhost:3000/filipevm}")
    private String frontendBaseUrl;
    @Value("${app.organizations.invitation-days:7}")
    private int invitationDays;

    @Transactional(readOnly = true)
    public List<Summary> directory(String query) {
        return organizations.findByNameContainingIgnoreCaseOrderByNameAsc(
            query == null ? "" : query.trim(), PageRequest.of(0, 50)).stream().map(Summary::of).toList();
    }

    @Transactional(readOnly = true)
    public List<DirectoryEntry> adminDirectory() {
        return organizations.findAll(org.springframework.data.domain.Sort.by(
                org.springframework.data.domain.Sort.Order.asc("name").ignoreCase(),
                org.springframework.data.domain.Sort.Order.asc("id")))
                .stream().map(DirectoryEntry::of).toList();
    }
    @Transactional(readOnly = true)
    public long adminDirectoryCount() { return organizations.count(); }

    @Transactional
    public User register(RegistrationRequest request) {
        identities.registration();
        if (request.password() == null || request.password().length() < 12 || request.password().getBytes(StandardCharsets.UTF_8).length > 72)
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_NEW_PASSWORD", "Password must contain at least 12 characters and at most 72 UTF-8 bytes.");
        String email = normalizeEmail(request.email());
        if (users.existsByEmailIgnoreCase(email)) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "An account with this email already exists. Sign in to accept an invitation.");
        User user = new User();
        user.setEmail(email);
        user.setName(request.name().trim());
        user.setPassword(passwords.encode(request.password()));
        user.setRole(UserRole.USER);
        user.setApprovalStatus(UserApprovalStatus.PENDING);
        user.setInformativeRole(trim(request.informativeRole()));
        associate(user, request.organizationId(), request.organizationName(), request.invitationToken());
        User saved=identityWrite(() -> users.saveAndFlush(user), "EMAIL_ALREADY_EXISTS", "An account with this email already exists.");
        identities.bindRegistration(saved, request.invitationToken()==null ? null : hash(request.invitationToken()));
        return saved;
    }

    // Used by public registration and platform-admin provisioning. A platform role
    // never supplies organization approval for an existing organization.
    @Transactional
    public void associate(User user, Long organizationId, String organizationName, String token) {
        if (user.getOrganization() != null) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ACCOUNT_AFFILIATION_FIXED", "Account affiliation is fixed.");
        if (token != null && !token.isBlank()) {
            if (organizationId != null || organizationName != null && !organizationName.isBlank())
                throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "INVITATION_SELECTION_CONFLICT", "Use the invitation alone to select its organization.");
            OrganizationInvitation invite = lockInvitation(token);
            if (invite.getRecipientUserId()!=null) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "INVITATION_EXISTING_ACCOUNT", "This invitation belongs to an existing account.");
            requireInvitee(invite, user.getEmail());
            requirePending(invite);
            user.setOrganization(invite.getOrganization());
            user.setOrganizationAccess(OrganizationAccess.ACTIVE);
            resolve(invite, OrganizationInvitation.Status.ACCEPTED);
        } else if (organizationId != null) {
            if (organizationName != null && !organizationName.isBlank()) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ORGANIZATION_SELECTION_CONFLICT", "Select an organization or create one, not both.");
            user.setOrganization(lock(organizationId));
            user.setOrganizationAccess(OrganizationAccess.REQUESTED);
        } else {
            String name = trim(organizationName);
            if (name.isBlank() || name.length() > 255) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ORGANIZATION_REQUIRED", "An organization name or selection is required.");
            if (organizations.findByNormalizedName(name).isPresent())
                throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ORGANIZATION_ALREADY_EXISTS", "This organization already exists. Select it and request access.");
            Organization organization = new Organization(); organization.setName(name);
            user.setOrganization(identityWrite(() -> organizations.saveAndFlush(organization), "ORGANIZATION_ALREADY_EXISTS", "This organization already exists. Select it and request access."));
            user.setOrganizationFounder(true);
            if (user.isEnabled()) activateFounder(user);
        }
    }

    public void activateFounder(User user) {
        if (user.isOrganizationFounder() && user.isEnabled()) {
            user.setOrganizationAccess(OrganizationAccess.ACTIVE);
            user.setOrganizationAdministrator(true);
            user.setOrganizationFounder(false);
        }
    }

    @Transactional(readOnly = true)
    public Account account(User actor) {
        User user = current(actor);
        return new Account(Summary.of(user.getOrganization()), user.getOrganizationAccess(),
            user.isOrganizationAdministrator(), user.getInformativeRole());
    }

    @Transactional
    public Account ownRole(User actor, String role) {
        lock(actor.getOrganization().getId());
        User user = currentForUpdate(actor); user.setInformativeRole(trim(role));
        users.save(user);
        return new Account(Summary.of(user.getOrganization()), user.getOrganizationAccess(),
            user.isOrganizationAdministrator(), user.getInformativeRole());
    }

    @Transactional(readOnly = true)
    public List<Member> members(User actor) {
        User user = requireAdministrator(actor);
        return users.findByOrganizationIdOrderByNameAscIdAsc(user.getOrganization().getId()).stream().map(Member::of).toList();
    }

    @Transactional
    public Summary details(User actor, String name) {
        Organization org = lock(actor.getOrganization().getId()); requireAdministrator(actor);
        String normalized = name.trim();
        organizations.findByNormalizedName(normalized).filter(other -> !other.getId().equals(org.getId()))
            .ifPresent(other -> { throw conflict("This organization name is already in use."); });
        org.setName(normalized); return Summary.of(identityWrite(() -> organizations.saveAndFlush(org), "This organization name is already in use."));
    }

    @Transactional
    public Member changeMember(User actor, Long memberId, MemberChange change) {
        Organization org = lock(actor.getOrganization().getId()); requireAdministrator(actor);
        User member = users.findByIdForUpdate(memberId).orElseThrow(() -> new ResourceNotFoundException("Member not found"));
        entities.refresh(member);
        if (!org.getId().equals(member.getOrganization().getId())) throw forbidden("This member belongs to another organization.");
        boolean removesActiveAdmin = activeAdministrator(member) &&
            (Boolean.FALSE.equals(change.administrator()) || change.access() != null && change.access() != OrganizationAccess.ACTIVE);
        if (removesActiveAdmin) protectLastAdministrator(org.getId());
        if (change.access() == OrganizationAccess.REVOKED || change.access() == OrganizationAccess.DENIED) {
            for (OrganizationInvitation pending : invitations.findByOrganizationIdAndEmailAndStatus(
                    org.getId(), normalizeEmail(member.getEmail()), OrganizationInvitation.Status.PENDING)) {
                resolve(pending, OrganizationInvitation.Status.REVOKED);
            }
        }
        if (change.access() != null && change.access() != OrganizationAccess.ACTIVE) practiceSessions.invalidateUser(memberId);
        if (change.access() != null) member.setOrganizationAccess(change.access());
        if (change.administrator() != null) member.setOrganizationAdministrator(change.administrator());
        if (change.access() == OrganizationAccess.ACTIVE || change.access() == OrganizationAccess.DENIED
                || change.administrator() != null) member.setImportAdministratorRequested(false);
        if (change.informativeRole() != null) member.setInformativeRole(change.informativeRole().trim());
        return Member.of(users.saveAndFlush(member));
    }

    // Platform deletion/rejection must honor the same final-administrator invariant.
    @Transactional
    public void guardAccountRemoval(Long userId) {
        User initial = users.findById(userId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        lock(initial.getOrganization().getId()); entities.refresh(initial);
        if (activeAdministrator(initial)) protectLastAdministrator(initial.getOrganization().getId());
    }

    @Transactional
    public Member reconcileAdministrator(Long orgId, Long memberId) {
        lock(orgId);
        if (activeAdministratorCount(orgId) != 0) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ORGANIZATION_ADMINISTRATOR_EXISTS", "This organization already has an active administrator.");
        User member = users.findByIdForUpdate(memberId).orElseThrow(() -> new ResourceNotFoundException("Member not found"));
        entities.refresh(member);
        if (!member.getOrganization().getId().equals(orgId) || !member.isEnabled())
            throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "ORGANIZATION_ADMINISTRATOR_INVALID", "Select an approved member of this organization.");
        member.setOrganizationAccess(OrganizationAccess.ACTIVE); member.setOrganizationAdministrator(true);
        return Member.of(users.saveAndFlush(member));
    }

    @Transactional
    public Invitation invite(User actor, String address) {
        identities.invitations();
        Organization org = lock(actor.getOrganization().getId()); requireAdministrator(actor);
        String email = normalizeEmail(address);
        users.findByEmailIgnoreCase(email).ifPresent(existing -> {
            if (existing.getApprovalStatus() == UserApprovalStatus.REJECTED)
                throw new CodedResponseStatusException(HttpStatus.CONFLICT, "INVITEE_EMAIL_RESERVED", "This account registration was rejected; its email remains reserved.");
            if (!existing.getOrganization().getId().equals(org.getId()))
                throw new CodedResponseStatusException(HttpStatus.CONFLICT, "INVITEE_AFFILIATION_FIXED", "This account belongs to another organization and cannot be reassigned.");
        });
        // Reissuing explicitly revokes every previous pending grant, including expired ones.
        for (OrganizationInvitation old : invitations.findByOrganizationIdAndEmailAndStatus(org.getId(), email, OrganizationInvitation.Status.PENDING))
            resolve(old, old.getExpiresAt().isAfter(Instant.now()) ? OrganizationInvitation.Status.REVOKED : OrganizationInvitation.Status.EXPIRED);
        byte[] secret = new byte[32]; new SecureRandom().nextBytes(secret);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        OrganizationInvitation invite = new OrganizationInvitation(); invite.setOrganization(org); invite.setEmail(email);
        invite.setRecipientUserId(users.findByEmailIgnoreCase(email).map(User::getId).orElse(null));
        invite.setTokenHash(hash(token)); invite.setExpiresAt(Instant.now().plus(Duration.ofDays(Math.max(1, invitationDays))));
        invitations.saveAndFlush(invite);
        String baseUrl = frontendBaseUrl == null || frontendBaseUrl.isBlank() ? "http://localhost:3000/filipevm" : frontendBaseUrl.trim();
        String url = baseUrl.replaceAll("/+$", "") + "/register?invitation=" + token;
        events.publishEvent(new OrganizationInvitationMail(email, org.getName(), url, invite.getId(), invite.getRecipientUserId()));
        return view(invite, url);
    }

    @Transactional
    public List<Invitation> invitations(User actor) {
        lock(actor.getOrganization().getId()); User user = requireAdministrator(actor);
        return invitations.findByOrganizationIdOrderByCreatedAtDesc(user.getOrganization().getId()).stream()
            .map(invite -> { expire(invite); return view(invite, null); }).toList();
    }

    @Transactional
    public Invitation preview(String token) {
        identities.invitations();
        OrganizationInvitation invite = lockInvitation(token); expire(invite); return view(invite, null);
    }

    @Transactional
    public Invitation accept(User actor, String token) {
        identities.invitations();
        OrganizationInvitation invite = lockInvitation(token);
        User user = currentForUpdate(actor);
        if (user.getApprovalStatus() == UserApprovalStatus.REJECTED) throw new CodedResponseStatusException(HttpStatus.FORBIDDEN, "ACCOUNT_REJECTED", "Account registration was rejected.");
        if(invite.getRecipientUserId()!=null) {
            if(!invite.getRecipientUserId().equals(user.getId())) throw new CodedResponseStatusException(HttpStatus.FORBIDDEN, "INVITATION_WRONG_RECIPIENT", "This invitation belongs to another account.");
        } else requireInvitee(invite, user.getEmail());
        if (!user.getOrganization().getId().equals(invite.getOrganization().getId())) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ACCOUNT_AFFILIATION_FIXED", "Account affiliation is fixed. This invitation cannot move your account.");
        if (invite.getStatus() == OrganizationInvitation.Status.ACCEPTED) return view(invite, null);
        requirePending(invite);
        // A later revocation needs an explicit administrator restoration; an old accepted
        // invitation cannot be replayed to restore access.
        invite.setRecipientUserId(user.getId());
        user.setOrganizationAccess(OrganizationAccess.ACTIVE); users.save(user);
        resolve(invite, OrganizationInvitation.Status.ACCEPTED); return view(invite, null);
    }

    @Transactional
    public Invitation decline(String token) {
        identities.invitations();
        OrganizationInvitation invite = lockInvitation(token);
        if (invite.getStatus() == OrganizationInvitation.Status.DECLINED) return view(invite, null);
        requirePending(invite); resolve(invite, OrganizationInvitation.Status.DECLINED); return view(invite, null);
    }

    @Transactional
    public Invitation revoke(User actor, Long id) {
        lock(actor.getOrganization().getId()); User user = requireAdministrator(actor);
        OrganizationInvitation invite = invitations.findById(id).orElseThrow(() -> new ResourceNotFoundException("INVITATION_NOT_FOUND", "Invitation not found"));
        if (!invite.getOrganization().getId().equals(user.getOrganization().getId())) throw forbidden("Invitation belongs to another organization.");
        expire(invite);
        if (invite.getStatus() == OrganizationInvitation.Status.PENDING) resolve(invite, OrganizationInvitation.Status.REVOKED);
        return view(invite, null);
    }

    public Organization lock(Long id) {
        identities.invitations();
        Organization org = organizations.lock(id).orElseThrow(() -> new ResourceNotFoundException("ORGANIZATION_NOT_FOUND", "Organization not found"));
        if (org.isClosed()) throw new ResourceNotFoundException("ORGANIZATION_NOT_FOUND", "Organization not found");
        return org;
    }
    private OrganizationInvitation lockInvitation(String token) {
        if (token == null || token.length() > 128 || token.isBlank()) throw new CodedResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_INVITATION", "Invalid invitation.");
        OrganizationInvitation observed = invitations.findByTokenHash(hash(token))
            .orElseThrow(() -> new ResourceNotFoundException("INVITATION_NOT_FOUND", "Invitation not found"));
        lock(observed.getOrganization().getId());
        OrganizationInvitation invite = invitations.lockByHash(hash(token)).orElseThrow(); entities.refresh(invite); return invite;
    }
    private User current(User actor) {
        User user = users.findById(actor.getId()).orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        entities.refresh(user); return user;
    }
    private User currentForUpdate(User actor) {
        User user = users.findByIdForUpdate(actor.getId()).orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        entities.refresh(user); return user;
    }
    private User requireAdministrator(User actor) {
        User user = current(actor);
        if (!user.hasOrganizationDataAccess() || !user.isOrganizationAdministrator()) throw forbidden("Active organization administrator access is required.");
        return user;
    }
    private void protectLastAdministrator(Long id) {
        if (activeAdministratorCount(id) <= 1) throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ORGANIZATION_LAST_ADMINISTRATOR", "At least one active organization administrator must remain.");
    }
    private long activeAdministratorCount(Long id) {
        return users.countByOrganizationIdAndOrganizationAdministratorTrueAndOrganizationAccessAndApprovalStatus(id, OrganizationAccess.ACTIVE, UserApprovalStatus.APPROVED);
    }
    private boolean activeAdministrator(User user) { return user.hasOrganizationDataAccess() && user.isOrganizationAdministrator(); }
    private void requireInvitee(OrganizationInvitation invite, String email) {
        if (!invite.getEmail().equals(normalizeEmail(email))) throw new CodedResponseStatusException(HttpStatus.FORBIDDEN, "INVITATION_WRONG_RECIPIENT", "Use the invited email address.");
    }
    private void requirePending(OrganizationInvitation invite) {
        if (invite.getStatus() != OrganizationInvitation.Status.PENDING || !invite.getExpiresAt().isAfter(Instant.now()))
            throw new CodedResponseStatusException(HttpStatus.CONFLICT, "INVITATION_NOT_PENDING", "This invitation is no longer pending. Request a new invitation.");
    }
    private void expire(OrganizationInvitation invite) {
        if (invite.getStatus() == OrganizationInvitation.Status.PENDING && !invite.getExpiresAt().isAfter(Instant.now())) resolve(invite, OrganizationInvitation.Status.EXPIRED);
    }
    private void resolve(OrganizationInvitation invite, OrganizationInvitation.Status status) {
        invite.setStatus(status); invite.setResolvedAt(Instant.now()); invitations.save(invite);
    }
    private Invitation view(OrganizationInvitation invite, String url) {
        return new Invitation(invite.getId(), Summary.of(invite.getOrganization()), invite.getEmail(), invite.getStatus(), invite.getExpiresAt(), url);
    }
    private <T> T identityWrite(java.util.function.Supplier<T> operation, String message) {
        return identityWrite(operation, "REQUEST_REJECTED", message);
    }
    private <T> T identityWrite(java.util.function.Supplier<T> operation, String code, String message) {
        try { return operation.get(); }
        catch (org.springframework.dao.DataIntegrityViolationException failure) {
            if (failure.getMostSpecificCause() instanceof java.sql.SQLException sql && "23505".equals(sql.getSQLState()))
                throw new CodedResponseStatusException(HttpStatus.CONFLICT, code, message);
            throw failure;
        }
    }
    private static String trim(String value) { return value == null ? "" : value.trim(); }
    public static String normalizeEmail(String value) { return value.trim().toLowerCase(Locale.ROOT); }
    private static String hash(String token) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    private static ResponseStatusException forbidden(String message) { return new ResponseStatusException(HttpStatus.FORBIDDEN, message); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }
    private static ResponseStatusException badRequest(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
}
