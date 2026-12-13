package com.master_thesis.maturity_assessment.maturity_models.services;

import com.master_thesis.maturity_assessment.maturity_models.models.AggregationRule;
import com.master_thesis.maturity_assessment.maturity_models.models.DimensionMappingRule;
import java.math.*;
import java.util.*;

/** Exact arithmetic for authored decimal values and response ratios. Convert only at API/display boundaries. */
public record CanonicalScore(BigInteger numerator, BigInteger denominator) implements Comparable<CanonicalScore> {
    public static final CanonicalScore ZERO = of(0), ONE = of(1), HUNDRED = of(100);
    public CanonicalScore {
        if (denominator.signum() == 0) throw new ArithmeticException("Zero score denominator");
        if (denominator.signum() < 0) { numerator = numerator.negate(); denominator = denominator.negate(); }
        BigInteger gcd = numerator.gcd(denominator); numerator = numerator.divide(gcd); denominator = denominator.divide(gcd);
    }
    public static CanonicalScore of(long value) { return new CanonicalScore(BigInteger.valueOf(value), BigInteger.ONE); }
    public static CanonicalScore ratio(long numerator, long denominator) { return new CanonicalScore(BigInteger.valueOf(numerator), BigInteger.valueOf(denominator)); }
    public static CanonicalScore of(double value) {
        BigDecimal decimal = BigDecimal.valueOf(value);
        return decimal.scale() >= 0 ? new CanonicalScore(decimal.unscaledValue(), BigInteger.TEN.pow(decimal.scale()))
                : new CanonicalScore(decimal.unscaledValue().multiply(BigInteger.TEN.pow(-decimal.scale())), BigInteger.ONE);
    }
    public CanonicalScore add(CanonicalScore right) { return new CanonicalScore(numerator.multiply(right.denominator).add(right.numerator.multiply(denominator)), denominator.multiply(right.denominator)); }
    public CanonicalScore subtract(CanonicalScore right) { return add(new CanonicalScore(right.numerator.negate(), right.denominator)); }
    public CanonicalScore multiply(CanonicalScore right) { return new CanonicalScore(numerator.multiply(right.numerator), denominator.multiply(right.denominator)); }
    public CanonicalScore divide(CanonicalScore right) { return new CanonicalScore(numerator.multiply(right.denominator), denominator.multiply(right.numerator)); }
    @Override public int compareTo(CanonicalScore right) { return numerator.multiply(right.denominator).compareTo(right.numerator.multiply(denominator)); }
    public CanonicalScore clamp(CanonicalScore floor, CanonicalScore ceiling) { return compareTo(floor) < 0 ? floor : compareTo(ceiling) > 0 ? ceiling : this; }
    public String exact() { return numerator + "/" + denominator; }
    public static CanonicalScore parse(String value) {
        String[] parts = value.split("/", -1);
        if (parts.length != 2) throw new IllegalArgumentException("Invalid exact score");
        return new CanonicalScore(new BigInteger(parts[0]), new BigInteger(parts[1]));
    }
    public double value() { return new BigDecimal(numerator).divide(new BigDecimal(denominator), new MathContext(40, RoundingMode.HALF_EVEN)).doubleValue(); }
    public double rounded(int decimals) { return new BigDecimal(numerator).divide(new BigDecimal(denominator), decimals, RoundingMode.HALF_UP).doubleValue(); }

    /** Formula helper is unbounded; the normalized engine applies its authored bounds at every parent. */
    public static CanonicalScore aggregate(List<CanonicalScore> scores, List<Double> weights, AggregationRule rule) {
        if (scores.isEmpty()) return ZERO;
        AggregationRule method = rule == null ? AggregationRule.WEIGHTED_AVERAGE : rule;
        CanonicalScore sum = ZERO;
        switch (method) {
            case MINIMUM: return scores.stream().min(Comparator.naturalOrder()).orElseThrow();
            case MAXIMUM: return scores.stream().max(Comparator.naturalOrder()).orElseThrow();
            case MEDIAN:
                var sorted = scores.stream().sorted().toList(); int middle = sorted.size()/2;
                return sorted.size()%2 == 1 ? sorted.get(middle) : sorted.get(middle-1).add(sorted.get(middle)).divide(of(2));
            case WEIGHTED_AVERAGE:
                CanonicalScore totalWeight = ZERO;
                for (int i=0;i<scores.size();i++) {
                    CanonicalScore weight = of(weights.get(i)); totalWeight = totalWeight.add(weight);
                    sum = sum.add(scores.get(i).multiply(weight));
                }
                return totalWeight.numerator.signum() == 0 ? ZERO : sum.divide(totalWeight);
            default:
                for (var score : scores) sum = sum.add(score);
                return method == AggregationRule.SUM ? sum : sum.divide(of(scores.size()));
        }
    }

    public int level(List<DimensionMappingRule> rules, int maximum) {
        CanonicalScore score = clamp(ZERO, ONE);
        if (rules != null && !rules.isEmpty()) return rules.stream()
                .filter(rule -> rule.getLevelNumber() != null && rule.getMinimumScore() != null && Double.isFinite(rule.getMinimumScore())
                        && score.compareTo(of(rule.getMinimumScore())) >= 0)
                .max(Comparator.comparingDouble(DimensionMappingRule::getMinimumScore)).map(DimensionMappingRule::getLevelNumber).orElse(1);
        if (maximum <= 1) return 1;
        BigInteger[] quotient = score.numerator.multiply(BigInteger.valueOf(maximum)).divideAndRemainder(score.denominator);
        int ceiling = quotient[0].intValue() + (quotient[1].signum() == 0 ? 0 : 1);
        return Math.max(1, Math.min(maximum, ceiling));
    }
}
