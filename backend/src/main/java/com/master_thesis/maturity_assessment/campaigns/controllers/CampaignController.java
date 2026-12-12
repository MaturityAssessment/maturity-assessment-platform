package com.master_thesis.maturity_assessment.campaigns.controllers;

import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignDetailResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignInvitationResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignSummaryResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CampaignResultsResponse;
import com.master_thesis.maturity_assessment.campaigns.dto.CreateCampaignRequest;
import com.master_thesis.maturity_assessment.campaigns.services.CampaignService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/v1/campaigns")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
@PreAuthorize("hasAnyRole('CURATOR', 'ADMIN')")
public class CampaignController {

    private final CampaignService campaignService;
    private final com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService profiles;
    private final com.master_thesis.maturity_assessment.campaigns.services.CampaignPublicationService publications;

    @GetMapping("/{id}/publication-preview")
    public com.master_thesis.maturity_assessment.campaigns.dto.PublicCampaignReport publicationPreview(@PathVariable Long id) {
        return publications.preview(id, getCurrentUser());
    }
    public record Publish(Long revision) {}
    @PostMapping("/{id}/publication")
    public com.master_thesis.maturity_assessment.campaigns.dto.PublicCampaignReport publish(@PathVariable Long id, @RequestBody Publish request) {
        return publications.publish(id, getCurrentUser(), request.revision());
    }

    @GetMapping
    public ResponseEntity<List<CampaignSummaryResponse>> getMyCampaigns() {
        return ResponseEntity.ok(campaignService.getCampaignsCreatedBy(getCurrentUser()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<CampaignDetailResponse> getCampaign(@PathVariable Long id) {
        return ResponseEntity.ok(campaignService.getCampaign(id, getCurrentUser()));
    }

    @GetMapping("/{id}/results")
    public ResponseEntity<CampaignResultsResponse> getCampaignResults(@PathVariable Long id) {
        return ResponseEntity.ok(campaignService.getCampaignResults(id, getCurrentUser()));
    }

    @PostMapping
    public ResponseEntity<CampaignDetailResponse> createCampaign(
            @Valid @RequestBody CreateCampaignRequest request
    ) {
        CampaignDetailResponse created =
                campaignService.createCampaign(request, getCurrentUser());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteCampaign(@PathVariable Long id,@org.springframework.web.bind.annotation.RequestParam(required=false) Long revision) {
        campaignService.deleteCampaign(id, getCurrentUser(),revision);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{campaignId}/participants/{participantId}/invitation")
    public ResponseEntity<CampaignInvitationResponse> reissueInvitation(
            @PathVariable Long campaignId,
            @PathVariable Long participantId
    ) {
        return ResponseEntity.ok(
                campaignService.reissueInvitation(
                        campaignId,
                        participantId,
                        getCurrentUser()
                )
        );
    }

    @org.springframework.web.bind.annotation.ModelAttribute
    public void privateResponse(jakarta.servlet.http.HttpServletResponse response) { response.setHeader("Cache-Control", "no-store"); }

    @org.springframework.web.bind.annotation.PatchMapping("/{id}/deadline")
    public CampaignDetailResponse extend(@PathVariable Long id, @RequestBody CampaignService.Deadline request) {
        return campaignService.extend(id, request, getCurrentUser());
    }
    @PostMapping("/{id}/assignments/preview")
    public java.util.List<com.master_thesis.maturity_assessment.campaigns.dto.CampaignParticipantResponse> preview(@PathVariable Long id, @RequestBody CampaignService.Targets request) {
        return campaignService.preview(id, request, getCurrentUser());
    }
    @PostMapping("/{id}/assignments")
    public CampaignDetailResponse addTargets(@PathVariable Long id, @RequestBody CampaignService.Targets request) {
        return campaignService.addTargets(id, request, getCurrentUser());
    }

    @org.springframework.web.bind.annotation.PutMapping("/{id}/profile")
    public CampaignDetailResponse profile(@PathVariable Long id, @RequestBody com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Update request) {
        profiles.update(id, getCurrentUser(), request);
        return campaignService.getCampaign(id, getCurrentUser());
    }

    private final com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService lifecycle;
    @PostMapping("/{id}/assignments/{assignmentId}/remove")
    public CampaignDetailResponse remove(@PathVariable Long id,@PathVariable Long assignmentId,@RequestBody com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Revision request) {return lifecycle.remove(id,assignmentId,getCurrentUser(),request);}
    @PostMapping("/{id}/finalization-preview")
    public Object finalizationPreview(@PathVariable Long id) {return lifecycle.preview(id,getCurrentUser(),false);}
    @PostMapping("/{id}/finalize")
    public Object finalizeCampaign(@PathVariable Long id,@RequestBody com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Finalize request) {return lifecycle.finalizeCampaign(id,getCurrentUser(),request);}
    @PostMapping("/{id}/cleanup-preview")
    public Object cleanupPreview(@PathVariable Long id) {return lifecycle.preview(id,getCurrentUser(),true);}
    @PostMapping("/{id}/cleanup")
    public Object cleanup(@PathVariable Long id,@RequestBody com.master_thesis.maturity_assessment.campaigns.services.CampaignLifecycleService.Cleanup request) {return lifecycle.cleanup(id,getCurrentUser(),request);}

    private User getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof User user) {
            return user;
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not authenticated.");
    }
}
