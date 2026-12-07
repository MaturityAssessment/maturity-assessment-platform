import type { ChildStateGatingRule, ConditionalGatingRule, GatingComparison, GatingOperator, GatingChildCondition } from "@/api/types";
import type { GatingChildOption } from "./conditionalGating";
import type { EditorRuleTranslator, RuleChildType } from "./ruleMessages";

export const operatorNames = { "<": "below", "<=": "atMost", "==": "equal", "!=": "notEqual", ">=": "atLeast", ">": "above", is: "is", isNot: "isNot", contains: "contains", containsAny: "containsAny", containsAll: "containsAll" } as const satisfies Record<GatingOperator, string>;
export const stateNames = ["computed", "withheld", "flagForReview", "unanswered", "unscored"] as const;
export const quantifierNames = ["any", "every", "no"] as const;

export function quantifierDescription(quantifier: ChildStateGatingRule["quantifier"], childType: RuleChildType, t: EditorRuleTranslator) {
  return t("quantifierDescription", { quantifier, childType });
}
export function emptySelectionDescription(quantifier: ChildStateGatingRule["quantifier"], childType: RuleChildType, t: EditorRuleTranslator) {
  return t("emptySelection", { quantifier, childType });
}
export function gatingConsequence(effect: ChildStateGatingRule["effect"], t: EditorRuleTranslator) {
  return t(effect === "withheld" ? "withheldConsequence" : "flagConsequence");
}
export function comparisonLabel(comparison: GatingComparison, options: GatingChildOption[], t: EditorRuleTranslator, number: (value: number) => string) {
  const { field, operator, right } = comparison;
  const literal = (value: unknown): string => {
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return t("enterValue");
      if (field === "score") return t("rulePercent", { value: number(Number((value * 100).toFixed(8))) });
      return field === "coverage" || field === "includedCount" ? t("rulePercent", { value: number(value) }) : number(value);
    }
    if (typeof value === "boolean") return field === "answered" ? t(value ? "answerAnswered" : "answerUnanswered") : t(value ? "booleanYes" : "booleanNo");
    if (Array.isArray(value)) return value.length ? value.map(literal).join(t("listSeparator")) : t("chooseOptions");
    if (typeof value === "object" && value && "notApplicable" in value) return t("notApplicable");
    if (typeof value === "string" && field === "state") { const state = stateNames.find(state => state === value); return state ? t(`gateState_${state}`) : value; }
    if (typeof value === "string" && field === "answer") {
      const choice = options.flatMap(option => option.question?.choices ?? []).find(candidate => candidate.id === value);
      return choice?.label ?? JSON.stringify(value);
    }
    return String(value);
  };
  const target = right.kind === "field" ? t("fieldReferenceSummary", { field: right.field, name: options.find(option => option.code === right.code)?.name || right.code, code: right.code }) : literal(right.value);
  return t("comparisonSummary", { field, operator: operatorNames[operator], target });
}

export function selectionLabel(group: GatingChildCondition, options: GatingChildOption[], childType: RuleChildType, t: EditorRuleTranslator) {
  if (!group.selection.codes) return t("allVisible", { childType });
  return group.selection.codes.map(code => options.find(option => option.code === code)?.name || code).join(t("listSeparator")) || t("selectElements");
}
export function matchLabel(group: GatingChildCondition, childType: RuleChildType, t: EditorRuleTranslator) {
  return t("matchChildren", { childType, quantifier: group.quantifier });
}

/** A conditional rule as one sentence per condition, as the Gating rules tab lists it. */
export function conditionalSummary(rule: ConditionalGatingRule, childType: RuleChildType, options: GatingChildOption[], t: EditorRuleTranslator, number: (value: number) => string) {
  return rule.when.conditions.map(group => t("conditionSummary", {
    selection: selectionLabel(group, options, childType, t),
    match: matchLabel(group, childType, t),
    comparisons: group.where.conditions.map(comparison => comparisonLabel(comparison, options, t, number)).join(t("andSeparator")) || t("aComparison"),
  })).join(t("andSeparator"));
}

/** A child-state rule as the Gating rules tab lists it. */
export function stateRuleSummary(rule: ChildStateGatingRule, childType: RuleChildType, t: EditorRuleTranslator) {
  return t("stateRuleSummary", { match: quantifierDescription(rule.quantifier, childType, t), state: t(rule.state === "computed" ? "gateState_computed" : "gateState_withheld") });
}
