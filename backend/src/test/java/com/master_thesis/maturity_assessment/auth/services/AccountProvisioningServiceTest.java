package com.master_thesis.maturity_assessment.auth.services;

import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import com.master_thesis.maturity_assessment.config.GlobalExceptionHandler;
import com.master_thesis.maturity_assessment.organizations.Organization;
import com.master_thesis.maturity_assessment.organizations.OrganizationService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccountProvisioningServiceTest {
    @Test
    void approvalRetainsDeliveryCodeAndPendingAccountGuidanceWithoutLeakingCredentials() {
        for (String code : new String[]{"TEMPORARY_PASSWORD_EMAIL_UNAVAILABLE", "TEMPORARY_PASSWORD_EMAIL_FAILED"}) {
            var users = mock(UserRepository.class);
            var passwords = mock(PasswordService.class);
            var email = mock(PasswordEmailService.class);
            var service = new AccountProvisioningService(users, passwords, email, mock(EntityManager.class));
            ReflectionTestUtils.setField(service, "identities", mock(AccountIdentityLock.class));
            ReflectionTestUtils.setField(service, "organizations", mock(OrganizationService.class));
            User user = new User();
            user.setId(7L);
            user.setEmail("pending@example.test");
            user.setApprovalStatus(UserApprovalStatus.PENDING);
            user.setInitialCredentialsPending(true);
            Organization organization = new Organization();
            organization.setId(3L);
            user.setOrganization(organization);
            when(users.findById(7L)).thenReturn(Optional.of(user));
            when(users.findByIdForUpdate(7L)).thenReturn(Optional.of(user));
            when(passwords.assignTemporaryPassword(user)).thenReturn("temporary-secret");
            doThrow(new CodedResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, code, "Private delivery diagnostic"))
                    .when(email).sendWelcomePassword("pending@example.test", "temporary-secret");

            var error = assertThrows(CodedResponseStatusException.class, () -> service.approve(7L));
            assertEquals(code, error.getErrorCode());
            assertEquals(503, error.getStatusCode().value());
            assertTrue(error.getReason().contains("still awaiting approval"));
            assertFalse(error.getReason().contains("temporary-secret"));
            var response = new GlobalExceptionHandler().handleResponseStatusException(error);
            assertEquals(error.getStatusCode(), response.getStatusCode());
            assertEquals(code, response.getBody().getErrorCode());
            verify(users, never()).save(user);
        }
    }
}
