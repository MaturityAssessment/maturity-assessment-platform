import type { ChildStateGatingRule, ConditionalGatingRule, MaturityModelEditorDocument, ModelEditorPractice, ScoreLimit } from "@/api/types";
import { gatingChildren } from "./conditionalGating.ts";
import { conditionalSummary, stateRuleSummary } from "./gatingRuleLabels.ts";
import { branchingSummary, editableBranching } from "./questionBranchingEditor.ts";
import type { EditorRuleTranslator } from "./ruleMessages";
import { linkedScoreLimits } from "./scoreLimits.ts";

export type PracticeOutcome = {
  /** score: the normal result; withheld: no score; flag: score kept with a review flag;
   *  shown: a question that only some respondents see; notApplicable: N/A answers. */
  tone: "score" | "withheld" | "flag" | "shown" | "notApplicable";
  title: string;
  details: string[];
};

/**
 * What a practice can give, read from its settings only: the kinds of result, and the rules
 * and questions that lead to each. Nothing here is scored; the backend works out scores when
 * an assessment is submitted, following docs/gating-rules.md.
 */
export function practiceOutcomes(
  document: MaturityModelEditorDocument,
  practice: ModelEditorPractice,
  t: EditorRuleTranslator,
  number: (value: number) => string
): PracticeOutcome[] {
  const percent = (value: number) => t("rulePercent", { value: number(Number(value.toFixed(8))) });
  const score = (value: number) => percent(value * 100);
  const questions = practice.questions;
  const options = gatingChildren(document, practice.clientKey);
  const outcomes: PracticeOutcome[] = [];

  const rule = practice.aggregationRule;
  outcomes.push({
    tone: "score",
    title: t("outcomeScore"),
    details: [rule === "WEIGHTED_AVERAGE"
      ? t("outcomeWeightedAverage", {
          weights: questions.map((question, index) => t("outcomeQuestionWeight", { number: index + 1, weight: number(question.weight) })).join(t("listSeparator")),
        })
      : t("outcomeAggregation", { rule: t(`aggregation_${rule}`) })],
  });

  const ruleName = (item: { name?: string }, index: number, kind: "state" | "conditional") =>
    item.name || t(kind === "state" ? "childStateRuleNumber" : "conditionalRuleNumber", { number: index + 1 });
  const rules = [
    ...(practice.childStateGatingRules ?? []).map((item, index) => ({
      kind: "state" as const, rule: item as ChildStateGatingRule | ConditionalGatingRule,
      name: ruleName(item, index, "state"), summary: stateRuleSummary(item, "question", t),
    })),
    ...(practice.conditionalGatingRules ?? []).map((item, index) => ({
      kind: "conditional" as const, rule: item as ChildStateGatingRule | ConditionalGatingRule,
      name: ruleName(item, index, "conditional"), summary: conditionalSummary(item, "question", options, t, number),
    })),
  ];

  const withheld = [t("outcomeWithheldEmpty")];
  if (practice.minimumIncludedCount > 0) withheld.push(t("outcomeWithheldIncluded", { value: percent(practice.minimumIncludedCount) }));
  if (practice.minimumCoverage > 0 && rule === "WEIGHTED_AVERAGE") withheld.push(t("outcomeWithheldCoverage", { value: percent(practice.minimumCoverage) }));
  for (const item of rules) if (item.rule.effect === "withheld") withheld.push(t("outcomeRule", { name: item.name, summary: item.summary }));
  outcomes.push({ tone: "withheld", title: t("outcomeWithheld"), details: withheld });

  const limitText = (limit: ScoreLimit) => limit.kind === "both"
    ? t("limitBothDescription", { lower: score(limit.value), upper: score(limit.upperValue ?? 1) })
    : limit.kind === "floor" ? t("limitFloorDescription", { lower: score(limit.value) }) : t("limitCeilingDescription", { upper: score(limit.value) });
  for (const item of rules) {
    if (item.rule.effect !== "flagForReview") continue;
    outcomes.push({
      tone: "flag",
      title: t("outcomeFlagged", { name: item.name }),
      details: [item.summary, ...linkedScoreLimits(practice, item.rule, item.kind).map(limitText)],
    });
  }

  questions.forEach((question, index) => {
    const condition = editableBranching(question, questions);
    if (!condition) return;
    outcomes.push({
      tone: "shown",
      title: t("outcomeSometimesShown", { number: index + 1 }),
      details: [
        t("outcomeShownWhen", { condition: branchingSummary(condition, questions, t, number) }),
        question.hiddenScore != null ? t("outcomeHiddenScore", { score: score(question.hiddenScore) }) : t("outcomeHiddenLeftOut"),
      ],
    });
  });

  const notApplicable = questions.flatMap((question, index) => question.allowNotApplicable && question.notApplicableScore != null
    ? [t("outcomeNotApplicableScore", { number: index + 1, score: score(question.notApplicableScore) })] : []);
  if (notApplicable.length) outcomes.push({ tone: "notApplicable", title: t("outcomeNotApplicable"), details: notApplicable });

  return outcomes;
}
