package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.dto.OrganizationCampaignResponse;
import com.master_thesis.maturity_assessment.campaigns.models.*;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import com.master_thesis.maturity_assessment.organizations.OrganizationAuthorization;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service @RequiredArgsConstructor @Transactional(readOnly = true)
public class OrganizationCampaignService {
    private final CampaignParticipantRepository targets;
    private final CampaignPublicationRepository publications;
    private final AssessmentAccess access;
    private final CampaignProgressReader progress;

    public List<OrganizationCampaignResponse> list(User actor) {
        OrganizationAuthorization.requireDataAccess(actor);
        var rows = targets.organizationParticipation(actor.getOrganization().getId()).stream()
            .filter(p -> visible(p, actor)).toList();
        if (rows.isEmpty()) return List.of();
        var published = publications.findByCampaignIdIn(rows.stream().map(p -> p.getCampaign().getId()).distinct().toList())
            .stream().collect(Collectors.toMap(CampaignPublication::getCampaignId, Function.identity()));
        return rows.stream().map(p -> response(p, actor, published.get(p.getCampaign().getId()), false)).toList();
    }

    public OrganizationCampaignResponse detail(Long campaignId, Long assignmentId, User actor) {
        OrganizationAuthorization.requireDataAccess(actor);
        var row = targets.organizationParticipationInCampaign(campaignId, actor.getOrganization().getId()).stream()
            .filter(p -> assignmentId == null || p.getId().equals(assignmentId))
            .filter(p -> visible(p, actor)).findFirst()
            .orElseThrow(() -> new ResourceNotFoundException("Campaign not found"));
        return response(row, actor, publications.findById(campaignId).orElse(null), true);
    }

    private boolean visible(CampaignParticipant p, User actor) {
        return p.getCampaign().getKind() == CampaignKind.LEGACY_ARCHIVE
            || p.getInvitationStatus() != CampaignInvitationStatus.PENDING || actor.isOrganizationAdministrator();
    }

    private OrganizationCampaignResponse response(CampaignParticipant p, User actor, CampaignPublication publication, boolean includeProgress) {
        var c = p.getCampaign();
        var a = p.getAssessment();
        boolean available = a != null && access.canRead(a, actor);
        var counts = available && includeProgress
            ? progress.questionCounts(c.getMaturityModel(), List.of(a.getId())).get(a.getId()) : null;
        boolean canDecide = actor.isOrganizationAdministrator() && p.isIncluded()
            && p.getInvitationStatus() == CampaignInvitationStatus.PENDING
            && c.getKind() == CampaignKind.ORGANIZATION && c.getFinalizedAt() == null;
        String status = c.getKind() == CampaignKind.LEGACY_ARCHIVE ? "ARCHIVED"
            : c.getFinalizedAt() != null ? "COMPLETED" : CampaignPolicy.expired(c) ? "REVIEW" : "OPEN";
        return new OrganizationCampaignResponse(c.getId(), p.getId(), c.getName(), c.getDescription(),
            c.getKind().name(), status, c.getMaturityModel().getId(), c.getMaturityModel().getName(),
            c.getMaturityModel().getVersion(), c.getOriginalCreatorNameSnapshot(),
            c.getOriginalCreatorOrganizationNameSnapshot(), c.getCreatedAt(), c.getEndsAt(), c.getFinalizedAt(),
            c.getTargetProfile(), p.isIncluded(), p.getInvitationStatus().name(), p.getInvitationRound(),
            a != null, canDecide, available ? a.getId() : null, available ? a.getStatus().name() : null,
            available, available && access.permissions(a, actor).canEditResponses(),
            publication == null ? null : publication.getPublishedAt(),
            counts == null ? null : counts.answeredQuestionCount(), counts == null ? null : counts.totalQuestionCount());
    }
}
