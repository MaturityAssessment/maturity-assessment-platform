package com.master_thesis.maturity_assessment.auth.models;

import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.type.SqlTypes;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import java.util.Collection;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.time.Instant;

@Data
@Entity
@org.hibernate.annotations.DynamicUpdate
@Table(name = "users")
public class User implements UserDetails {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private String email;

    @Column(name = "normalized_email", unique = true, insertable = false, updatable = false,
        columnDefinition = "varchar(255) generated always as (lower(btrim(email))) stored")
    private String normalizedEmail;

    private String password;

    @Column(name = "password_version", nullable = false)
    @ColumnDefault("0")
    private long passwordVersion = 0;

    @Column(name = "password_change_required", nullable = false)
    @ColumnDefault("false")
    private boolean passwordChangeRequired = false;

    @Column(name = "temporary_password_expires_at")
    private Instant temporaryPasswordExpiresAt;
    
    @Column(nullable = false)
    @ColumnDefault("false")
    private boolean profileCompletionRequired = false;

    @Column(nullable = false)
    @ColumnDefault("false")
    private boolean initialCredentialsPending = false;

    private String name;
    
    // Retained as migration provenance; API display derives from the organization.
    @Column(insertable = false, updatable = false)
    private String organizationName;

    @ManyToOne(optional = false)
    @JoinColumn(name = "organization_id", nullable = false, updatable = false)
    private com.master_thesis.maturity_assessment.organizations.Organization organization;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private com.master_thesis.maturity_assessment.organizations.OrganizationAccess organizationAccess =
            com.master_thesis.maturity_assessment.organizations.OrganizationAccess.REQUESTED;

    @Column(nullable = false)
    private boolean organizationAdministrator;

    @Column(nullable = false)
    private boolean organizationFounder;

    @Column(length = 255)
    private String informativeRole;

    private java.util.UUID memberImportBatchId;
    @Column(nullable = false)
    @ColumnDefault("false")
    private boolean importAdministratorRequested;

    public String getOrganizationName() {
        return organization == null ? organizationName : organization.getName();
    }

    public boolean canBrowseModels() {
        return isEnabled() && !passwordChangeRequired && !profileCompletionRequired
            && organization != null && !organization.isClosed();
    }

    public boolean hasOrganizationDataAccess() {
        return canBrowseModels() && organizationAccess ==
                com.master_thesis.maturity_assessment.organizations.OrganizationAccess.ACTIVE;
    }
    
    @Enumerated(EnumType.STRING)
    private UserRole role;

    @Enumerated(EnumType.STRING)
    @Column(name = "approval_status", nullable = false)
    private UserApprovalStatus approvalStatus = UserApprovalStatus.APPROVED;

    private Instant rejectedAt;
    // Actor ID snapshot: audit attribution must survive changes to the administrator.
    private Long rejectedByUserId;

    @Column(name = "help_balloons_enabled", nullable = false)
    private boolean helpBalloonsEnabled = true;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "completed_help_tours", nullable = false, columnDefinition = "jsonb")
    private Map<String, Integer> completedHelpTours = new LinkedHashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "dismissed_help_tour_prompts", nullable = false, columnDefinition = "jsonb")
    private Map<String, Integer> dismissedHelpTourPrompts = new LinkedHashMap<>();

    @OneToMany(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<RefreshToken> refreshTokens = new ArrayList<>();

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        List<GrantedAuthority> authorities = new ArrayList<>();
        
        // Hierarchical role permissions: higher roles inherit lower role permissions
        switch (role) {
            case ADMIN:
                authorities.add(new SimpleGrantedAuthority("ROLE_ADMIN"));
                authorities.add(new SimpleGrantedAuthority("ROLE_CURATOR"));
                authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
                break;
            case CURATOR:
                authorities.add(new SimpleGrantedAuthority("ROLE_CURATOR"));
                authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
                break;
            case USER:
                authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
                break;
        }
        
        return authorities;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return temporaryPasswordExpiresAt == null || Instant.now().isBefore(temporaryPasswordExpiresAt);
    }

    @Override
    public boolean isEnabled() {
        return approvalStatus == UserApprovalStatus.APPROVED;
    }
}
