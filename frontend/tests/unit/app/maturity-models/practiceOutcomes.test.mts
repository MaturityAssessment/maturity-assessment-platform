import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { MaturityModelEditorDocument, ModelEditorPractice } from "../../../../src/api/types.ts";
import { hydrateDocument } from "../../../../src/app/maturity-models/editor/model/editorDocument.ts";
import { practiceOutcomes } from "../../../../src/app/maturity-models/editor/model/practiceOutcomes.ts";
import { editorTranslator as t } from "../../../helpers/editorMessages.mts";

const rich = (): MaturityModelEditorDocument =>
  hydrateDocument(JSON.parse(readFileSync(new URL("../../../fixtures/richEditorModel.json", import.meta.url), "utf8")), true);
const outcomes = (document: MaturityModelEditorDocument, practice: ModelEditorPractice) => practiceOutcomes(document, practice, t, String);

test("a practice with every kind of rule lists each result its settings allow", () => {
  const document = rich();
  const practice = document.dimensions[0].modules[0].practices[0];
  const list = outcomes(document, practice);
  assert.deepEqual(list.map(item => item.tone), ["score", "withheld", "flag", "shown", "shown", "notApplicable"]);
  assert.equal(list[0].details[0], "Weighted average of the question scores: question 1 ×2, question 2 ×1, question 3 ×1, question 4 ×0, question 5 ×1, question 6 ×1, question 7 ×1.");
  assert.deepEqual(list[1].details, [
    "When no question has a score, for example when nothing is answered.",
    "When fewer than 50% of the questions shown are answered.",
    "When less than 75% of the question weight is answered.",
  ]);
  assert.equal(list[2].title, "Flagged for review: Conditional rule 1");
  assert.match(list[2].details[0], /Score is at least 75%/);
  assert.equal(list[2].details.at(-1), "Score is capped at 50% if above.");
  assert.deepEqual(list[3], { tone: "shown", title: "Question 2 is shown only sometimes", details: ["Shown when Q1 is Yes.", "While hidden, it counts as 0%."] });
  assert.equal(list[4].details[1], "While hidden, it is left out of the score.");
  assert.deepEqual(list[5].details, ["Question 3: N/A scores 50%."]);
});

test("a plain practice gives a score or nothing; coverage applies only to weighted averages", () => {
  const document = rich();
  const practice = document.dimensions[0].modules[0].practices[1];
  practice.minimumCoverage = 80;
  const list = outcomes(document, practice);
  assert.deepEqual(list, [
    { tone: "score", title: "A score from 0% to 100%", details: ["Minimum of the question scores."] },
    { tone: "withheld", title: "No score (withheld)", details: ["When no question has a score, for example when nothing is answered."] },
  ]);
});

test("withhold rules join the reasons for no score; flags show only limits that are still linked", () => {
  const document = rich();
  const practice = document.dimensions[0].modules[0].practices[0];
  practice.childStateGatingRules = [
    { name: "Nothing scored", quantifier: "every", state: "withheld", effect: "withheld" },
    { quantifier: "any", state: "computed", effect: "flagForReview" },
  ];
  practice.scoreLimits = [
    ...(practice.scoreLimits ?? []),
    { kind: "both", value: 0.2, upperValue: 0.8, childStateRule: practice.childStateGatingRules[1], conditionalRule: null },
    { kind: "floor", value: 0.1, childStateRule: { quantifier: "no", state: "computed", effect: "flagForReview" }, conditionalRule: null },
  ];
  const list = outcomes(document, practice);
  assert.equal(list[1].details.at(-1), "Nothing scored: Every question must match: state is Withheld.");
  const flags = list.filter(item => item.tone === "flag");
  assert.deepEqual(flags.map(item => item.title), ["Flagged for review: Child-state rule 2", "Flagged for review: Conditional rule 1"]);
  assert.deepEqual(flags[0].details, ["At least one question must match: state is Score computed.", "Score is raised to 20% if below and capped at 80% if above."]);
});
