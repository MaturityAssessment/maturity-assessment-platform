package com.master_thesis.maturity_assessment.campaigns.controllers;

import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.dto.OrganizationCampaignResponse;
import com.master_thesis.maturity_assessment.campaigns.services.OrganizationCampaignService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController @RequestMapping("/api/v1/organizations/me/campaigns") @RequiredArgsConstructor
public class OrganizationCampaignController {
    private final OrganizationCampaignService service;
    @ModelAttribute public void privateResponse(jakarta.servlet.http.HttpServletResponse response) { response.setHeader("Cache-Control", "no-store"); }
    @GetMapping public List<OrganizationCampaignResponse> list(@AuthenticationPrincipal User actor) { return service.list(actor); }
    @GetMapping("/{id}") public OrganizationCampaignResponse detail(@PathVariable Long id,
            @RequestParam(required = false) Long assignmentId, @AuthenticationPrincipal User actor) {
        return service.detail(id, assignmentId, actor);
    }
}
