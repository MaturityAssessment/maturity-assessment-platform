package com.master_thesis.maturity_assessment.campaigns.controllers;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignParticipantResponse;
import com.master_thesis.maturity_assessment.campaigns.services.CampaignAssignmentService;
import com.master_thesis.maturity_assessment.assessments.dto.AssessmentResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import java.util.List;

@RestController @RequestMapping("/api/v1/campaign-assignments") @RequiredArgsConstructor
public class CampaignAssignmentController {
    private final CampaignAssignmentService service;
    @ModelAttribute public void privateResponse(jakarta.servlet.http.HttpServletResponse response) { response.setHeader("Cache-Control", "no-store"); }
    @GetMapping public List<CampaignParticipantResponse> incoming(@AuthenticationPrincipal User actor) { return service.incoming(actor); }
    public record Decision(Integer invitationRound) {}
    @PostMapping("/{id}/accept") public CampaignParticipantResponse accept(@PathVariable Long id, @AuthenticationPrincipal User actor, @RequestBody Decision request) { return service.decide(id, actor, true, request.invitationRound()); }
    @PostMapping("/{id}/decline") public CampaignParticipantResponse decline(@PathVariable Long id, @AuthenticationPrincipal User actor, @RequestBody Decision request) { return service.decide(id, actor, false, request.invitationRound()); }
    @PostMapping("/{id}/open") public AssessmentResponse open(@PathVariable Long id, @AuthenticationPrincipal User actor) { return service.open(id, actor); }
}
