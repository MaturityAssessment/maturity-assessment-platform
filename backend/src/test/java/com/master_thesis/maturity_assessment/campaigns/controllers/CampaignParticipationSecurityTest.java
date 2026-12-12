package com.master_thesis.maturity_assessment.campaigns.controllers;

import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.campaigns.dto.PublicCampaignReport;
import com.master_thesis.maturity_assessment.campaigns.services.*;
import com.master_thesis.maturity_assessment.config.*;
import com.master_thesis.maturity_assessment.organizations.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import java.util.List;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {CampaignController.class, OrganizationCampaignController.class, PublicCampaignReportController.class}, properties = "jwt.secret=test-only-secret-key-at-least-32-bytes-long")
@Import({SecurityConfig.class, JwtAuthFilter.class, JwtUtils.class})
class CampaignParticipationSecurityTest {
    @Autowired MockMvc mvc;
    @Autowired JwtUtils jwt;
    @MockitoBean CampaignService campaigns;
    @MockitoBean CampaignProfileService profiles;
    @MockitoBean CampaignLifecycleService lifecycle;
    @MockitoBean CampaignPublicationService publications;
    @MockitoBean OrganizationCampaignService participation;
    @MockitoBean UserDetailsService users;

    User user(UserRole role) {
        User u = new User(); u.setId(3L); u.setEmail("member@example.test"); u.setRole(role);
        Organization o = new Organization(); o.setId(1L); u.setOrganization(o); u.setOrganizationAccess(OrganizationAccess.ACTIVE);
        when(users.loadUserByUsername(u.getEmail())).thenReturn(u); return u;
    }
    String bearer(User u) { return "Bearer " + jwt.generateAccessToken(u); }
    @Test void membersCanDiscoverParticipationButCannotReadOrMutateManagementEndpoints() throws Exception {
        var u = user(UserRole.USER); var token = bearer(u);
        mvc.perform(get("/api/v1/organizations/me/campaigns").header("Authorization", token)).andExpect(status().isOk());
        verify(participation).list(u);
        mvc.perform(get("/api/v1/campaigns").header("Authorization", token)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/campaigns/1/publication").header("Authorization", token).contentType("application/json").content("{\"revision\":0}")).andExpect(status().isUnauthorized());
        verifyNoInteractions(campaigns, publications);
    }
    @Test void curatorsReachResourceOwnershipChecks() throws Exception {
        var u = user(UserRole.CURATOR);
        mvc.perform(get("/api/v1/campaigns").header("Authorization", bearer(u))).andExpect(status().isOk());
        verify(campaigns).getCampaignsCreatedBy(u);
    }
    @Test void publishedReportsAreAccessibleWithoutAnAccountAndWithAnUnfinishedAccount() throws Exception {
        var report = new PublicCampaignReport(1, 1L, "Published benchmark", null, "Model", 1, null, null, null, 2, 1, 1, 0, 0, .8, List.of(), List.of());
        when(publications.publicReport(1L)).thenReturn(report);
        mvc.perform(get("/api/v1/public/campaign-reports/1")).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Published benchmark")).andExpect(jsonPath("$.participants").doesNotExist());
        var u = user(UserRole.USER); u.setPasswordChangeRequired(true); u.setOrganizationAccess(OrganizationAccess.REVOKED);
        mvc.perform(get("/api/v1/public/campaign-reports/1").header("Authorization", bearer(u))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/organizations/me/campaigns")).andExpect(status().isUnauthorized());
    }
}
