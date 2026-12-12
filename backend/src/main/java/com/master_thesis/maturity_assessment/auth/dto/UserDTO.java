package com.master_thesis.maturity_assessment.auth.dto;

import lombok.Getter;
import lombok.Setter;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.auth.models.UserRole;

import java.util.Map;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class UserDTO {
    private Long organizationId;
    private com.master_thesis.maturity_assessment.organizations.OrganizationAccess organizationAccess;
    private boolean organizationAdministrator;
    private String informativeRole;
    private Long id;
    private String email;
    private boolean profileCompletionRequired;
    private String name;
    private String organizationName;
    private UserRole role;
    private UserApprovalStatus approvalStatus;
    private java.time.Instant rejectedAt;
    private Long rejectedByUserId;
    private boolean helpBalloonsEnabled;
    private Map<String, Integer> completedHelpTours;
    private Map<String, Integer> dismissedHelpTourPrompts;
    private boolean passwordChangeRequired;
    private java.util.UUID memberImportBatchId;
}
