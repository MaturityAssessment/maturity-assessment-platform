package com.master_thesis.maturity_assessment.auth.services;

import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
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
    private final UserRepository users;
    private final PasswordService passwords;
    private final PasswordEmailService email;
    private final EntityManager entityManager;

    // An email invitation is not an account. Registration supplies its fixed affiliation.
    public User findInvitee(String address) {
        return users.findByEmailIgnoreCase(address.trim().toLowerCase(Locale.ROOT)).orElse(null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.organizations.OrganizationService organizations;

    public void issueWelcomeCredentials(User user) {
        String password = passwords.assignTemporaryPassword(user);
        user.setInitialCredentialsPending(false);
        users.saveAndFlush(user);
        email.sendWelcomePassword(user.getEmail(), password);
    }

    @Transactional
    public User approve(Long id) {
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
                throw new ResponseStatusException(exception.getStatusCode(),
                        "Credentials could not be emailed. The account is still awaiting approval; try again.");
            }
        }
        return users.save(user);
    }

    @Transactional
    public User completeProfile(Long id, String name, String organization) {
        User user = users.findByIdForUpdate(id).orElseThrow();
        user.setName(name.trim());
        if (organization != null && !organization.isBlank() && !organization.trim().equals(user.getOrganizationName())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Account affiliation is fixed; profile edits cannot change it.");
        }
        user.setProfileCompletionRequired(false);
        return users.save(user);
    }
}
