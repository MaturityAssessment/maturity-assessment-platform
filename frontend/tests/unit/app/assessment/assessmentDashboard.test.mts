import type { Messages } from "next-intl";
import { createTranslator } from "next-intl";
import assert from "node:assert/strict";
import { readFileSync as readMessages } from "node:fs";
import test from "node:test";
import type {
  AssessmentData,
  MaturityModel,
  QuestionEvaluationResponse,
} from "../../../../src/api/types.ts";
import type { AssessmentPracticeStep } from "../../../../src/app/assessment/AssessmentStep.tsx";
import {
  buildAssessmentDashboardSummary,
  buildDashboardDimensions,
  findContinuePractice,
  formatAssessmentTitle,
  getAssessmentStage,
  getDashboardWarningModules,
} from "../../../../src/app/assessment/assessmentDashboard.ts";
const l06Messages: Messages = JSON.parse(readMessages(new URL("../../../../messages/en.json", import.meta.url), "utf8"));
const ta = createTranslator({ locale: "en", messages: l06Messages, namespace: "assessment" });

const questionOne = {
  id: 100,
  code: "Q1",
  weight: 1,
  text: "Is the control implemented?",
  type: "boolean" as const,
  help: "",
  required: true,
};
const evidenceQuestion = {
  id: 101,
  code: "Q2",
  weight: 1,
  text: "Is evidence available?",
  type: "boolean" as const,
  help: "",
  required: true,
};
const dependentQuestion = {
  id: 102,
  code: "Q3",
  weight: 1,
  text: "Is the dependent control implemented?",
  type: "boolean" as const,
  help: "",
  dependsOnQuestionId: questionOne.id,
};
const practice = {
  requiresEvidence: true,
  id: 10,
  code: "P1",
  name: "Control practice",
  questions: [questionOne, evidenceQuestion, dependentQuestion],
};
const module = {
  id: 7,
  code: "M1",
  name: "Control module",
  practices: [practice],
};
const dimension = {
  id: "D1",
  name: "Governance",
  description: "Policies and responsibilities",
  modules: [module],
};
const model: MaturityModel = {
  id: 1,
  name: "Cybersecurity",
  description: "Security assessment",
  isActive: true,
  dimensions: [dimension],
};
const steps: AssessmentPracticeStep[] = [
  {
    key: "practice-10",
    dimension,
    module,
    practice,
  },
];
const emptyEvidence = new Map();
const suppliedEvidence = new Map([
  [
    "practice_10_evidence",
    [
      {
        id: "evidence-link",
        practiceId: practice.id,
        type: "link" as const,
        description: "",
        file: null,
        url: "https://example.com/evidence",
      },
    ],
  ],
]);

test("starts with unanswered enabled questions and excludes inactive dependencies", () => {
  const summary = buildAssessmentDashboardSummary(
    model,
    steps,
    {},
    emptyEvidence
  );

  assert.equal(summary.totalCount, 2);
  assert.equal(summary.answeredCount, 0);
  assert.equal(summary.unansweredCount, 2);
  assert.equal(summary.progressPercentage, 0);
  assert.equal(summary.dimensions[0].practiceCount, 1);
  assert.equal(summary.dimensions[0].requiredComplete, false);
  assert.equal(summary.dimensions[0].optionalUnansweredCount, 0);
  assert.equal(summary.dimensions[0].status, "not-started");
  assert.equal(summary.missingRequiredAnswerCount, 0);
  assert.equal(summary.dimensions[0].missingRequiredAnswerCount, 2);
  assert.equal(summary.missingEvidenceCount, 0);
  assert.equal(summary.dimensions[0].missingEvidenceCount, 0);
});

test("overall warnings include only started dimensions and update as work begins", () => {
  const optionalPractice = {
    ...practice,
    id: 20,
    questions: [{ ...questionOne, required: false }],
  };
  const optionalModule = { ...module, practices: [optionalPractice] };
  const untouchedDimension = {
    ...dimension,
    id: "D2",
    modules: [optionalModule],
  };
  const allSteps = [...steps, {
    key: "practice-20",
    dimension: untouchedDimension,
    module: optionalModule,
    practice: optionalPractice,
  }];
  const twoDimensions = { ...model, dimensions: [dimension, untouchedDimension] };
  const data: AssessmentData = { D1_M1_10_100: 0 };
  const summary = buildAssessmentDashboardSummary(twoDimensions, allSteps, data, emptyEvidence);
  assert.equal(summary.dimensions[0].status, "in-progress");
  assert.equal(summary.dimensions[1].status, "not-started");
  assert.equal(summary.dimensions[1].missingEvidenceCount, 1);
  assert.equal(summary.missingEvidenceCount, 0);
  assert.equal(summary.missingRequiredAnswerCount, 1);

  const started = buildAssessmentDashboardSummary(twoDimensions, allSteps,
    { ...data, D2_M1_20_100: 0 }, emptyEvidence);
  assert.equal(started.dimensions[1].status, "in-progress");
  assert.equal(started.missingEvidenceCount, 1);
  assert.equal(started.missingRequiredAnswerCount, 1);
});

test("dashboard counts evidence blockers only for practices whose required answers are ready", () => {
  const secondPractice = { ...practice, id: 20, code: "P2", name: "Second practice" };
  const secondStep = { ...steps[0], key: "practice-20", practice: secondPractice };
  const summary = buildAssessmentDashboardSummary(model, [...steps, secondStep], {
    D1_M1_10_100: 0,
    D1_M1_10_101: 1,
    D1_M1_20_100: 0,
  }, emptyEvidence);
  assert.equal(summary.missingRequiredAnswerCount, 1);
  assert.equal(summary.missingEvidenceCount, 1);
  assert.equal(summary.dimensions[0].missingEvidenceCount, 1);
  assert.equal(summary.dimensions[0].requiredComplete, false);
});

test("tracks valid answers separately from answers still missing evidence", () => {
  const data: AssessmentData = {
    D1_M1_10_100: 1,
    D1_M1_10_101: 1,
  };
  const summary = buildAssessmentDashboardSummary(
    model,
    steps,
    data,
    emptyEvidence
  );

  assert.equal(summary.totalCount, 3);
  assert.equal(summary.answeredCount, 2);
  assert.equal(summary.unansweredCount, 1);
  assert.equal(summary.progressPercentage, 67);
  assert.equal(summary.dimensions[0].requiredComplete, false);
  assert.equal(summary.dimensions[0].optionalUnansweredCount, 1);
  assert.equal(summary.dimensions[0].status, "in-progress");
  assert.equal(summary.missingEvidenceCount, 1);
  assert.equal(summary.dimensions[0].missingEvidenceCount, 1);
  assert.equal(summary.missingRequiredAnswerCount, 0);
});

test("completes required items with evidence while quietly tracking an optional blank", () => {
  const data: AssessmentData = {
    D1_M1_10_100: 1,
    D1_M1_10_101: 1,
  };
  const summary = buildAssessmentDashboardSummary(
    model,
    steps,
    data,
    suppliedEvidence
  );

  assert.equal(summary.answeredCount, 2);
  assert.equal(summary.unansweredCount, 1);
  assert.equal(summary.progressPercentage, 67);
  assert.equal(summary.dimensions[0].requiredComplete, true);
  assert.equal(summary.dimensions[0].optionalUnansweredCount, 1);
  assert.equal(summary.dimensions[0].status, "completed");
  assert.equal(summary.missingEvidenceCount, 0);
});

test("all answers can be complete while dashboard still identifies missing practice evidence", () => {
  const data: AssessmentData = { D1_M1_10_100: 0, D1_M1_10_101: 1 };
  const summary = buildAssessmentDashboardSummary(model, steps, data, emptyEvidence);
  assert.equal(summary.progressPercentage, 100);
  assert.equal(summary.missingEvidenceCount, 1);
  assert.equal(summary.missingRequiredAnswerCount, 0);
  assert.equal(summary.dimensions[0].requiredComplete, false);
  const ready = buildAssessmentDashboardSummary(model, steps, data, suppliedEvidence);
  assert.equal(ready.missingEvidenceCount, 0);
  assert.equal(ready.dimensions[0].requiredComplete, true);
});

test("counts ordinary answers and excludes dependencies disabled by a No answer", () => {
  const data: AssessmentData = {
    D1_M1_10_100: 0,
    D1_M1_10_101: 1,
  };
  const summary = buildAssessmentDashboardSummary(
    model,
    steps,
    data,
    suppliedEvidence
  );

  assert.equal(summary.totalCount, 2);
  assert.equal(summary.answeredCount, 2);
  assert.equal(summary.unansweredCount, 0);
  assert.equal(summary.progressPercentage, 100);
  assert.equal(summary.dimensions[0].requiredComplete, true);
});

test("names the assessment stage in the words Home uses", () => {
  assert.equal(getAssessmentStage({ status: "DRAFT", isCompleted: false }, false), "answering");
  assert.equal(getAssessmentStage({ status: "DRAFT", isCompleted: false }, true), "ready");
  assert.equal(getAssessmentStage({ status: "CHANGES_REQUESTED", isCompleted: false }, true), "changes");
  assert.equal(getAssessmentStage({ status: "PENDING_REVIEW", isCompleted: false }, true), "review");
  assert.equal(getAssessmentStage({ status: "COMPLETED", isCompleted: true }, true), "results");
});

test("counts answered practices per module and dimension, and open reviewer requests", () => {
  const untouched = buildDashboardDimensions(model, steps, {}, emptyEvidence);
  assert.equal(untouched[0].modules[0].answeredPractices, 0);
  assert.equal(untouched[0].totalPractices, 1);

  const answered = buildDashboardDimensions(model, steps, { D1_M1_10_100: 0, D1_M1_10_101: 1 }, suppliedEvidence);
  assert.equal(answered[0].answeredPractices, 1);

  const flagged = buildDashboardDimensions(model, steps, {}, emptyEvidence, {
    D1_M1_10_100: { responseKey: "D1_M1_10_100", questionId: 100, validationStatus: "FLAGGED" },
    D1_M1_10_101: { responseKey: "D1_M1_10_101", questionId: 101, validationStatus: "FLAGGED" },
  }, new Set(["D1_M1_10_101"]));
  assert.equal(flagged[0].modules[0].changesLeft, 1);
  assert.equal(flagged[0].modules[0].changesMade, 1);
  assert.equal(flagged[0].changesLeft, 1);
});

test("continues with the next practice that has a reviewer request while changes are requested", () => {
  const evaluations: Record<string, QuestionEvaluationResponse> = {
    D1_M1_10_100: { responseKey: "D1_M1_10_100", questionId: 100, validationStatus: "FLAGGED" },
  };
  assert.equal(findContinuePractice(steps, { formData: {}, evidenceByField: emptyEvidence, questionEvaluations: evaluations, changesRequested: true })?.key, "practice-10");
  assert.equal(findContinuePractice(steps, { formData: { D1_M1_10_100: 0, D1_M1_10_101: 1 }, evidenceByField: suppliedEvidence, questionEvaluations: evaluations,
    respondentUpdatedResponseKeys: new Set(["D1_M1_10_100"]), changesRequested: true }), null);
});

test("corrections continue with required answers or evidence after every reviewer request is addressed", () => {
  const evaluations: Record<string, QuestionEvaluationResponse> = {
    D1_M1_10_100: { responseKey: "D1_M1_10_100", questionId: 100, validationStatus: "FLAGGED", respondentUpdated: true },
  };
  for (const [formData, evidenceByField] of [
    [{}, suppliedEvidence],
    [{ D1_M1_10_100: 0, D1_M1_10_101: 1 }, emptyEvidence],
  ] as const) {
    assert.equal(findContinuePractice(steps, {
      formData, evidenceByField, questionEvaluations: evaluations, changesRequested: true,
    })?.key, "practice-10");
  }
});

test("Continue skips unassigned and locked modules while retaining eligible work", () => {
  const secondStep: AssessmentPracticeStep = {
    ...steps[0], key: "practice-20", module: { ...module, id: 8, code: "M2" }, practice: { ...practice, id: 20 },
  };
  const options = { formData: {}, evidenceByField: emptyEvidence };
  assert.equal(findContinuePractice([...steps, secondStep], { ...options, moduleIds: new Set([8]) }), secondStep);
  assert.equal(findContinuePractice([...steps, secondStep], { ...options, isLocked: step => step.module.id === 7 }), secondStep);
  assert.equal(findContinuePractice([...steps, secondStep], { ...options, moduleIds: new Set() }), null);
  assert.equal(findContinuePractice([...steps, secondStep], { ...options, moduleIds: new Set([99]) }), null);
  assert.equal(findContinuePractice([...steps, secondStep], { ...options, moduleIds: new Set([7]), isLocked: () => true }), null);
});

test("corrections prioritize outstanding reviewer requests over other incomplete practices", () => {
  const secondStep: AssessmentPracticeStep = { ...steps[0], key: "practice-20", practice: { ...practice, id: 20 } };
  const evaluations: Record<string, QuestionEvaluationResponse> = {
    D1_M1_20_100: { responseKey: "D1_M1_20_100", questionId: 100, validationStatus: "FLAGGED" },
  };
  assert.equal(findContinuePractice([...steps, secondStep], {
    formData: {}, evidenceByField: emptyEvidence, questionEvaluations: evaluations, changesRequested: true,
  }), secondStep);
});

test("continues with the first untouched optional practice once required items are complete", () => {
  const optionalPractice = {
    id: 20,
    code: "P2",
    name: "Optional practice",
    questions: [
      {
        id: 200,
        code: "Q4",
        weight: 1,
        text: "Optional context",
        type: "open_answer" as const,
        help: "",
        required: false,
      },
    ],
  };
  const reviewSteps: AssessmentPracticeStep[] = [
    steps[0],
    {
      key: "practice-20",
      dimension,
      module,
      practice: optionalPractice,
    },
  ];
  const data: AssessmentData = {
    D1_M1_10_100: 0,
    D1_M1_10_101: 1,
  };

  assert.equal(
    findContinuePractice(reviewSteps, {
      formData: data,
      evidenceByField: suppliedEvidence,
    })?.key,
    "practice-20"
  );
  assert.equal(findContinuePractice(reviewSteps, {
    formData: data, evidenceByField: suppliedEvidence, changesRequested: true,
  }), null, "corrections do not require untouched optional practices");
});

test("formats the workspace title without duplicating the assessment suffix", () => {
  assert.equal(formatAssessmentTitle(ta, "Cybersecurity"), "Cybersecurity Assessment");
  assert.equal(
    formatAssessmentTitle(ta, "Cybersecurity Assessment"),
    "Cybersecurity Assessment"
  );
});

test("summarizes evaluator feedback overall and by dimension", () => {
  const summary = buildAssessmentDashboardSummary(
    model,
    steps,
    {
      D1_M1_10_100: 1,
      D1_M1_10_101: 1,
    },
    suppliedEvidence,
    {
      D1_M1_10_100: {
        responseKey: "D1_M1_10_100",
        questionId: 100,
        validationStatus: "FLAGGED",
        reviewerNote: "Clarify the implementation details.",
      },
      D1_M1_10_101: {
        responseKey: "D1_M1_10_101",
        questionId: 101,
        validationStatus: "ADJUSTED",
        reviewerNote: "Score adjusted based on the evidence.",
      },
    }
  );

  assert.equal(summary.flaggedCount, 1);
  assert.equal(summary.outstandingFlaggedCount, 1);
  assert.equal(summary.adjustedCount, 1);
  assert.equal(summary.dimensions[0].flaggedCount, 1);
  assert.equal(summary.dimensions[0].outstandingFlaggedCount, 1);
  assert.equal(summary.dimensions[0].adjustedCount, 1);
});

test("dimension warnings only include practices the respondent has moved past", () => {
  const formData = { D1_M1_10_100: false };
  const current = buildAssessmentDashboardSummary(model, steps, formData, emptyEvidence);
  assert.equal(current.dimensions[0].missingRequiredAnswerCount, 1);
  assert.equal(current.dimensions[0].warningIssues.missingRequiredAnswerCount, 0);
  assert.equal(current.warningIssues.missingRequiredAnswerCount, 0);
  assert.equal(current.dimensions[0].requiredComplete, false);

  const departed = buildAssessmentDashboardSummary(model, steps, formData, emptyEvidence, {}, new Set(), new Set([steps[0].key]));
  assert.equal(departed.dimensions[0].warningIssues.missingRequiredAnswerCount, 1);
  assert.equal(departed.warningIssues.missingRequiredAnswerCount, 1);
  assert.equal(departed.answeredCount, current.answeredCount);

  const skipped = buildAssessmentDashboardSummary(model, steps, {}, emptyEvidence, {}, new Set(), new Set([steps[0].key]));
  assert.equal(skipped.dimensions[0].status, "not-started");
  assert.equal(skipped.warningIssues.missingRequiredAnswerCount, 2);
});

test("dashboard warning totals exclude upcoming practices in the same dimension", () => {
  const upcoming = { ...steps[0], key: "upcoming", practice: { ...practice, id: 11 } };
  const summary = buildAssessmentDashboardSummary(model, [...steps, upcoming], {}, emptyEvidence, {}, new Set(), new Set([steps[0].key]));
  assert.equal(summary.dimensions[0].missingRequiredAnswerCount, 4);
  assert.equal(summary.dimensions[0].warningIssues.missingRequiredAnswerCount, 2);
  assert.equal(summary.warningIssues.missingRequiredAnswerCount, 2);
});

test("warning links match departed practices, distinguish repeated module codes and update after corrections", () => {
  const secondPractice = { ...practice, id: 20 };
  const secondModule = { ...module, id: 8, name: "Operations module", practices: [secondPractice] };
  const secondDimension = { ...dimension, id: "D2", modules: [secondModule] };
  const secondStep = { key: "practice-20", dimension: secondDimension, module: secondModule, practice: secondPractice };
  const allSteps = [...steps, secondStep];
  const dimensions = buildDashboardDimensions({ ...model, dimensions: [dimension, secondDimension] }, allSteps, {}, emptyEvidence);
  const modules = dimensions.flatMap(d => d.modules);
  assert.deepEqual(getDashboardWarningModules(modules, {}, emptyEvidence, new Set()), []);
  assert.deepEqual(getDashboardWarningModules(modules, {}, emptyEvidence, new Set([secondStep.key])), [modules[1]]);
  assert.deepEqual(getDashboardWarningModules(modules, {}, emptyEvidence), modules, "returned assessments include all blockers");
  const answers = { D2_M1_20_100: 0, D2_M1_20_101: 1 };
  assert.deepEqual(getDashboardWarningModules(modules, answers, emptyEvidence, new Set([secondStep.key])), [modules[1]], "missing evidence still identifies its module");
  const evidence = new Map([["practice_20_evidence", suppliedEvidence.get("practice_10_evidence")!]]);
  assert.deepEqual(getDashboardWarningModules(modules, answers, evidence, new Set([secondStep.key])), [], "fixed modules leave the warning");
});
