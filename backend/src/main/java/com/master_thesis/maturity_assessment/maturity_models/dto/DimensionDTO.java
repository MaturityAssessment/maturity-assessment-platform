package com.master_thesis.maturity_assessment.maturity_models.dto;

import lombok.Data;
import java.util.List;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;

@Data
public class DimensionDTO {
    private String elementKey;
    private String id; // Optional for creation, required for updates

    private String name;
    private String description;
    private Double weight;
    private AggregationRule aggregationRule;
    private List<MappingRuleDTO> mappingRules;
        private com.master_thesis.maturity_assessment.maturity_models.models.GatingRuleMetadata completionGatingMetadata;

    private Double minimumCoverage = 0.0;
    private Double minimumIncludedCount = 0.0;

    private List<com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule> childStateGatingRules = new java.util.ArrayList<>();

    private List<com.master_thesis.maturity_assessment.maturity_models.models.ConditionalGatingRule> conditionalGatingRules = new java.util.ArrayList<>();
    private List<com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit> scoreLimits = new java.util.ArrayList<>();

    /** Display order within the model (0-based); derived from JSON array order on write. */
    private Integer sortOrder;

    private List<ModuleDTO> modules;
}
