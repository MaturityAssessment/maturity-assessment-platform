import test from "node:test";
import assert from "node:assert/strict";
import type { MappingRule, MaturityLevel } from "../../../../src/api/types.ts";
import {
  alignThresholds,
  sameThresholds,
  setThresholdPercentage,
  thresholdExample,
  thresholdPercentage,
  thresholdsAreValid,
  thresholdsMatchLevels,
} from "../../../../src/app/maturity-models/editor/model/mappingThresholds.ts";
import { createEmptyDocument } from "../../../../src/app/maturity-models/editor/model/editorDocument.ts";
import { validateDocument } from "../../../../src/app/maturity-models/editor/model/editorValidation.ts";
import { editorTranslator as editorMessages } from "../../../helpers/editorMessages.mts";

const levels = (count: number): MaturityLevel[] =>
  Array.from({ length: count }, (_, index) => ({ number: index + 1, name: `Level ${index + 1}`, description: "" }));
const rules = (...scores: number[]): MappingRule[] => scores.map((minimumScore, index) => ({ levelNumber: index + 1, minimumScore }));

test("setting a threshold keeps the others and fills missing levels like the dimension field always did", () => {
  assert.deepEqual(setThresholdPercentage(levels(4), rules(0, 0.3), 2, 60), rules(0, 0.3, 0.6, 0.75));
  assert.ok(Number.isNaN(setThresholdPercentage(levels(2), rules(0, 0.5), 1, NaN)[1].minimumScore));
});

test("aligning renumbers to the levels and keeps scores by position", () => {
  assert.equal(thresholdsMatchLevels(levels(3), rules(0, 0.4)), false);
  assert.deepEqual(alignThresholds(levels(3), rules(0, 0.4)), rules(0, 0.4, 2 / 3));
  assert.deepEqual(alignThresholds(levels(2), rules(0, 0.4, 0.8)), rules(0, 0.4));
});

test("validity matches the editor's validation for every dimension", () => {
  const cases = [rules(0, 0.25, 0.5, 0.75), rules(0, 0.5, 0.5, 0.75), rules(0.1, 0.25, 0.5, 0.75), rules(0, 0.25, 0.5), rules(0, 0.25, 0.5, 1.2), rules(0, 0.25, NaN, 0.75)];
  for (const mappingRules of cases) {
    const document = createEmptyDocument();
    document.dimensions[0].mappingRules = mappingRules;
    const validationFlagsIt = validateDocument(document, editorMessages).some(issue => issue.field === `dimension-${document.dimensions[0].clientKey}-mapping-rules`);
    assert.equal(thresholdsAreValid(document.levels, mappingRules), !validationFlagsIt, JSON.stringify(mappingRules));
  }
});

test("the worked example uses the middle level's band", () => {
  assert.deepEqual(thresholdExample(rules(0, 0.3, 0.55, 0.85)), { index: 2, score: 70, lower: 55, upper: 85 });
  assert.deepEqual(thresholdExample(rules(0, 0.5)), { index: 1, score: 75, lower: 50, upper: null });
  assert.equal(thresholdExample(rules(0)), null);
});

test("percentages show one decimal and empty for missing values", () => {
  assert.equal(thresholdPercentage({ levelNumber: 2, minimumScore: 0.12345 }), 12.3);
  assert.equal(thresholdPercentage(undefined), "");
  assert.equal(thresholdPercentage({ levelNumber: 2, minimumScore: NaN }), "");
  assert.ok(sameThresholds(rules(0, 0.5), rules(0, 0.5)));
  assert.ok(!sameThresholds(rules(0, 0.5), rules(0, 0.6)));
});
