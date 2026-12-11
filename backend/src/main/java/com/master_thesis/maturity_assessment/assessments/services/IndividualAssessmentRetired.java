package com.master_thesis.maturity_assessment.assessments.services;

import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import org.springframework.http.HttpStatus;

/** No retired personal route may process content, files or create work. */
public final class IndividualAssessmentRetired {
    private IndividualAssessmentRetired() {}
    public static CodedResponseStatusException error() {
        return new CodedResponseStatusException(HttpStatus.GONE, "INDIVIDUAL_ASSESSMENTS_REMOVED", "Open the organization assessment to continue.");
    }
}
