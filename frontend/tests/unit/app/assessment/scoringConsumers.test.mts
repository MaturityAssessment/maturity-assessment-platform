import test from "node:test";
import assert from "node:assert/strict";
import type { AssessmentResponse, MaturityModel } from "../../../../src/api/types.ts";
import { buildAssessmentResultMetrics, normalizeQuestionScore, getNormalizedQuestionScore } from "../../../../src/app/assessment/assessmentResults.ts";
import { buildAssessmentResultsExportData, formatAssessmentExportAnswer } from "../../../../src/app/assessment/assessmentResultsExport.ts";
import { getLevelNumber } from "../../../../src/lib/maturityFormat.ts";
import { getAssessmentScorePercentage } from "../../../../src/app/dashboard/dashboardAssessments.ts";

// Independently selected option scores: 3 at 1/2, 5 at 3/4, 7 at 1.
// They occupy [40%,60%), [60%,80%), and [80%,100%] respectively.
const levels = Array.from({ length: 5 }, (_, i) => ({ number: i + 1, name: `Level ${i + 1}` }));
const model: MaturityModel = { id: 1, name: "Consumer reference", description: "", isActive: true, levels, dimensions: [] };
const assessment: AssessmentResponse = { id: 1, isCompleted: true, createdAt: "2026-12-12", overallAverage: 4.2, overallMaturityLevel: "Level 5" };

test("normalized item distribution counts the 15 regression inputs without inferring maturity levels", () => {
  const scores = [...Array(3).fill(0.5), ...Array(5).fill(0.75), ...Array(7).fill(1)];
  const data = { ...assessment, questionEvaluations: Object.fromEntries(scores.map((score, i) => [String(i), { responseKey: String(i), questionId: i, initialScore: score }])) };
  const metrics = buildAssessmentResultMetrics(data, model, []);
  assert.deepEqual(metrics.scoreDistribution.map(item => item.count), [0, 0, 3, 5, 7]);
  assert.equal(metrics.scoredQuestionCount, 15);
  assert.equal(metrics.scoreDistribution.at(-1)?.name, "80–100%");
});

test("authoritative question snapshots include zero/defaults and exclude hidden stale reviews", () => {
  const element = { elementType: "question" as const, dimensionId: "D", moduleCode: "M", practiceCode: "P", questionCode: "Q", name: "Question", includedCount: 100, coverage: 100, state: "computed" as const, normalizedScore: 0, responseKey: "zero" };
  const data = { ...assessment, questionEvaluations: { stale: { responseKey: "stale", questionId: 99, initialScore: 1 } }, elementResults: [element, { ...element, responseKey: "default", normalizedScore: 0.6, visible: false, scoreSource: "default" as const }, { ...element, responseKey: "unscored", state: "unscored" as const, normalizedScore: null }] };
  const metrics = buildAssessmentResultMetrics(data, model, []);
  assert.deepEqual(metrics.scoreDistribution.map(item => item.count), [1, 0, 0, 1, 0]);
  assert.equal(metrics.scoredQuestionCount, 2);
});

test("dashboard uses authoritative percentages and withholds scores without canonical values", () => {
  const models = { 1: { id: 1, name: "Model", levelCount: 5 } } as any;
  assert.equal(getAssessmentScorePercentage({ ...assessment, maturityModelId: 1, overallNormalizedScore: 0, overallAverage: 1 }, models), 0);
  assert.equal(getAssessmentScorePercentage({ ...assessment, maturityModelId: 1, overallNormalizedScore: 0.75, overallAverage: 4 }, models), 75);
  assert.equal(getAssessmentScorePercentage({ ...assessment, overallPercentageScore: 80, scoreState: "withheld" }, models), null);
});

test("missing backend maturity award does not become a guessed level", () => {
  assert.equal(buildAssessmentResultMetrics({ ...assessment, overallMaturityLevel: null }, model, []).finalLevelNumber, null);
  for (const names of [["Same", "Same"], ["Same", "same"]]) {
    const duplicateModel = { ...model, levels: names.map((name, i) => ({ number: i + 1, name })) };
    const legacy = { ...assessment, overallAverage: 1.5, overallMaturityLevel: "Same" };
    assert.equal(buildAssessmentResultMetrics({ ...legacy, overallMaturityLevelNumber: 2 }, duplicateModel, []).finalLevelNumber, 2);
    assert.equal(buildAssessmentResultMetrics(legacy, duplicateModel, []).finalLevelNumber, null);
  }
});


test("question review units are type-aware for every accepted response type", () => {
  for (const type of ["boolean", "likert", "multiple_choice", "multiple_selection", "numeric", "percentage"] as const) {
    assert.equal(normalizeQuestionScore(0, { type } as any, true, 5), 0, type);
    assert.equal(normalizeQuestionScore(0.65, { type } as any, true, 5), 0.65, type);
    assert.equal(normalizeQuestionScore(1, { type } as any, true, 5), 1, type);
    assert.equal(normalizeQuestionScore(3, { type } as any, true, 5), null, type);
  }
  assert.equal(normalizeQuestionScore(3, { type: "open_answer" } as any, "Manual", 5), 0.5);
  // The editor accepts 2..12 levels; legacy one-level metadata defensively maps the sole minimum to zero, matching the backend.
  assert.equal(normalizeQuestionScore(1, { type: "open_answer" } as any, "Manual", 1), 0);
  assert.equal(normalizeQuestionScore(2, { type: "open_answer" } as any, "Manual", 1), null);
  assert.equal(normalizeQuestionScore(0.65, { type: "open_answer" } as any, { notApplicable: true }, 5), 0.65);
  for (const value of [null, undefined, NaN, Infinity, -0.01, 1.01]) assert.equal(normalizeQuestionScore(value, undefined, null, 5), null);
  assert.equal(getNormalizedQuestionScore({ responseKey: "zero", questionId: 1, validationStatus: "ADJUSTED", initialScore: 0.8, manualScore: 0 }, undefined, 5), 0);
});

test("score distribution boundaries are exact, total and independent of maturity-level count", () => {
  const scores = [0, 0.2 - Number.EPSILON, 0.2, 0.2 + Number.EPSILON, 0.4, 0.6, 0.8, 1];
  const data = { ...assessment, questionEvaluations: Object.fromEntries(scores.map((score, i) => [String(i), { responseKey: String(i), questionId: i, initialScore: score }])) };
  for (const count of [1, 2, 5, 9]) {
    const metrics = buildAssessmentResultMetrics(data, { ...model, levels: Array.from({ length: count }, (_, i) => ({ number: i + 1, name: String(i + 1) })) }, []);
    assert.deepEqual(metrics.scoreDistribution.map(item => item.count), [2, 2, 1, 1, 2]);
    assert.equal(metrics.scoreDistribution.reduce((total, item) => total + item.count, 0), scores.length);
    assert.equal(metrics.scoreDistribution.reduce((total, item) => total + item.percentage, 0), 100);
  }
  const empty = buildAssessmentResultMetrics({ ...assessment, questionEvaluations: {} }, model, []);
  assert.equal(empty.scoredQuestionCount, 0);
  assert.equal(empty.dominantBucket, null);
});

test("snapshot flags count; withheld, unanswered, unscored and invalid scores do not", () => {
  const base = { elementType: "question", dimensionId: null, moduleCode: null, practiceCode: null, questionCode: null, responseKey: "q", name: "Q", includedCount: 100, coverage: 100 };
  const elementResults = [{ ...base, state: "flagForReview", normalizedScore: 0.4 }, ...["withheld", "unanswered", "unscored"].map(state => ({ ...base, state, normalizedScore: null })), { ...base, state: "computed", normalizedScore: Infinity }];
  const metrics = buildAssessmentResultMetrics({ ...assessment, elementResults } as any, model, []);
  assert.equal(metrics.scoredQuestionCount, 1);
  assert.deepEqual(metrics.scoreDistribution.map(item => item.count), [0, 0, 1, 0, 0]);
});

test("dashboard prefers canonical normalized score and preserves unavailability", () => {
  assert.equal(getAssessmentScorePercentage({ ...assessment, overallNormalizedScore: 0, overallPercentageScore: 90 }, {}), 0);
  assert.equal(getAssessmentScorePercentage({ ...assessment, overallNormalizedScore: 1/3 }, {}), 33);
  assert.equal(getAssessmentScorePercentage({ ...assessment, overallAverage: NaN, maturityModelId: 1 }, { 1: { levelCount: 5 } } as any), null);
  assert.equal(getAssessmentScorePercentage({ ...assessment, maturityModelId: 1 }, { 1: { levelCount: 1 } } as any), null);
  assert.equal(getAssessmentScorePercentage({ ...assessment, overallAverage: null }, {}), null);
});


test("awarded level numbers come from model definitions, never name conventions", () => {
  assert.equal(getLevelNumber("Initial", [{ number: 1, name: "Initial" }]), 1);
  assert.equal(getLevelNumber("Initial", [{ number: 5, name: "Initial" }]), 5);
  assert.equal(getLevelNumber("Initial", []), null);
  assert.equal(getLevelNumber("Level 7", [{ number: 1, name: "First" }]), null);
  assert.equal(getLevelNumber(null, levels), null);
  assert.equal(getLevelNumber("Same", [{ number: 1, name: "Same" }, { number: 2, name: "Same" }]), null);
  assert.equal(getLevelNumber("Same", [{ number: 1, name: " Same " }, { number: 2, name: "same" }]), null);
});


test("exported choice identities preserve duplicate scores without guessing labels", () => {
  const question = { type: "multiple_choice", choices: [{ id: "a", label: "Policy", score: 0.5 }, { id: "b", label: "Training", score: 0.5 }, { id: "c", label: "Both", score: 1 }] } as any;
  const evaluation = { responseKey: "q", questionId: 1, response: 0.5 };
  assert.equal(formatAssessmentExportAnswer(question, evaluation), "Unavailable option identity");
  assert.equal(formatAssessmentExportAnswer(question, { ...evaluation, choiceIndex: 1 }), "Training");
  assert.equal(formatAssessmentExportAnswer(question, { ...evaluation, response: 1 }), "Both");
});


test("legacy fallback does not adopt a stale manual score after objective acceptance", () => {
  const objective = { type: "numeric" } as any;
  const open = { type: "open_answer" } as any;
  const evaluation = { responseKey: "q", questionId: 1, initialScore: 0.25, manualScore: 0.75, validationStatus: "ACCEPTED" as const };
  assert.equal(getNormalizedQuestionScore(evaluation, objective, 5), 0.25);
  assert.equal(getNormalizedQuestionScore({ ...evaluation, validationStatus: "ADJUSTED" }, objective, 5), 0.75);
  assert.equal(getNormalizedQuestionScore({ ...evaluation, response: "Manual", initialScore: null, manualScore: 3 }, open, 5), 0.5);
  assert.equal(getNormalizedQuestionScore({ ...evaluation, response: { notApplicable: true } }, open, 5), 0.25);
});


test("legacy absent aggregates remain unscored rather than becoming withheld or zero", () => {
  const data = buildAssessmentResultsExportData({ ...assessment, overallAverage: null, overallMaturityLevel: null, dimensionResults: [{ dimensionId: "D", dimensionName: "Missing", averageScore: null, maturityLevel: null, totalQuestions: 0, totalScore: 0 }] }, model, []);
  assert.equal(data.scoreState, "unscored");
  assert.equal(data.overallScore, null);
  assert.equal(data.overallNormalizedScore, null);
  assert.equal(data.dimensions[0].scoreState, "unscored");
  assert.equal(data.dimensions[0].normalizedScore, null);
});

test("export response formatting preserves supported types, zeros and scale endpoints", () => {
  const evaluation = { responseKey: "q", questionId: 1 };
  const format = (question: any, response: unknown) => formatAssessmentExportAnswer(question, { ...evaluation, response });
  assert.equal(format({ type: "boolean" }, true), "Yes");
  assert.equal(format({ type: "boolean" }, false), "No");
  assert.equal(format({ type: "percentage" }, 0), "0%");
  assert.equal(format({ type: "numeric" }, 0), "0");
  assert.equal(format({ type: "open_answer" }, "0012"), "0012");
  const multiple = { type: "multiple_selection", choices: [{ id: "a", label: "First", score: 0.2 }, { id: "b", label: "Second", score: 0.8 }] };
  assert.equal(format(multiple, []), "None of the above");
  assert.equal(format(multiple, [1, 0]), "Second; First");
  const scale = { type: "likert", scalePointCount: 7, scaleMinLabel: "Never", scaleMaxLabel: "Always", scaleHighPointIsMaximum: false };
  assert.equal(format(scale, 1), "Point 1 of 7: Never");
  assert.equal(format(scale, 7), "Point 7 of 7: Always");
  assert.equal(format(scale, 4), "Point 4 of 7");
  assert.equal(format(scale, null), "Not answered");
});

test("an unchanged adopted adjustment counts without fabricating a score delta", () => {
  const question = { id: 1, code: "Q", text: "Q", type: "numeric", weight: 1 };
  const practice = { id: 10, name: "P", code: "P", questions: [question] };
  const module = { name: "M", code: "M", practices: [practice] };
  const dimension = { id: "D", name: "D", modules: [module] };
  const steps = [{ key: "10", dimension, module, practice }] as any;
  const value = { responseKey: "D_M_10_1", questionId: 1, validationStatus: "ADJUSTED", initialScore: 0.5, manualScore: 0.5 };
  const metrics = buildAssessmentResultMetrics({ ...assessment, questionEvaluations: { D_M_10_1: value } } as any, model, steps);
  assert.equal(metrics.unchangedAdjustedItemCount, 1);
  assert.equal(metrics.adjustedItemCount, 1);
  assert.equal(metrics.raisedItemCount, 0);
  assert.equal(metrics.loweredItemCount, 0);
  assert.equal(metrics.totalAdjustmentDelta, 0);
});


test("informational flags retain dashboard numeric results", () => {
  assert.equal(getAssessmentScorePercentage({ ...assessment, scoreState: "flagForReview", overallNormalizedScore: 0 }, {}), 0);
  assert.equal(getAssessmentScorePercentage({ ...assessment, scoreState: "flagForReview", overallNormalizedScore: 13/16 }, {}), 81);
});


test("exact canonical ratios decide bins when binary64 projections coincide", () => {
  const base = { elementType: "question", dimensionId: null, moduleCode: null, practiceCode: null, questionCode: null, responseKey: "q", name: "Q", includedCount: 100, coverage: 100, state: "computed", normalizedScore: 0.2 };
  const below = "199999999999999999999999999999/1000000000000000000000000000000";
  const equal = "1/5";
  const above = "200000000000000000000000000001/1000000000000000000000000000000";
  // Project the decimal ratio once; converting numerator and denominator separately would add two unrelated rounding errors.
  assert.equal(Number("0.199999999999999999999999999999"), 0.2);
  const result = buildAssessmentResultMetrics({ ...assessment, elementResults: [{ ...base, exactScore: below }, { ...base, exactScore: equal }, { ...base, exactScore: above }, { ...base, normalizedScore: 0, exactScore: "0/1" }, { ...base, normalizedScore: 1, exactScore: "1/1" }] } as any, model, []);
  assert.deepEqual(result.scoreDistribution.map(item => item.count), [2, 2, 0, 0, 1]);
  assert.equal(result.scoredQuestionCount, 5);
});
