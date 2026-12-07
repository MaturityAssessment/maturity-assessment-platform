import type { MappingRule, MaturityLevel } from "@/api/types";

/** The threshold a level falls back to when a dimension has none for it yet. */
function fallbackScore(index: number, levelCount: number) {
  return index === 0 ? 0 : index / levelCount;
}

/** True when a dimension has exactly one threshold per level, numbered in order. */
export function thresholdsMatchLevels(levels: readonly MaturityLevel[], rules: readonly MappingRule[]) {
  return rules.length === levels.length && rules.every((rule, index) => rule.levelNumber === index + 1);
}

/** One threshold per level, keeping the existing scores and filling the gaps. */
export function alignThresholds(levels: readonly MaturityLevel[], rules: readonly MappingRule[]): MappingRule[] {
  return levels.map((_, index) => ({
    levelNumber: index + 1,
    minimumScore: rules[index]?.minimumScore ?? fallbackScore(index, levels.length),
  }));
}

/** The thresholds after typing `percentage` (0–100, or NaN when cleared) for level `index`. */
export function setThresholdPercentage(
  levels: readonly MaturityLevel[],
  rules: readonly MappingRule[],
  index: number,
  percentage: number
): MappingRule[] {
  return alignThresholds(levels, rules).map((rule, ruleIndex) =>
    ruleIndex === index ? { ...rule, minimumScore: percentage / 100 } : rule
  );
}

/** A threshold as the percentage shown in the editor, to one decimal. */
export function thresholdPercentage(rule: MappingRule | undefined) {
  return rule && Number.isFinite(rule.minimumScore) ? Math.round(rule.minimumScore * 1000) / 10 : "";
}

/** Same rule as validation: one per level, the first at 0, each above the one before, none above 1. */
export function thresholdsAreValid(levels: readonly MaturityLevel[], rules: readonly MappingRule[]) {
  return thresholdsMatchLevels(levels, rules) && rules.every((rule, index) =>
    Number.isFinite(rule.minimumScore) && rule.minimumScore >= 0 && rule.minimumScore <= 1 &&
    (index === 0 ? rule.minimumScore === 0 : rule.minimumScore > rules[index - 1].minimumScore)
  );
}

/**
 * A worked example for valid thresholds: a score in the middle level's band and the band's
 * limits. `upper` is null when the level is the highest.
 */
export function thresholdExample(rules: readonly MappingRule[]) {
  if (rules.length < 2) return null;
  const index = Math.floor(rules.length / 2);
  const lower = rules[index].minimumScore;
  const upper = index + 1 < rules.length ? rules[index + 1].minimumScore : null;
  const score = Math.round(((lower + (upper ?? 1)) / 2) * 100);
  return { index, score, lower: Math.round(lower * 1000) / 10, upper: upper === null ? null : Math.round(upper * 1000) / 10 };
}

export function sameThresholds(a: readonly MappingRule[], b: readonly MappingRule[]) {
  return a.length === b.length && a.every((rule, index) =>
    rule.levelNumber === b[index].levelNumber && rule.minimumScore === b[index].minimumScore
  );
}
