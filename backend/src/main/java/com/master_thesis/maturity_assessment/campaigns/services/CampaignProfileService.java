package com.master_thesis.maturity_assessment.campaigns.services;

import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.repository.AssessmentRepository;
import com.master_thesis.maturity_assessment.assessments.shared.AssessmentAccess;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.campaigns.repository.CampaignRepository;
import com.master_thesis.maturity_assessment.maturity_models.models.*;
import com.master_thesis.maturity_assessment.maturity_models.models.TargetProfileConfiguration.*;
import com.master_thesis.maturity_assessment.config.IllegalOperationException;
import com.master_thesis.maturity_assessment.config.ResourceNotFoundException;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service @RequiredArgsConstructor
public class CampaignProfileService {
    public record Selection(String existingProfileId, TargetProfile customProfile) {}
    public record Update(long revision, Selection selection, Long managementRevision) { public Update(long revision,Selection selection){this(revision,selection,null);} }
    @org.springframework.beans.factory.annotation.Autowired private CampaignMutationGuard guard;
    private final CampaignRepository campaigns;
    private final AssessmentRepository assessments;
    private final AssessmentAccess access;
    private final EntityManager entities;

    public static TargetProfileConfiguration configuration(TargetProfile profile) {
        return profile == null ? null : new TargetProfileConfiguration(1, null, List.of(), List.of(profile));
    }
    public TargetProfile resolve(MaturityModel model, Selection selection) {
        if (selection == null) return null;
        if (selection.existingProfileId() != null && selection.customProfile() != null) throw invalid("Select an existing profile or define a new one.");
        if (selection.existingProfileId() != null) {
            if (model.getTargetProfiles() == null) throw invalid("This model version has no profiles.");
            return model.getTargetProfiles().profiles().stream().filter(p -> p.id().equals(selection.existingProfileId())).findFirst().orElseThrow(() -> invalid("Profile does not belong to the exact model version."));
        }
        TargetProfile p = selection.customProfile(); if (p == null) return null;
        if (p.name() == null || p.name().isBlank() || p.name().length() > 200 || p.description() != null && p.description().length() > 4000) throw invalid("Enter a profile name (up to 200 characters) and description (up to 4,000).");
        if (p.expectedLevel() != null && model.getLevels().stream().noneMatch(l -> p.expectedLevel().equals(l.getNumber()))) throw invalid("Expected maturity level must belong to this model version.");
        if (p.requirements() == null || p.requirements().size() > 2048) throw invalid("Invalid profile requirements.");
        Set<String> seen = new HashSet<>();
        for (Requirement r : p.requirements()) {
            if (r == null || !Set.of("dimension", "module").contains(Objects.toString(r.elementType(), "")) || r.minimumScore() == null || !Double.isFinite(r.minimumScore()) || r.minimumScore() < 0 || r.minimumScore() > 1) throw invalid("Target scores must be between 0 and 100 percent.");
            var dimension = model.getDimensions().stream().filter(d -> d.getDimensionId().equalsIgnoreCase(Objects.toString(r.dimensionCode(), ""))).findFirst().orElseThrow(() -> invalid("Unknown dimension target."));
            if ("dimension".equals(r.elementType()) ? r.moduleCode() != null : dimension.getModules().stream().noneMatch(m -> !Boolean.FALSE.equals(m.getVisible()) && m.getCode().equalsIgnoreCase(Objects.toString(r.moduleCode(), "")))) throw invalid("Unknown or hidden module target.");
            if (!seen.add((r.elementType()+"/"+r.dimensionCode()+"/"+r.moduleCode()).toLowerCase(Locale.ROOT))) throw invalid("Duplicate target requirement.");
        }
        return new TargetProfile("campaign-custom", p.name().trim(), p.description(), List.copyOf(p.requirements()), p.expectedLevel());
    }
    @Transactional
    public void update(Long campaignId, User actor, Update request) {
        var campaign = guard.lock(campaignId,actor);
        CampaignPolicy.requireMutable(campaign);
        CampaignMutationGuard.revision(campaign,request==null?null:request.managementRevision());
        if (!campaign.getCreatedBy().getId().equals(actor.getId())) throw new ResourceNotFoundException("Campaign not found");
        if (request == null || request.revision() != campaign.getProfileRevision()) throw new IllegalOperationException("CAMPAIGN_PROFILE_STALE", "Campaign profile changed. Refresh before saving.");
        List<Assessment> drafts = new ArrayList<>();
        for (Assessment a : assessments.findByCampaignIdOrderByCreatedAtDescIdDesc(campaignId)) {
            assessments.lockIdentity(a.getId()); entities.refresh(a);
            if (a.getStatus() != AssessmentStatus.DRAFT) throw new IllegalOperationException("CAMPAIGN_PROFILE_LOCKED", "Campaign profile is locked after the first assessment submission.");
            // Excluded/pending retained work must restore its original profile and saved state.
            if(a.getCampaignParticipant()==null || CampaignReportScope.accepted(a.getCampaignParticipant()))drafts.add(a);
        }
        access.lockActor(actor);
        TargetProfile profile = resolve(campaign.getMaturityModel(), request.selection());
        campaign.setTargetProfile(profile); campaign.setProfileRevision(campaign.getProfileRevision()+1);
        for (Assessment a : drafts) {
            a.setTargetProfile(profile); a.setProfiling(profile == null ? null : new AssessmentProfiling(true, Map.of(), profile.id(), profile.name()));
            a.setTargetProfileComparison(null); a.setMetadataRevision(a.getMetadataRevision()+1);
        }
    }
    private static IllegalOperationException invalid(String message) { return new IllegalOperationException("INVALID_CAMPAIGN_PROFILE", message); }
}
