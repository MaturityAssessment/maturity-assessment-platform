package com.master_thesis.maturity_assessment.maturity_models.dto;

import lombok.Data;
import com.master_thesis.maturity_assessment.maturity_models.models.EvidenceRequirement;
import java.util.List;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;

@Data
public class PracticeDTO {
    private String elementKey;
    private List<EvidenceRequirement> evidenceRequirements = new java.util.ArrayList<>();
    private Boolean requiresEvidence = false;
    private Long id; // Optional for creation, required for updates
    private Long moduleId; // FK to parent Module
    private String code; // Stable public code within the model

    private String name;
    private String description;
    private Double weight;
    private AggregationRule aggregationRule;
        private com.master_thesis.maturity_assessment.maturity_models.models.GatingRuleMetadata completionGatingMetadata;

    private Double minimumCoverage = 0.0;
    private Double minimumIncludedCount = 0.0;

    private List<com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule> childStateGatingRules = new java.util.ArrayList<>();

    private List<com.master_thesis.maturity_assessment.maturity_models.models.ConditionalGatingRule> conditionalGatingRules = new java.util.ArrayList<>();
    private List<com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit> scoreLimits = new java.util.ArrayList<>();

    private List<QuestionDTO> questions;
}
