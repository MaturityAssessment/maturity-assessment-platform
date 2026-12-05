package com.master_thesis.maturity_assessment.auth.services;

import com.master_thesis.maturity_assessment.auth.dto.CreateUserRequest;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.auth.models.UserRole;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;

@Service
public class AdminUserService {
    @org.springframework.beans.factory.annotation.Autowired
    private AccountIdentityLock identities;
    private final UserRepository userRepository;
    private final AccountProvisioningService provisioning;

    public AdminUserService(UserRepository userRepository,
                            AccountProvisioningService provisioning) {
        this.provisioning = provisioning;
        this.userRepository = userRepository;
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.organizations.OrganizationService organizations;

    @Transactional
    public User createUser(CreateUserRequest request) {
        identities.registration();
        String email = com.master_thesis.maturity_assessment.organizations.OrganizationService.normalizeEmail(request.getEmail());
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new CodedResponseStatusException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "A user with this email already exists.");
        }

        User user = new User();
        user.setName(request.getName().trim());
        user.setEmail(email);

        user.setRole(request.getRole() == null ? UserRole.USER : request.getRole());
        user.setApprovalStatus(UserApprovalStatus.APPROVED);
        user.setPassword("!");
        organizations.associate(user, request.getOrganizationId(), request.getOrganizationName(), null);
        try {
            // Detect a concurrent duplicate before sending credentials. Mail failure rolls back the insert.
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            if (exception.getMostSpecificCause() instanceof java.sql.SQLException sql
                    && "23505".equals(sql.getSQLState())) {
                throw new CodedResponseStatusException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "A user with this email already exists.");
            }
            throw exception;
        }
        identities.bindRegistration(user, null);
        provisioning.issueWelcomeCredentials(user);
        return user;
    }
}
