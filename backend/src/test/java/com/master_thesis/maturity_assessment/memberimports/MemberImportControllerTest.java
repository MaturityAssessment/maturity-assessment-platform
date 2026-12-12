package com.master_thesis.maturity_assessment.memberimports;

import com.master_thesis.maturity_assessment.auth.models.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MemberImportControllerTest {
    private final MemberImportService service = mock(MemberImportService.class);
    private final User actor = new User();
    private MockMvc mvc;

    @BeforeEach void setup() {
        actor.setId(7L);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(actor, null, List.of()));
        mvc = MockMvcBuilders.standaloneSetup(new MemberImportController(service))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver()).build();
    }
    @AfterEach void clearContext() { SecurityContextHolder.clearContext(); }

    @Test void historyDefaultsToFirstPageAndForwardsStatusAndOffset() throws Exception {
        when(service.list(actor, null, true, 0, null)).thenReturn(List.of());
        when(service.list(actor, "APPLIED", true, 100, "PLATFORM_ADMIN")).thenReturn(List.of());
        mvc.perform(get("/api/v1/admin/member-imports")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store")).andExpect(content().json("[]"));
        mvc.perform(get("/api/v1/admin/member-imports").param("status", "APPLIED").param("offset", "100").param("origin", "PLATFORM_ADMIN"))
                .andExpect(status().isOk());
        verify(service).list(actor, null, true, 0, null);
        verify(service).list(actor, "APPLIED", true, 100, "PLATFORM_ADMIN");
    }

    @Test void malformedOffsetIsRejectedBeforeLoadingHistory() throws Exception {
        mvc.perform(get("/api/v1/admin/member-imports").param("offset", "not-a-number")).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test void countsReturnCompleteStatusAndOriginTotalsWithoutPaging() throws Exception {
        when(service.counts(actor)).thenReturn(List.of(
                new ImportContracts.BatchCount("SUBMITTED", "ORGANIZATION_ADMIN", 123),
                new ImportContracts.BatchCount("APPLIED", "PLATFORM_ADMIN", 204)));
        mvc.perform(get("/api/v1/admin/member-imports/counts")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$[0].count").value(123))
                .andExpect(jsonPath("$[1].origin").value("PLATFORM_ADMIN"));
        verify(service).counts(actor);
    }
}
