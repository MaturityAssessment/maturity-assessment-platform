package com.master_thesis.maturity_assessment.auth.deletion;

import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import java.util.List;
import org.springframework.http.HttpStatus;

public class DeletionReplacementException extends CodedResponseStatusException {
    private final List<Long> campaignIds;
    public DeletionReplacementException(java.util.Collection<Long> campaignIds) {
        super(HttpStatus.CONFLICT,"DELETION_REPLACEMENT_INVALID","Select an eligible replacement for each indicated campaign.");
        this.campaignIds=campaignIds.stream().sorted().toList();
    }
    public List<Long> getCampaignIds(){return campaignIds;}
}
