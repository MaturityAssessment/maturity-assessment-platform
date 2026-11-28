package com.master_thesis.maturity_assessment.maturity_models.models;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import lombok.ToString;
import lombok.EqualsAndHashCode;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "dimensions")
@Data
@NoArgsConstructor
@AllArgsConstructor
@ToString(exclude = { "maturityModel", "modules", "mappingRules" })
@EqualsAndHashCode(exclude = { "maturityModel", "modules", "mappingRules" })
public class Dimension {

    /** Stable logical identity across immutable model versions; never a database primary key. */
    @org.hibernate.annotations.ColumnDefault("gen_random_uuid()::text")
    @Column(name = "element_key", nullable = false, length = 36)
    private String elementKey;

    @PrePersist
    void ensureElementKey() {
        if (elementKey == null) elementKey = java.util.UUID.randomUUID().toString();
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String dimensionId;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private Double weight = 1.0;

    @Enumerated(EnumType.STRING)
    @Column(name = "aggregation_rule", nullable = false, length = 32)
    private AggregationRule aggregationRule = AggregationRule.WEIGHTED_AVERAGE;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "maturity_model_id")
    private MaturityModel maturityModel;

    @OneToMany(mappedBy = "dimension", cascade = CascadeType.ALL, fetch = FetchType.LAZY, orphanRemoval = true)
    @OrderBy("sortOrder ASC")
    private List<Module> modules;

    @OneToMany(mappedBy = "dimension", cascade = CascadeType.ALL, fetch = FetchType.LAZY, orphanRemoval = true)
    @OrderBy("levelNumber ASC")
    private List<DimensionMappingRule> mappingRules;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "completion_gating_metadata", columnDefinition = "jsonb")
    private GatingRuleMetadata completionGatingMetadata;

    @Column(name = "minimum_coverage", nullable = false)
    private Double minimumCoverage = 0.0;

    @Column(name = "minimum_included_count", nullable = false)
    private Double minimumIncludedCount = 0.0;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "child_state_gating_rules", columnDefinition = "jsonb", nullable = false)
    private List<ChildStateGatingRule> childStateGatingRules = new java.util.ArrayList<>();

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "conditional_gating_rules", columnDefinition = "jsonb", nullable = false)
    private List<ConditionalGatingRule> conditionalGatingRules = new java.util.ArrayList<>();

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "score_limits", columnDefinition = "jsonb", nullable = false)
    private List<ScoreLimit> scoreLimits = new java.util.ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
