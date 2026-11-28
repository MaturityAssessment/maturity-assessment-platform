package com.master_thesis.maturity_assessment.auth.controllers;

import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.access.prepost.PreAuthorize;
import jakarta.validation.Valid;
import com.master_thesis.maturity_assessment.auth.dto.UserDTO;
import com.master_thesis.maturity_assessment.auth.dto.CreateUserRequest;
import com.master_thesis.maturity_assessment.auth.dto.UpdateUserRequest;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.auth.models.UserRole;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.services.PasswordService;
import com.master_thesis.maturity_assessment.auth.services.AdminUserService;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.assessments.models.Assessment;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;

import java.util.List;
import java.util.LinkedHashMap;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminController {

    private final UserRepository userRepository;
    private final AssessmentRepository assessmentRepository;
    private final AdminUserService adminUserService;
    private final PasswordService passwordService;

    public AdminController(UserRepository userRepository,
                           AssessmentRepository assessmentRepository,
                           AdminUserService adminUserService,
                           PasswordService passwordService) {
        this.userRepository = userRepository;
        this.assessmentRepository = assessmentRepository;
        this.adminUserService = adminUserService;
        this.passwordService = passwordService;
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountProvisioningService provisioning;
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.campaigns.repository.CampaignParticipantRepository participants;

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.organizations.OrganizationService organizations;

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountRejectionService rejection;
    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock identities;

    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> resetPassword(@PathVariable Long id) {
        passwordService.resetPassword(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<UserDTO>> getAllUsers(
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String approvalStatus) {

        List<User> users = userRepository.findAll();

        if (role != null && !role.isEmpty()) {
            try {
                UserRole roleEnum = UserRole.valueOf(role.toUpperCase());
                users = users.stream()
                    .filter(user -> user.getRole() == roleEnum)
                    .collect(Collectors.toList());
            } catch (IllegalArgumentException e) {
                return ResponseEntity.badRequest().build();
            }
        }

        if (approvalStatus != null && !approvalStatus.isEmpty()) {
            try {
                UserApprovalStatus approvalStatusEnum = UserApprovalStatus.valueOf(approvalStatus.toUpperCase());
                users = users.stream()
                    .filter(user -> user.getApprovalStatus() == approvalStatusEnum)
                    .collect(Collectors.toList());
            } catch (IllegalArgumentException e) {
                return ResponseEntity.badRequest().build();
            }
        }

        List<UserDTO> userDTOs = users.stream()
            .map(this::toUserDTO)
            .collect(Collectors.toList());

        return ResponseEntity.ok(userDTOs);
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserDTO> createUser(@Valid @RequestBody CreateUserRequest request) {
        return ResponseEntity.status(201).body(toUserDTO(adminUserService.createUser(request)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<UserDTO> updateUser(
            @PathVariable Long id,
            @RequestBody UpdateUserRequest request) {
        
        identities.invitations();
        User user = userRepository.findByIdForUpdate(id).orElse(null);
        if (user == null) {
            return ResponseEntity.notFound().build();
        }

        if (user.getApprovalStatus() == UserApprovalStatus.REJECTED) {
            throw new IllegalOperationException("REJECTED_ACCOUNT_RETAINED", "Rejected accounts retain their identity and reserved email.");
        }

        if (request.getPassword() != null) {
            throw new IllegalOperationException("PASSWORD_RESET_REQUIRED",
                    "Use the password reset endpoint to email a generated temporary password.");
        }

        // Update email if provided
        if (request.getEmail() != null && !request.getEmail().isEmpty()) {
            // Check if email is already taken by another user
            User existingUser = userRepository.findByEmailIgnoreCase(request.getEmail()).orElse(null);
            if (existingUser != null && !existingUser.getId().equals(id)) {
                return ResponseEntity.badRequest().build();
            }
            if (!user.getEmail().equalsIgnoreCase(request.getEmail().trim())) identities.closeUnboundInvitations(user.getEmail());
            user.setEmail(com.master_thesis.maturity_assessment.organizations.OrganizationService.normalizeEmail(request.getEmail()));
        }

        // Update role if provided
        if (request.getRole() != null) {
            user.setRole(request.getRole());
        }

        user = userRepository.save(user);

        return ResponseEntity.ok(toUserDTO(user));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<Void> deleteUser(@PathVariable Long id) {
        // Removal of a registration is rejection, including when it has no bound requests yet.
        // Take the exclusive barrier before any organization/user row lock.
        identities.rejection();
        User currentUser = getCurrentUser();
        if (currentUser == null) {
            return ResponseEntity.status(401).build();
        }

        // Prevent deleting yourself
        if (currentUser.getId().equals(id)) {
            return ResponseEntity.badRequest().build();
        }

        if (!userRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }

        User target = userRepository.findById(id).orElseThrow();
        if (target.getApprovalStatus() == UserApprovalStatus.PENDING) {
            rejection.reject(id, currentUser.getId());
            return ResponseEntity.ok().build();
        }
        if (target.getApprovalStatus() == UserApprovalStatus.REJECTED) {
            throw new IllegalOperationException("REJECTED_ACCOUNT_RETAINED", "Rejected accounts retain their identity and reserved email.");
        }

        organizations.guardAccountRemoval(id);

        if (participants.existsByUserId(id)) {
            throw new IllegalOperationException("USER_HAS_CAMPAIGN_MEMBERSHIPS",
                    "Users with campaign memberships cannot be deleted.");
        }
        List<Assessment> userAssessments = assessmentRepository.findByUserIdOrderByCreatedAtDescIdDesc(id);
        if (!userAssessments.isEmpty()) {
            assessmentRepository.deleteAll(userAssessments);
        }

        identities.closeUnboundInvitations(target.getEmail());
        userRepository.deleteById(id);
        return ResponseEntity.ok().build();
    }

    @PatchMapping("/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserDTO> approvePendingUser(@PathVariable Long id) {
        return ResponseEntity.ok(toUserDTO(provisioning.approve(id)));
    }

    @PatchMapping("/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<Void> rejectPendingUser(@PathVariable Long id) {
        User currentUser = getCurrentUser();
        if (currentUser == null) {
            return ResponseEntity.status(401).build();
        }

        if (currentUser.getId().equals(id)) {
            return ResponseEntity.badRequest().build();
        }

        rejection.reject(id, currentUser.getId());
        return ResponseEntity.ok().build();
    }

    private User getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof User) {
            return (User) authentication.getPrincipal();
        }
        return null;
    }

    private UserDTO toUserDTO(User user) {
        UserDTO dto = new UserDTO();
        dto.setId(user.getId());
        dto.setProfileCompletionRequired(user.isProfileCompletionRequired());
        dto.setPasswordChangeRequired(user.isPasswordChangeRequired());
        dto.setEmail(user.getEmail());
        dto.setName(user.getName());
        dto.setOrganizationName(user.getOrganizationName());
        dto.setOrganizationId(user.getOrganization() == null ? null : user.getOrganization().getId());
        dto.setOrganizationAccess(user.getOrganizationAccess());
        dto.setOrganizationAdministrator(user.isOrganizationAdministrator());
        dto.setInformativeRole(user.getInformativeRole());
        dto.setRole(user.getRole());
        dto.setApprovalStatus(user.getApprovalStatus());
        dto.setRejectedAt(user.getRejectedAt()); dto.setRejectedByUserId(user.getRejectedByUserId());
        dto.setHelpBalloonsEnabled(user.isHelpBalloonsEnabled());
        dto.setCompletedHelpTours(
                user.getCompletedHelpTours() == null
                        ? new LinkedHashMap<>()
                        : new LinkedHashMap<>(user.getCompletedHelpTours())
        );
        dto.setDismissedHelpTourPrompts(
                user.getDismissedHelpTourPrompts() == null
                        ? new LinkedHashMap<>()
                        : new LinkedHashMap<>(user.getDismissedHelpTourPrompts())
        );
        return dto;
    }
}
