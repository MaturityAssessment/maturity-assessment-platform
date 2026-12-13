import test from "node:test";
import assert from "node:assert/strict";
import type {
  AssessmentResponse,
  MaturityModel,
  Question,
} from "../../../../src/api/types.ts";
import type { AssessmentPracticeStep } from "../../../../src/app/assessment/AssessmentStep.tsx";
import { buildAssessmentResultMetrics } from "../../../../src/app/assessment/assessmentResults.ts";
import {
  buildAssessmentResultsExportData,
  getAssessmentExportFileName,
} from "../../../../src/app/assessment/assessmentResultsExport.ts";

const levels = [
  { number: 1, name: "Initial" },
  { number: 2, name: "Repeatable" },
  { number: 3, name: "Managed" },
  { number: 4, name: "Measured" },
  { number: 5, name: "Optimised" },
];

function makeStep(
  dimensionId: string,
  dimensionName: string,
  questionId: number,
  questionType: Question["type"] = "likert"
): AssessmentPracticeStep {
  const question: Question = {
    id: questionId,
    code: `Q${questionId}`,
    weight: 1,
    text: `Question ${questionId}`,
    type: questionType,
    help: "",
  };
  const practice = {
    id: questionId,
    code: `P${questionId}`,
    name: `Practice ${questionId}`,
    questions: [question],
  };
  const moduleDefinition = {
    code: `M${questionId}`,
    name: `Module ${questionId}`,
    practices: [practice],
  };
  const dimension = {
    id: dimensionId,
    name: dimensionName,
    modules: [moduleDefinition],
  };
  return {
    key: `practice-${questionId}`,
    dimension,
    module: moduleDefinition,
    practice,
  };
}

const steps = [
  makeStep("D1", "Governance", 101),
  makeStep("D1", "Governance", 102),
  makeStep("D2", "Operations", 201),
  makeStep("D3", "People", 301, "open_answer"),
];
const model: MaturityModel = {
  id: 1,
  name: "Resilience",
  description: "Assessment model",
  isActive: true,
  levels,
  dimensions: [
    steps[0].dimension,
    steps[2].dimension,
    steps[3].dimension,
  ],
};
const assessment: AssessmentResponse = {
  id: 44,
  overallAverage: 3,
  overallMaturityLevel: "Managed",
  isCompleted: true,
  status: "COMPLETED",
  createdAt: "2026-07-01T10:00:00",
  dimensionResults: [
    {
      dimensionId: "D3",
      dimensionName: "People",
      averageScore: 4,
      maturityLevel: "Measured",
      totalQuestions: 1,
      totalScore: 4,
    },
    {
      dimensionId: "D1",
      dimensionName: "Governance",
      averageScore: 3,
      maturityLevel: "Managed",
      totalQuestions: 2,
      totalScore: 6,
    },
    {
      dimensionId: "D2",
      dimensionName: "Operations",
      averageScore: 2,
      maturityLevel: "Repeatable",
      totalQuestions: 1,
      totalScore: 2,
    },
  ],
  questionEvaluations: {
    D2_M201_201_201: {
      responseKey: "D2_M201_201_201",
      questionId: 201,
      validationStatus: "ADJUSTED",
      initialScore: 0.75,
      manualScore: 0.5,
      reviewerNote: "Operational evidence supports a lower score.",
    },
    D1_M101_101_101: {
      responseKey: "D1_M101_101_101",
      questionId: 101,
      validationStatus: "ACCEPTED",
      initialScore: 0.25,
    },
    D3_M301_301_301: {
      responseKey: "D3_M301_301_301",
      questionId: 301,
      validationStatus: "ACCEPTED",
      initialScore: null,
      manualScore: 5,
    },
    D1_M102_102_102: {
      responseKey: "D1_M102_102_102",
      questionId: 102,
      validationStatus: "ADJUSTED",
      initialScore: 0.25,
      manualScore: 0.75,
      reviewerNote: "The submitted evidence supports a higher score.",
    },
  },
};

test("derives ordered dimensions and the final item score distribution", () => {
  const metrics = buildAssessmentResultMetrics(assessment, model, steps);

  assert.equal(metrics.finalLevelNumber, 3);
  assert.deepEqual(
    metrics.dimensions.map(({ dimensionId }) => dimensionId),
    ["D1", "D2", "D3"]
  );
  assert.deepEqual(
    metrics.scoreDistribution.map(({ count }) => count),
    [0, 1, 1, 1, 1]
  );
  assert.equal(metrics.scoredQuestionCount, 4);
  assert.equal(metrics.dominantBucket?.name, "20–<40%");
});

test("compares only adjusted items with both automatic and revised scores", () => {
  const metrics = buildAssessmentResultMetrics(assessment, model, steps);

  assert.equal(metrics.adjustedItemCount, 2);
  assert.equal(metrics.raisedItemCount, 1);
  assert.equal(metrics.loweredItemCount, 1);
  assert.equal(metrics.totalAdjustmentDelta, 0.25);
  assert.deepEqual(
    metrics.adjustments.map(({ dimensionId, delta }) => [
      dimensionId,
      delta,
    ]),
    [
      ["D1", 0.5],
      ["D2", -0.25],
    ]
  );
});

test("orders evaluator notes by their original assessment position", () => {
  const metrics = buildAssessmentResultMetrics(assessment, model, steps);

  assert.deepEqual(
    metrics.evaluatorNotes.map(({ responseKey }) => responseKey),
    ["D1_M102_102_102", "D2_M201_201_201"]
  );
});

test("builds a results export with readable answers and review context", () => {
  const exportData = buildAssessmentResultsExportData(
    {
      ...assessment,
      maturityModelVersion: 2,
      domainName: "Technology",
      evaluatorInsight: "Prioritise operational controls.",
      questionEvaluations: {
        ...assessment.questionEvaluations,
        D1_M101_101_101: {
          ...assessment.questionEvaluations!.D1_M101_101_101,
          response: 1,
          respondentJustification: "The control is in place.",
        },
      },
      evidence: [
        {
          id: 8,
          assessmentId: 44,
          practiceId: 101,
          description: "Control policy",
          evidenceType: "FILE",
          fileName: "policy.pdf",
          createdAt: "2026-07-01T09:00:00",
        },
      ],
    },
    model,
    steps
  );

  assert.equal(exportData.modelName, "Resilience");
  assert.equal(exportData.modelVersion, 2);
  assert.equal(exportData.domainName, "Technology");
  assert.equal(exportData.answers.length, 4);
  assert.deepEqual(
    {
      answer: exportData.answers[0].answer,
      justification: exportData.answers[0].respondentJustification,
      evidence: exportData.answers[0].evidence,
      finalScore: exportData.answers[0].finalScore,
      status: exportData.answers[0].reviewStatus,
    },
    {
    answer: "Point 1 of 5",
      justification: "The control is in place.",
      evidence: "General practice evidence: policy.pdf — Control policy",
      finalScore: 0.25,
      status: "accepted",
    }
  );
  assert.equal(exportData.answers[1].evaluatorNote, "The submitted evidence supports a higher score.");
});

test("creates filesystem-safe export filenames", () => {
  assert.equal(
    getAssessmentExportFileName(
      { modelName: "Resiliência & Controls", assessmentId: 44 },
      "xlsx",
      "2026-12-12T10:00:00Z"
    ),
    "resiliencia-controls-results-2026-12-12.xlsx"
  );
  assert.equal(getAssessmentExportFileName({ modelName: "Model", assessmentName: "Annual review", assessmentId: 44 }, "pdf", "2026-12-12T10:00:00Z"),
    "annual-review-results-2026-12-12.pdf");
});

test("result exports preserve N/A labels and scores for every question type", () => {
  for (const type of ["boolean", "likert", "multiple_choice", "multiple_selection", "numeric", "percentage", "open_answer"] as const) {
    const step = makeStep("D1", "Governance", 101, type);
    const key = "D1_M101_101_101";
    const data = buildAssessmentResultsExportData({ ...assessment, questionEvaluations: { [key]: {
      responseKey: key, questionId: 101, response: { notApplicable: true }, initialScore: 0.65,
    } } }, model, [step]);
    assert.equal(data.answers[0].answer, "N/A (Not applicable)");
    assert.equal(data.answers[0].initialScore, 0.65);
    assert.equal(data.answers[0].finalScore, 0.65);
  }
});

test("withheld results retain completion snapshots and never become zero scores or maturity levels", () => {
  const withheld: AssessmentResponse = {
    ...assessment,
    overallAverage: null,
    overallMaturityLevel: null,
    scoreState: "withheld",
    dimensionResults: assessment.dimensionResults!.map(result => ({ ...result, averageScore: null, maturityLevel: null, scoreState: "withheld" })),
    elementResults: [{ elementType: "dimension", dimensionId: "D1", moduleCode: null, practiceCode: null,
      questionCode: null, responseKey: null, name: "Withheld dimension", state: "withheld", normalizedScore: null,
      includedCount: 50, coverage: 25 }],
  };
  const metrics = buildAssessmentResultMetrics(withheld, model, steps);
  assert.equal(metrics.overallScore, null);
  assert.equal(metrics.finalLevelNumber, null);
  assert.deepEqual(metrics.dimensions, []);
  const exported = buildAssessmentResultsExportData(withheld, model, steps);
  assert.equal(exported.overallScore, null);
  assert.equal(exported.overallMaturityLevel, "Withheld");
  assert.deepEqual(exported.elementResults, withheld.elementResults);
});

test("lowest dimensions use underlying scores, retain true ties and exclude unavailable results", () => {
  const dimensionResults = [
    { ...assessment.dimensionResults![1], averageScore: 1.8, normalizedScore: 5 / 24 },
    { ...assessment.dimensionResults![2], averageScore: 1.8, normalizedScore: 3 / 16 },
    { ...assessment.dimensionResults![0], averageScore: 1, normalizedScore: 0, scoreState: "withheld" },
  ];
  const result = buildAssessmentResultMetrics({ ...assessment, dimensionResults }, model, steps);
  assert.deepEqual(result.lowestDimensions.map(d => d.dimensionId), ["D2"]);
  const tied = buildAssessmentResultMetrics({ ...assessment, dimensionResults: dimensionResults.map(d =>
    d.scoreState ? d : { ...d, normalizedScore: 3 / 16 }) }, model, steps);
  assert.deepEqual(tied.lowestDimensions.map(d => d.dimensionId), ["D1", "D2"]);
  const zero = buildAssessmentResultMetrics({ ...assessment, dimensionResults: [
    { ...dimensionResults[0], averageScore: 1, normalizedScore: 0 }, dimensionResults[1],
  ] }, model, steps);
  assert.deepEqual(zero.lowestDimensions.map(d => d.dimensionId), ["D1"]);
});

test("exact snapshot comparisons distinguish scores with identical floating-point projections", () => {
  const elements = ["5000000000000000000001/10000000000000000000000", "1/2"].map((exactScore, i) => ({
    elementType: "dimension" as const, dimensionId: `D${i + 1}`, moduleCode: null, practiceCode: null,
    questionCode: null, responseKey: null, name: `D${i + 1}`, state: "computed" as const,
    normalizedScore: 0.5, exactScore, includedCount: 100, coverage: 100,
  }));
  const result = buildAssessmentResultMetrics({ ...assessment,
    dimensionResults: assessment.dimensionResults!.filter(d => d.dimensionId !== "D3").map(d => ({ ...d, averageScore: 3 })),
    elementResults: elements,
  }, model, steps);
  assert.deepEqual(result.lowestDimensions.map(d => d.dimensionId), ["D2"]);
  elements[0].exactScore = "2/4";
  const tied = buildAssessmentResultMetrics({ ...assessment,
    dimensionResults: assessment.dimensionResults!.filter(d => d.dimensionId !== "D3").map(d => ({ ...d, averageScore: 3 })),
    elementResults: elements,
  }, model, steps);
  assert.deepEqual(tied.lowestDimensions.map(d => d.dimensionId), ["D1", "D2"]);
});

test("export mode follows the model and preserves actual assessor content on historical automatic results", () => {
  const unreviewed = { ...assessment, evaluatorInsight: "   ", questionEvaluations: {
    D1_M101_101_101: { responseKey: "D1_M101_101_101", questionId: 101, response: 1, initialScore: 0.25 },
  } };
  for (const autoEvaluated of [true, undefined]) {
    const result = buildAssessmentResultsExportData(unreviewed, { ...model, autoEvaluated }, steps);
    assert.equal(result.autoEvaluated, true);
    assert.equal(result.evaluatorInsight, "");
    assert.ok(result.answers.every(answer => answer.reviewStatus === ""));
  }
  const manual = buildAssessmentResultsExportData(unreviewed, { ...model, autoEvaluated: false }, steps);
  assert.equal(manual.autoEvaluated, false);
  assert.equal(manual.answers[0].reviewStatus, "Not reviewed");
  const historical = buildAssessmentResultsExportData({ ...assessment, evaluatorInsight: "Recorded assessor conclusions" },
    { ...model, autoEvaluated: true }, steps);
  assert.equal(historical.evaluatorInsight, "Recorded assessor conclusions");
  assert.equal(historical.answers[0].reviewStatus, "accepted");
  assert.equal(historical.answers[1].evaluatorNote, "The submitted evidence supports a higher score.");
});
