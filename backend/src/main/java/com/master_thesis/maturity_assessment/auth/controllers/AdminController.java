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

import java.util.List;
import java.util.LinkedHashMap;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminController {

    private final UserRepository userRepository;
    private final AdminUserService adminUserService;
    private final PasswordService passwordService;

    public AdminController(UserRepository userRepository,
                           AdminUserService adminUserService,
                           PasswordService passwordService) {
        this.userRepository = userRepository;
        this.adminUserService = adminUserService;
        this.passwordService = passwordService;
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.services.AccountProvisioningService provisioning;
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
        
        identities.existingAccount(id);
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

    @org.springframework.beans.factory.annotation.Autowired
    private com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionService deletion;

    @PostMapping("/{id}/deletion-preview")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Preview> deletionPreview(@PathVariable Long id) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(deletion.preview(id, currentActorId()));
    }

    @GetMapping("/{id}/deletion-candidates")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Candidate>> deletionCandidates(
            @PathVariable Long id, @RequestParam(defaultValue="") String search) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(deletion.candidates(id, currentActorId(), search));
    }

    @PostMapping("/{id}/delete")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Outcome> deleteReviewed(
            @PathVariable Long id, @Valid @RequestBody com.master_thesis.maturity_assessment.auth.deletion.AccountDeletionContracts.Delete request) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(deletion.delete(id, currentActorId(), request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteUser(@PathVariable Long id) {
        throw new com.master_thesis.maturity_assessment.config.CodedResponseStatusException(
            org.springframework.http.HttpStatus.CONFLICT,"DELETION_PREVIEW_REQUIRED","Review account deletion before confirming it.");
    }

    @org.springframework.web.bind.annotation.ExceptionHandler(com.master_thesis.maturity_assessment.auth.deletion.DeletionReplacementException.class)
    public ResponseEntity<java.util.Map<String,Object>> invalidReplacements(com.master_thesis.maturity_assessment.auth.deletion.DeletionReplacementException failure) {
        return ResponseEntity.status(409).cacheControl(org.springframework.http.CacheControl.noStore()).body(java.util.Map.of(
            "errorCode",failure.getErrorCode(),"message",failure.getReason(),"campaignIds",failure.getCampaignIds()));
    }

    private long currentActorId() {
        User actor=getCurrentUser();
        if(actor==null)throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED);
        return actor.getId();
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
        dto.setMemberImportBatchId(user.getMemberImportBatchId());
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
