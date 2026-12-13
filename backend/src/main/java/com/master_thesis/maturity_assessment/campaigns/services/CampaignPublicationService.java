package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.dto.PublicCampaignReport;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.config.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;

@Service @RequiredArgsConstructor
public class CampaignPublicationService {
    private final CampaignPublicationRepository publications;
    private final CampaignMutationGuard guard;
    private final CampaignService campaigns;

    @Transactional(readOnly = true)
    public PublicCampaignReport publicReport(Long id) {
        return publications.findById(id).map(CampaignPublication::getReport)
            .orElseThrow(() -> new ResourceNotFoundException("Published report not found"));
    }

    @Transactional
    public PublicCampaignReport preview(Long id, User actor) {
        var c = guard.lock(id, actor);
        return publications.findById(id).map(CampaignPublication::getReport).orElseGet(() -> project(c, actor, null));
    }

    @Transactional
    public PublicCampaignReport publish(Long id, User actor, Long revision) {
        var c = guard.lock(id, actor);
        CampaignMutationGuard.revision(c, revision);
        var existing = publications.findById(id);
        if (existing.isPresent()) return existing.get().getReport();
        var report = project(c, actor, Instant.now());
        var publication = new CampaignPublication();
        publication.setCampaignId(id); publication.setPublishedAt(report.publishedAt()); publication.setReport(report);
        return publications.save(publication).getReport();
    }

    private PublicCampaignReport project(Campaign c, User actor, Instant publishedAt) {
        if (c.getFrozenSummary() == null || (c.getFinalizedAt() == null && c.getKind() != CampaignKind.LEGACY_ARCHIVE))
            throw new CodedResponseStatusException(HttpStatus.CONFLICT, "CAMPAIGN_REPORT_NOT_FINAL",
                "Finalize the campaign before publishing its report.");
        var r = campaigns.getCampaignResults(c.getId(), actor);
        var metadata = c.getFrozenSummary().path("detail");
        String modelName = metadata.path("maturityModelName").asText(c.getMaturityModel().getName());
        Integer modelVersion = metadata.hasNonNull("maturityModelVersion")
            ? metadata.path("maturityModelVersion").asInt() : c.getMaturityModel().getVersion();
        return new PublicCampaignReport(1, c.getId(), c.getName(), c.getDescription(),
            modelName, modelVersion, c.getEndsAt(), c.getFinalizedAt(),
            publishedAt, r.getRequestedAssignmentCount(), r.getCompletedAssessmentCount(), r.getIncludedResultCount(),
            r.getWithheldResultCount(), r.getUnavailableResultCount(), r.getOverallAverage(),
            r.getMaturityLevels() == null ? List.of() : List.copyOf(r.getMaturityLevels()),
            r.getDimensions() == null ? List.of() : List.copyOf(r.getDimensions()),
            new com.master_thesis.maturity_assessment.maturity_models.services.MaturityScoringService().resolveMaxLevelNumber(c.getMaturityModel().getLevels()), r.getOverallNormalizedScore());
    }
}
