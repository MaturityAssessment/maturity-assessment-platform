package com.master_thesis.maturity_assessment.auth.controllers;

import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.auth.dto.CompleteHelpTourRequest;
import com.master_thesis.maturity_assessment.auth.dto.UpdateHelpTourPreferencesRequest;
import com.master_thesis.maturity_assessment.auth.dto.UserDTO;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.models.UserApprovalStatus;
import com.master_thesis.maturity_assessment.auth.models.UserRole;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.auth.services.UserHelpTourService;
import com.master_thesis.maturity_assessment.auth.services.PasswordService;
import com.master_thesis.maturity_assessment.auth.services.AdminUserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserControllerTest {

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void savesRecommendationsForAuthenticatedUserAndReturnsPreference(boolean enabled) {
        UserRepository userRepository = mock(UserRepository.class);
        UserHelpTourService helpTourService = mock(UserHelpTourService.class);
        UserController controller = new UserController(userRepository, helpTourService, mock(PasswordService.class));
        User user = userWithHelpState();
        authenticate(user);
        User updated = userWithHelpState();
        updated.setHelpBalloonsEnabled(enabled);
        when(helpTourService.setRecommendationsEnabled(user, enabled)).thenReturn(updated);

        ResponseEntity<UserDTO> response = controller.updateHelpTourPreferences(new UpdateHelpTourPreferencesRequest(enabled));

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(enabled, response.getBody().isHelpBalloonsEnabled());
        assertEquals(user.getCompletedHelpTours(), response.getBody().getCompletedHelpTours());
        verify(helpTourService).setRecommendationsEnabled(user, enabled);
    }

    @Test
    void preferenceUpdateRejectsUnauthenticatedRequest() {
        UserController controller = new UserController(mock(UserRepository.class), mock(UserHelpTourService.class), mock(PasswordService.class));
        assertEquals(HttpStatus.UNAUTHORIZED,
                controller.updateHelpTourPreferences(new UpdateHelpTourPreferencesRequest(false)).getStatusCode());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"recommendationsEnabled\":null}"})
    void preferenceUpdateRequiresExplicitBoolean(String body) throws Exception {
        UserController controller = new UserController(mock(UserRepository.class), mock(UserHelpTourService.class), mock(PasswordService.class));
        org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(controller).build()
                .perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/v1/user/me/help-tour-preferences")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
    }

    @Test
    void preferenceEndpointPersistsFalseAndSerializesTheUpdatedAccount() throws Exception {
        UserRepository userRepository = mock(UserRepository.class);
        User user = userWithHelpState();
        authenticate(user);
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(java.util.Optional.of(user));
        var help = new UserHelpTourService(userRepository);
        org.springframework.test.util.ReflectionTestUtils.setField(help,"identities",mock(com.master_thesis.maturity_assessment.auth.services.AccountIdentityLock.class));
        org.springframework.test.util.ReflectionTestUtils.setField(help,"entities",mock(jakarta.persistence.EntityManager.class));
        UserController controller = new UserController(userRepository, help, mock(PasswordService.class));

        org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(controller).build()
                .perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/v1/user/me/help-tour-preferences")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"recommendationsEnabled\":false}"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.helpBalloonsEnabled").value(false))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.completedHelpTours.dashboard").value(1));
        assertEquals(false, user.isHelpBalloonsEnabled());
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void currentUserResponseIncludesHelpTourState() {
        UserRepository userRepository = mock(UserRepository.class);
        UserHelpTourService helpTourService = mock(UserHelpTourService.class);
        UserController controller = new UserController(userRepository, helpTourService, mock(PasswordService.class));
        User user = userWithHelpState();
        authenticate(user);
        when(userRepository.findByEmail(user.getEmail())).thenReturn(user);

        ResponseEntity<UserDTO> response = controller.getCurrentUser();

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertTrue(response.getBody().isHelpBalloonsEnabled());
        assertEquals(Map.of("dashboard", 1), response.getBody().getCompletedHelpTours());
        assertEquals(
                Map.of("assessment-module", 1),
                response.getBody().getDismissedHelpTourPrompts()
        );
    }

    @Test
    void completingTourUsesAuthenticatedPrincipalAndReturnsUpdatedState() {
        UserRepository userRepository = mock(UserRepository.class);
        UserHelpTourService helpTourService = mock(UserHelpTourService.class);
        UserController controller = new UserController(userRepository, helpTourService, mock(PasswordService.class));
        User authenticatedUser = userWithHelpState();
        authenticatedUser.setCompletedHelpTours(Map.of());
        User updatedUser = userWithHelpState();
        authenticate(authenticatedUser);

        CompleteHelpTourRequest request = new CompleteHelpTourRequest();
        request.setVersion(1);
        when(helpTourService.completeTour(authenticatedUser, "dashboard", 1))
                .thenReturn(updatedUser);

        ResponseEntity<UserDTO> response = controller.completeHelpTour(
                "dashboard",
                request
        );

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(Map.of("dashboard", 1), response.getBody().getCompletedHelpTours());
        verify(helpTourService).completeTour(authenticatedUser, "dashboard", 1);
    }

    @Test
    void completingTourRejectsUnauthenticatedRequest() {
        UserRepository userRepository = mock(UserRepository.class);
        UserHelpTourService helpTourService = mock(UserHelpTourService.class);
        UserController controller = new UserController(userRepository, helpTourService, mock(PasswordService.class));
        CompleteHelpTourRequest request = new CompleteHelpTourRequest();
        request.setVersion(1);

        ResponseEntity<UserDTO> response = controller.completeHelpTour(
                "dashboard",
                request
        );

        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
    }

    @Test
    void dismissingTourPromptUsesAuthenticatedPrincipalAndReturnsUpdatedState() {
        UserRepository userRepository = mock(UserRepository.class);
        UserHelpTourService helpTourService = mock(UserHelpTourService.class);
        UserController controller = new UserController(userRepository, helpTourService, mock(PasswordService.class));
        User authenticatedUser = userWithHelpState();
        authenticatedUser.setCompletedHelpTours(Map.of());
        authenticatedUser.setDismissedHelpTourPrompts(Map.of());
        User updatedUser = userWithHelpState();
        updatedUser.setCompletedHelpTours(Map.of());
        updatedUser.setDismissedHelpTourPrompts(Map.of("dashboard", 1));
        authenticate(authenticatedUser);

        CompleteHelpTourRequest request = new CompleteHelpTourRequest();
        request.setVersion(1);
        when(helpTourService.dismissPrompt(authenticatedUser, "dashboard", 1))
                .thenReturn(updatedUser);

        ResponseEntity<UserDTO> response = controller.dismissHelpTourPrompt(
                "dashboard",
                request
        );

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(
                Map.of("dashboard", 1),
                response.getBody().getDismissedHelpTourPrompts()
        );
        verify(helpTourService).dismissPrompt(authenticatedUser, "dashboard", 1);
    }

    @Test
    void adminUserResponseIncludesHelpTourState() {
        UserRepository userRepository = mock(UserRepository.class);
        AdminController controller = new AdminController(
                userRepository,
                mock(AssessmentRepository.class),
                mock(AdminUserService.class),
                mock(PasswordService.class)
        );
        User user = userWithHelpState();
        when(userRepository.findAll()).thenReturn(List.of(user));

        ResponseEntity<List<UserDTO>> response = controller.getAllUsers(null, null);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertTrue(response.getBody().get(0).isHelpBalloonsEnabled());
        assertEquals(
                Map.of("dashboard", 1),
                response.getBody().get(0).getCompletedHelpTours()
        );
        assertEquals(
                Map.of("assessment-module", 1),
                response.getBody().get(0).getDismissedHelpTourPrompts()
        );
    }

    private User userWithHelpState() {
        User user = new User();
        user.setId(17L);
        user.setEmail("person@example.com");
        user.setName("Person");
        user.setRole(UserRole.USER);
        user.setApprovalStatus(UserApprovalStatus.APPROVED);
        user.setHelpBalloonsEnabled(true);
        user.setCompletedHelpTours(Map.of("dashboard", 1));
        user.setDismissedHelpTourPrompts(Map.of("assessment-module", 1));
        return user;
    }

    private void authenticate(User user) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        user,
                        null,
                        user.getAuthorities()
                )
        );
    }
}
