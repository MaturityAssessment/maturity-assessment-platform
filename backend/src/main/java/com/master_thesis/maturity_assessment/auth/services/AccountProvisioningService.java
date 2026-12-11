package com.master_thesis.maturity_assessment.auth.services;

import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class AccountProvisioningService {
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;
    private final UserRepository users;
    private final PasswordService passwords;
    private final PasswordEmailService email;
    private final EntityManager entityManager;

    // An email invitation is not an account. Registration supplies its fixed affiliation.
    @Transactional(readOnly = true)
    public User findInvitee(String address) {
        User user = users.findByEmailIgnoreCase(address.trim().toLowerCase(Locale.ROOT)).orElse(null);
        if (user != null) entityManager.refresh(user);
        return user;
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.organizations.OrganizationService organizations;

    public void issueWelcomeCredentials(User user) {
        String password = prepareWelcomeCredentials(user);
        users.saveAndFlush(user);
        email.sendWelcomePassword(user.getEmail(), password);
    }

    /** Prepare once in the accepted transaction. Bulk callers encrypt and queue the result. */
    public String prepareWelcomeCredentials(User user) {
        String password = passwords.assignTemporaryPassword(user);
        user.setInitialCredentialsPending(false);
        return password;
    }

    @Transactional
    public User approve(Long id) {
        identities.invitations();
        User observed = users.findById(id).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        organizations.lock(observed.getOrganization().getId());
        User user = users.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        entityManager.refresh(user);
        if (user.getApprovalStatus() != UserApprovalStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Account is not pending approval.");
        }
        user.setApprovalStatus(UserApprovalStatus.APPROVED);
        organizations.activateFounder(user);
        if (user.isInitialCredentialsPending()) {
            try {
                issueWelcomeCredentials(user);
            } catch (ResponseStatusException exception) {
                throw new CodedResponseStatusException(HttpStatus.valueOf(exception.getStatusCode().value()),
                        exception instanceof CodedResponseStatusException coded ? coded.getErrorCode() : "REQUEST_REJECTED",
                        "Credentials could not be emailed. The account is still awaiting approval; try again.");
            }
        }
        return users.save(user);
    }

    @Transactional
    public User completeProfile(Long id, String name, String organization) {
        identities.existingAccount(id);
        User user = users.findByIdForUpdate(id).orElseThrow();
        entityManager.refresh(user);
        user.setName(name.trim());
        if (organization != null && !organization.isBlank() && !organization.trim().equals(user.getOrganizationName())) {
            throw new CodedResponseStatusException(HttpStatus.CONFLICT, "ACCOUNT_AFFILIATION_FIXED", "Account affiliation is fixed; profile edits cannot change it.");
        }
        user.setProfileCompletionRequired(false);
        return users.save(user);
    }
}
