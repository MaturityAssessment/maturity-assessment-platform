package com.master_thesis.maturity_assessment.maturity_models.dto;

import lombok.Data;
import java.util.List;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;

@Data
public class ModuleDTO {
    private String elementKey;
    private Long id;
    private Long dimensionId; // FK to parent Dimension
    private String code; // Unique code within the model
    private String name;
    private String description;

    // Weighting factor for aggregation (optional, defaults to 1.0)
    private Boolean visible = true;
    private List<String> prerequisiteModuleCodes = new java.util.ArrayList<>();
    private List<String> coRequisiteModuleCodes = new java.util.ArrayList<>();
    private List<String> mutexModuleCodes = new java.util.ArrayList<>();
    // Informational badges only; no behavioral constraints.
    private Boolean mandatoryBadge = false;
    private List<String> reinforcesModuleCodes = new java.util.ArrayList<>();
    private List<String> substitutesModuleCodes = new java.util.ArrayList<>();
    private Double weight;
    private AggregationRule aggregationRule;
        private com.master_thesis.maturity_assessment.maturity_models.models.GatingRuleMetadata completionGatingMetadata;

    private Double minimumCoverage = 0.0;
    private Double minimumIncludedCount = 0.0;

    private List<com.master_thesis.maturity_assessment.maturity_models.models.ChildStateGatingRule> childStateGatingRules = new java.util.ArrayList<>();

    private List<com.master_thesis.maturity_assessment.maturity_models.models.ConditionalGatingRule> conditionalGatingRules = new java.util.ArrayList<>();
    private List<com.master_thesis.maturity_assessment.maturity_models.models.ScoreLimit> scoreLimits = new java.util.ArrayList<>();

    /** Display order within the dimension (0-based); derived from JSON array order on write. */
    private Integer sortOrder;

    private List<PracticeDTO> practices;
}
