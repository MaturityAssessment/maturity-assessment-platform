package com.master_thesis.maturity_assessment.campaigns.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.Instant;
import java.util.List;

@Data
public class CreateCampaignRequest {

    @NotBlank
    @Size(max = 150)
    private String name;

    @NotNull
    @Future
    private Instant endsAt;

    @NotNull
    private Long maturityModelId;

    @Size(max = 1_000)
    private List<@NotBlank @Email @Size(max = 255) String> participantEmails;

    private com.master_thesis.maturity_assessment.campaigns.models.CampaignMode mode = com.master_thesis.maturity_assessment.campaigns.models.CampaignMode.INDIVIDUAL;

    @Size(max = 1_000)
    private List<@NotNull Long> organizationIds;
    private com.master_thesis.maturity_assessment.campaigns.services.CampaignProfileService.Selection profile;

}
