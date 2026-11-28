package com.master_thesis.maturity_assessment.maturity_models.dto;

import com.master_thesis.maturity_assessment.maturity_models.models.BranchingRule;
import lombok.Data;
import java.util.List;

@Data
public class QuestionDTO {
    private String elementKey;
    private Long id; // Database primary key (unique identifier)
    private Long practiceId; // FK to parent Practice
    private String code; // Stable public code within the model
    private Integer sortOrder;

    private Double weight;
    private String text;
    private String type;
    private String help;
    private Long dependsOnQuestionId; // Reference to parent question ID (numeric) within same practice
    private String dependsOnQuestionCode; // Stable editor/API dependency reference
    private DependencyCondition dependencyCondition;
    private BranchingRule branchingRule;
    private Double hiddenScore;
    private Boolean required;
    private Boolean allowNotApplicable;
    private Double notApplicableScore;
    /** For boolean questions, the answer that receives normalized score 1. */
    private Boolean booleanCorrectAnswer;
    /** Options: multiple_choice uses normalized score; multiple_selection uses cumulative rawValue. */
    private List<QuestionChoiceDTO> choices;
    private Integer scalePointCount;
    private String scaleMinLabel;
    private String scaleMaxLabel;
    private Boolean scaleHighPointIsMaximum;
    /** Inclusive integer bounds and direction for numeric and percentage questions. */
    private Integer rangeMin;
    private Integer rangeMax;
    private Boolean rangeHighValueIsMaximum;
}
