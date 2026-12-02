import type { Messages } from "next-intl";
import { createTranslator } from "next-intl";
import assert from "node:assert/strict";
import { readFileSync, readFileSync as readMessages } from "node:fs";
import test from "node:test";
import type { AssessmentData, Question } from "../../../../src/api/types.ts";
import type { AssessmentPracticeStep } from "../../../../src/app/assessment/AssessmentStep.tsx";
import {
  getAssessmentCompletionIssueLabel,
  getAssessmentPracticeProgress,
  getAssessmentPracticeRailState,
  getAssessmentPracticeRouteChangeAction,
  getFieldName,
  sumAssessmentCompletionIssues,
} from "../../../../src/app/assessment/assessmentFlowUtils.ts";
const l06Messages: Messages = JSON.parse(readMessages(new URL("../../../../messages/en.json", import.meta.url), "utf8"));
const ta = createTranslator({ locale: "en", messages: l06Messages, namespace: "assessment" });

function buildStep(questions: Question[]): AssessmentPracticeStep {
  return {
    key: "dimension/module/practice",
    dimension: {
      id: "dimension",
      name: "Dimension",
      modules: [],
    },
    module: {
      code: "module",
      name: "Module",
      practices: [],
    },
    practice: {
      id: 10,
      code: "practice",
      name: "Practice",
      questions,
    },
  };
}

function field(step: AssessmentPracticeStep, question: Question) {
  return getFieldName(step, question);
}

test("optional unanswered questions count toward the total but do not block required completion", () => {
  const requiredQuestion: Question = {
    id: 1,
    weight: 1,
    text: "Required",
    type: "boolean",
    help: "",
    required: true,
  };
  const optionalQuestion: Question = {
    id: 2,
    weight: 1,
    text: "Optional",
    type: "open_answer",
    help: "",
    required: false,
  };
  const step = buildStep([requiredQuestion, optionalQuestion]);
  const requiredField = field(step, requiredQuestion);
  const formData: AssessmentData = {
    [requiredField]: 1,
  };

  const progress = getAssessmentPracticeProgress(step, formData, new Map());

  assert.equal(progress.answeredCount, 1);
  assert.equal(progress.totalEnabledQuestions, 2);
  assert.equal(progress.isRequiredComplete, true);
  assert.equal(progress.isFullyAnswered, false);
});

test("ordinary answers count as answered while disabled dependencies are excluded", () => {
  const parent: Question = {
    id: 1,
    code: "parent",
    weight: 1,
    text: "Parent",
    type: "boolean",
    help: "",
    required: true,
  };
  const otherQuestion: Question = {
    id: 2,
    weight: 1,
    text: "Other question",
    type: "boolean",
    help: "",
    required: true,
  };
  const dependent: Question = {
    id: 3,
    weight: 1,
    text: "Dependent",
    type: "boolean",
    help: "",
    required: true,
    dependsOnQuestionCode: "parent",
  };
  const step = buildStep([parent, otherQuestion, dependent]);
  const parentField = field(step, parent);
  const otherField = field(step, otherQuestion);
  const formData: AssessmentData = {
    [parentField]: 0,
    [otherField]: 1,
  };

  const progress = getAssessmentPracticeProgress(step, formData, new Map());

  assert.equal(progress.answeredCount, 2);
  assert.equal(progress.totalEnabledQuestions, 2);
  assert.equal(progress.isRequiredComplete, true);
  assert.equal(progress.isFullyAnswered, true);
});

test("invalid numeric responses count as answered but do not count as complete", () => {
  const question: Question = {
    id: 1,
    weight: 1,
    text: "Percentage",
    type: "percentage",
    help: "",
    required: true,
    rangeMin: 0,
    rangeMax: 100,
    rangeHighValueIsMaximum: true,
  };
  const step = buildStep([question]);
  const questionField = field(step, question);
  const formData: AssessmentData = {
    [questionField]: 120,
  };

  const progress = getAssessmentPracticeProgress(step, formData, new Map());

  assert.equal(progress.answeredCount, 1);
  assert.equal(progress.totalEnabledQuestions, 1);
  assert.equal(progress.isRequiredComplete, false);
  assert.equal(progress.isFullyAnswered, false);
});

test("a missing response is not counted as a valid answer", () => {
  const question: Question = {
    id: 1,
    weight: 1,
    text: "Required",
    type: "boolean",
    help: "",
    required: true,
  };
  const step = buildStep([question]);
  const formData: AssessmentData = {};

  const progress = getAssessmentPracticeProgress(step, formData, new Map());

  assert.equal(progress.answeredCount, 0);
  assert.equal(progress.isRequiredComplete, false);
  assert.equal(progress.isFullyAnswered, false);
});

test("required evidence affects completion without changing answered progress", () => {
  const question: Question = {
    id: 1,
    weight: 1,
    text: "Evidence",
    type: "boolean",
    help: "",
    required: true,
  };
  const step = buildStep([question]);
  step.practice.requiresEvidence = true;
  const questionField = field(step, question);
  const formData: AssessmentData = {
    [questionField]: 1,
  };

  const withoutEvidence = getAssessmentPracticeProgress(
    step,
    formData,
    new Map()
  );
  const withEvidence = getAssessmentPracticeProgress(
    step,
    formData,
    new Map([
      [
        `practice_${step.practice.id}_evidence`,
        [
          {
            id: "evidence-link",
            practiceId: step.practice.id!,
            type: "link",
            description: "",
            file: null,
            url: "https://example.com/evidence",
          },
        ],
      ],
    ])
  );

  assert.equal(withoutEvidence.answeredCount, 1);
  assert.equal(withoutEvidence.isRequiredComplete, false);
  assert.equal(withoutEvidence.missingEvidenceCount, 1);
  assert.equal(getAssessmentCompletionIssueLabel(ta, withoutEvidence), "Required evidence missing");
  assert.equal(withEvidence.missingEvidenceCount, 0);
  assert.equal(getAssessmentCompletionIssueLabel(ta, withEvidence), "");
  assert.equal(withEvidence.answeredCount, 1);
  assert.equal(withEvidence.isRequiredComplete, true);
});

test("practice evidence accepts files or links before optional questions are answered", () => {
  const question: Question = {
    id: 1,
    weight: 1,
    text: "Provide maintenance regulatory files",
    type: "boolean",
    help: "",
    required: false,
  };
  const step = buildStep([question]);
  step.practice.requiresEvidence = true;
  const questionField = field(step, question);
  const formData: AssessmentData = {};

  const missing = getAssessmentPracticeProgress(step, formData, new Map());
  const withLink = getAssessmentPracticeProgress(
    step,
    formData,
    new Map([
      [
        `practice_${step.practice.id}_evidence`,
        [
          {
            id: "evidence-link",
            practiceId: step.practice.id!,
            type: "link",
            description: "",
            file: null,
            url: "https://example.com/evidence",
          },
        ],
      ],
    ])
  );
  const file = new File(["evidence"], "maintenance.pdf", {
    type: "application/pdf",
  });
  const complete = getAssessmentPracticeProgress(
    step,
    formData,
    new Map([
      [
        `practice_${step.practice.id}_evidence`,
        [
          {
            id: "matching-file",
            practiceId: step.practice.id!,
            type: "file",
            description: "",
            file,
            fileName: file.name,
            url: "",
          },
        ],
      ],
    ])
  );

  assert.equal(missing.answeredCount, 0);
  assert.equal(missing.isRequiredComplete, false);
  assert.equal(withLink.answeredCount, 0);
  assert.equal(withLink.isRequiredComplete, true);
  assert.equal(complete.answeredCount, 0);
  assert.equal(complete.isRequiredComplete, true);
  assert.equal(complete.isFullyAnswered, false);
});

test("optional practice evidence does not block required completion", () => {
  const question: Question = {
    id: 1,
    weight: 1,
    text: "Provide optional supporting evidence",
    type: "boolean",
    help: "",
    required: false,
  };
  const step = buildStep([question]);
  step.practice.requiresEvidence = false;

  const progress = getAssessmentPracticeProgress(step, {}, new Map());

  assert.equal(progress.answeredCount, 0);
  assert.equal(progress.isRequiredComplete, true);
  assert.equal(progress.isFullyAnswered, false);
});

test("rail state distinguishes current, complete, incomplete-behind, and following practices", () => {
  assert.equal(getAssessmentPracticeRailState(1, 1, false), "current");
  assert.equal(getAssessmentPracticeRailState(3, 1, true), "completed");
  assert.equal(
    getAssessmentPracticeRailState(0, 1, false),
    "behind-incomplete"
  );
  assert.equal(getAssessmentPracticeRailState(2, 1, false), "following");
});

test("practice pages isolate question scrolling from animated practice navigation", () => {
  const source = readFileSync(
    new URL("../../../../src/app/assessment/AssessmentStep.tsx", import.meta.url),
    "utf8"
  );

  assert.match(source, /practiceSteps\.map/);
  assert.match(source, /data-practice-pager/);
  assert.match(source, /data-practice-scroll/);
  assert.match(source, /className="relative min-h-0 min-w-0 overflow-clip"/);
  assert.match(source, /absolute inset-0 h-full min-h-0 overflow-y-auto/);
  assert.match(source, /overflow-y-auto overscroll-y-contain/);
  assert.match(source, /transition-transform duration-500/);
  assert.match(source, /practiceIndex < visiblePracticeIndex/);
  assert.match(source, /practiceIndex > visiblePracticeIndex/);
  assert.doesNotMatch(source, /pager\.(scrollTop|scrollTo)/);
  assert.match(source, /node\.inert = !isVisible/);
  assert.doesNotMatch(source, /\bsnap-(start|always|end|proximity|mandatory)\b/);
  assert.match(source, /ta\("previousPractice"\)/);
  assert.ok(
    source.indexOf("Previous Practice") <
      source.indexOf('className="space-y-4"')
  );
  assert.match(source, /inline-flex flex-col items-center/);
  assert.doesNotMatch(source, /border border-indigo-200 bg-white/);
});

test("stale internal route acknowledgements wait for the latest practice target", () => {
  assert.equal(
    getAssessmentPracticeRouteChangeAction(
      "practice-2",
      null,
      "practice-3"
    ),
    "await-internal-route"
  );
  assert.equal(
    getAssessmentPracticeRouteChangeAction(
      "practice-3",
      null,
      "practice-3"
    ),
    "acknowledge-explicit"
  );
  assert.equal(
    getAssessmentPracticeRouteChangeAction(
      "practice-1",
      null,
      null
    ),
    "scroll-from-route"
  );
});

test("empty practices need no evidence and dependency cycles are inactive", () => {
  const empty = buildStep([]);
  empty.practice.requiresEvidence = true;
  assert.equal(getAssessmentPracticeProgress(empty, {}, new Map()).isRequiredComplete, true);
  const parent: Question = { id: 1, text: "Parent", type: "boolean", weight: 1, help: "", dependsOnQuestionId: 2 };
  const child: Question = { ...parent, id: 2, dependsOnQuestionId: 1 };
  const hidden = buildStep([parent, child]);
  hidden.practice.requiresEvidence = true;
  assert.equal(getAssessmentPracticeProgress(hidden, {}, new Map()).isRequiredComplete, true);
  assert.equal(getAssessmentPracticeProgress(hidden, {}, new Map()).missingEvidenceCount, 0);
});

test("completion hints prioritize missing and invalid answers before practice evidence", () => {
  const step = buildStep([
    { id: 1, text: "Required", type: "boolean", required: true, weight: 1, help: "" },
    { id: 2, text: "Number", type: "numeric", rangeMin: 0, rangeMax: 10, weight: 1, help: "" },
    { id: 3, text: "Optional", type: "boolean", weight: 1, help: "" },
  ]);
  step.practice.requiresEvidence = true;
  const progress = getAssessmentPracticeProgress(step, { [getFieldName(step, step.practice.questions[1])]: 11 }, new Map());
  assert.equal(progress.missingRequiredAnswerCount, 1);
  assert.equal(progress.invalidAnswerCount, 1);
  assert.equal(progress.missingEvidenceCount, 0);
  assert.equal(getAssessmentCompletionIssueLabel(ta, progress), "1 required answer missing · 1 answer needs correction");
  const total = sumAssessmentCompletionIssues([progress, progress]);
  assert.equal(getAssessmentCompletionIssueLabel(ta, total), "2 required answers missing · 2 answers need correction");

  const requiredField = getFieldName(step, step.practice.questions[0]);
  const numericField = getFieldName(step, step.practice.questions[1]);
  const invalid = getAssessmentPracticeProgress(step, { [requiredField]: 0, [numericField]: 11 }, new Map());
  assert.equal(invalid.missingEvidenceCount, 0);
  assert.equal(invalid.isRequiredComplete, false);

  // Optional unanswered items do not delay the evidence warning.
  const answered = getAssessmentPracticeProgress(step, { [requiredField]: 0 }, new Map());
  assert.equal(answered.answeredCount, 1);
  assert.equal(answered.missingEvidenceCount, 1);
  assert.equal(answered.isRequiredComplete, false);
  assert.equal(getAssessmentCompletionIssueLabel(ta, answered), "Required evidence missing");
  assert.equal(getAssessmentPracticeProgress(step, {}, new Map()).missingEvidenceCount, 0);
});

test("invalid evidence remains missing and optional evidence does not create a blocker", () => {
  const step = buildStep([{ id: 1, text: "Optional", type: "boolean", weight: 1, help: "" }]);
  step.practice.requiresEvidence = true;
  const evidence = new Map([["practice_10_evidence", [{ id: "bad", practiceId: 10, type: "link" as const, url: "http://example.com", description: "", file: null }]]]);
  assert.equal(getAssessmentPracticeProgress(step, {}, evidence).missingEvidenceCount, 1);
  step.practice.requiresEvidence = false;
  assert.equal(getAssessmentCompletionIssueLabel(ta, getAssessmentPracticeProgress(step, {}, evidence)), "");
});
