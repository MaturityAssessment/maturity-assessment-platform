package com.master_thesis.maturity_assessment.campaigns.controllers;

import com.master_thesis.maturity_assessment.campaigns.dto.PublicCampaignReport;
import com.master_thesis.maturity_assessment.campaigns.services.CampaignPublicationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/v1/public/campaign-reports") @RequiredArgsConstructor
public class PublicCampaignReportController {
    private final CampaignPublicationService service;
    @GetMapping("/{id}") public PublicCampaignReport report(@PathVariable Long id) { return service.publicReport(id); }
}
