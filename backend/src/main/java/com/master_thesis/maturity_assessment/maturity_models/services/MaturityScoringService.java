package com.master_thesis.maturity_assessment.maturity_models.services;

import com.master_thesis.maturity_assessment.maturity_models.models.MaturityLevel;
import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;
import com.master_thesis.maturity_assessment.maturity_models.models.DimensionMappingRule;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.ArrayList;
import java.math.BigDecimal;
import java.math.RoundingMode;

@Service
public class MaturityScoringService {

    private static final int DEFAULT_MAX_LEVEL_NUMBER = 5;

    public double roundAndClampNormalized(double score) {
        if (!Double.isFinite(score)) {
            return 0.0;
        }
        double clamped = Math.max(0.0, Math.min(1.0, score));
        return BigDecimal.valueOf(clamped).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static final String[] GLOBAL_LEVEL_NAMES = {
        "Not Implemented",
        "Initial",
        "Managed",
        "Defined",
        "Optimised"
    };

    /**
     * Aggregates scores according to a model rule. A missing rule is treated as
     * weighted average so models created before aggregation rules retain their
     * closest scoring behavior.
     */
    public double aggregate(List<Double> scores, List<Double> weights, AggregationRule rule) {
        if (scores == null || scores.isEmpty()) {
            return 0.0;
        }

        List<Double> finiteScores = new ArrayList<>();
        List<Double> alignedWeights = new ArrayList<>();
        for (int index = 0; index < scores.size(); index++) {
            Double score = scores.get(index);
            if (score == null || !Double.isFinite(score)) {
                continue;
            }
            finiteScores.add(score);
            Double weight = weights != null && index < weights.size() ? weights.get(index) : null;
            alignedWeights.add(weight != null && Double.isFinite(weight) && weight >= 0.0 ? weight : 1.0);
        }
        if (finiteScores.isEmpty()) {
            return 0.0;
        }

        return CanonicalScore.aggregate(finiteScores.stream().map(CanonicalScore::of).toList(), alignedWeights, rule).value();
    }

    /**
     * Legacy default when no model levels are loaded (should be rare after DB backfill).
     */
    public int getMaxLevelNumber() {
        return DEFAULT_MAX_LEVEL_NUMBER;
    }

    /**
     * Highest level number from the model's scale, or 5 if none are defined.
     */
    public int resolveMaxLevelNumber(List<MaturityLevel> levels) {
        if (levels == null || levels.isEmpty()) {
            return DEFAULT_MAX_LEVEL_NUMBER;
        }
        return levels.stream()
                .map(MaturityLevel::getNumber)
                .filter(n -> n != null && n > 0)
                .max(Integer::compareTo)
                .orElse(DEFAULT_MAX_LEVEL_NUMBER);
    }

    /**
     * Converts a weighted average score (1-N scale) to a 0-100 percentage.
     *
     * @param averageScore   the weighted average on the 1-N scale
     * @param maxLevelNumber the highest maturity level number in the model (e.g. 5)
     * @return percentage score clamped to 0-100
     */
    public double normalizeToPercentage(double averageScore, int maxLevelNumber) {
        if (maxLevelNumber <= 1) {
            return 0.0;
        }
        double percentage = (averageScore - 1.0) / (maxLevelNumber - 1.0) * 100.0;
        percentage = Math.max(0.0, Math.min(100.0, percentage));
        return Math.round(percentage * 10.0) / 10.0;
    }

    /**
     * Maps a 0-100 percentage to a level index 1..n using equal-width bands.
     * <p>
     * {@code level = min(n, max(1, ceil(p/100 * n)))} with 0% mapping to level 1.
     */
    public int mapScoreToLevel(double percentageScore, int n) {
        if (n <= 1) {
            return 1;
        }
        double clamped = Math.max(0.0, Math.min(100.0, percentageScore));
        int raw = (int) Math.ceil(clamped / 100.0 * n);
        if (raw < 1) {
            raw = 1;
        }
        return Math.min(n, raw);
    }

    /**
     * Applies a dimension's configurable minimum-score thresholds. The rule with
     * the greatest threshold not exceeding the normalized score wins.
     * Missing rules retain the legacy equal-width behavior.
     */
    public int mapNormalizedScoreToLevel(
            double normalizedScore,
            List<DimensionMappingRule> mappingRules,
            int levelCount) {
        return CanonicalScore.of(normalizedScore).level(mappingRules, levelCount);
    }

    /**
     * @deprecated Use {@link #mapScoreToLevel(double, int)} with the model's level count.
     */
    @Deprecated
    public int mapScoreToLevel(double percentageScore) {
        return mapScoreToLevel(percentageScore, DEFAULT_MAX_LEVEL_NUMBER);
    }

    /**
     * Looks up the maturity level name by level number from global defaults.
     */
    public String getLevelName(int levelNumber) {
        if (levelNumber >= 1 && levelNumber <= GLOBAL_LEVEL_NAMES.length) {
            return GLOBAL_LEVEL_NAMES[levelNumber - 1];
        }
        return "Level " + levelNumber;
    }

    /**
     * Looks up the maturity level name from the model's levels when possible.
     */
    public String getLevelName(int levelNumber, List<MaturityLevel> levels) {
        if (levels != null && !levels.isEmpty()) {
            Optional<MaturityLevel> levelOpt = levels.stream()
                    .filter(level -> matchesLevelNumber(level, levelNumber))
                    .findFirst();
            if (levelOpt.isPresent() && levelOpt.get().getName() != null && !levelOpt.get().getName().isBlank()) {
                return levelOpt.get().getName();
            }
        }
        return getLevelName(levelNumber);
    }

    private boolean matchesLevelNumber(MaturityLevel level, int levelNumber) {
        if (level.getNumber() != null && level.getNumber().equals(levelNumber)) {
            return true;
        }
        return level.getLevelNumber() != null && level.getLevelNumber().equals(levelNumber);
    }

    /**
     * Sorted copy of levels by {@code number} (for stable display / lookup).
     */
    public List<MaturityLevel> sortedLevels(List<MaturityLevel> levels) {
        if (levels == null || levels.isEmpty()) {
            return List.of();
        }
        return levels.stream()
                .sorted(Comparator.comparing(MaturityLevel::getNumber, Comparator.nullsLast(Integer::compareTo)))
                .toList();
    }
}
