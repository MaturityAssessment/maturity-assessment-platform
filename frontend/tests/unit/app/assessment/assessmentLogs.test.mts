import type { Messages } from "next-intl";
import { createTranslator } from "next-intl";
import assert from "node:assert/strict";
import { readFileSync as readMessages } from "node:fs";
import test from "node:test";
import type { AssessmentLog, MaturityModel } from "../../../../src/api/types.ts";
import { describeAssessmentLog, formatLogValue, summarizeTeamActivity } from "../../../../src/app/assessment/assessmentLogs.ts";
const l06Messages: Messages = JSON.parse(readMessages(new URL("../../../../messages/en.json", import.meta.url), "utf8"));
const ta = createTranslator({ locale: "en", messages: l06Messages, namespace: "assessment" });

const log: AssessmentLog = {
  id: 1, assessmentId: 23, actorUserId: 7, actorName: "Maria", actorRole: "RESPONDENT",
  action: "ANSWER_CHANGED", targetType: "QUESTION", targetId: 1001, targetLabel: "Q1 — Is a policy in place?",
  beforeValue: { response: 0, answerLabel: "No" }, afterValue: { response: 1, answerLabel: "Yes" },
  occurredAt: "2026-11-12T10:30:00Z",
};

test("describes changes using people and item names", () => {
  assert.equal(describeAssessmentLog(ta, log), "Maria changed the answer to “Q1 — Is a policy in place?”.");
  assert.equal(describeAssessmentLog(ta, { ...log, actorName: "", actorEmail: "maria@example.test", action: "ANSWER_REMOVED" }),
    "maria@example.test cleared the answer to “Q1 — Is a policy in place?”.");
  assert.equal(describeAssessmentLog(ta, { ...log, actorName: null, action: "ASSESSMENT_SUBMITTED" }), "Respondent submitted the assessment.");
});

test("covers every respondent action without exposing event codes", () => {
  for (const action of ["ASSESSMENT_CREATED", "ASSESSMENT_SUBMITTED", "ASSESSMENT_RESUBMITTED", "ASSESSMENT_RESET",
    "REFERENCE_DATE_CHANGED", "ANSWER_ADDED", "ANSWER_CHANGED", "ANSWER_REMOVED", "JUSTIFICATION_CHANGED",
    "REVIEW_UPDATE_CONFIRMED", "EVIDENCE_ADDED", "EVIDENCE_CHANGED", "EVIDENCE_REMOVED"]) {
    const description = describeAssessmentLog(ta, { ...log, action });
    assert.ok(description.startsWith("Maria "));
    assert.ok(!description.includes(action));
    assert.ok(!description.includes("updated “"), `Action ${action} should have its own description`);
  }
});

test("uses the historical option label and retains justification", () => {
  assert.equal(formatLogValue(ta, log, { response: 1, choiceIndex: 1, answerLabel: "Regular reviews", justification: "Reviewed annually" }),
    "Regular reviews\nJustification: Reviewed annually");
  assert.equal(formatLogValue(ta, log, null), "None");
});

test("formats evidence and lifecycle values in readable terms", () => {
  const evidence = { ...log, targetType: "EVIDENCE" };
  assert.equal(formatLogValue(ta, evidence, { type: "FILE", fileName: "policy.pdf", description: "Approved policy",
    collectedAt: "2026-11-01", requirementCode: "report", requirementLabel: "Annual report", referencedQuestions: ["Q1 — Policy"] }),
    "File evidence\npolicy.pdf\nApproved policy\nCollected on: 2026-11-01\nRequirement: Annual report\nReferenced questions: Q1 — Policy");
  assert.equal(formatLogValue(ta, { ...log, targetType: "ASSESSMENT" }, "CHANGES_REQUESTED"), "Changes requested");
});

test("compact rows identify questions by the full public code path", async () => {
  const { buildLogQuestions, assessmentLogTarget, assessmentLogAction } = await import("../../../../src/app/assessment/assessmentLogs.ts");
  const model = { dimensions: [{ id: "GOV", modules: [{ code: "M2", practices: [
    { id: 33, code: "P4", questions: [{ id: 1001, code: "Q3", text: "A long question" }] },
    { id: 34, code: "P5", questions: [{ id: 1002, code: "Q3", text: "Another question with the same local code" }] },
  ] }] }] } as import("../../../../src/api/types.ts").MaturityModel;
  const questions = buildLogQuestions(model);
  assert.equal(assessmentLogTarget(ta, log, questions), "GOV / M2 / P4 / Q3");
  assert.equal(assessmentLogTarget(ta, { ...log, targetId: 1002 }, questions), "GOV / M2 / P5 / Q3");
  assert.equal(assessmentLogTarget(ta, log, new Map()), "Q1");
  assert.equal(assessmentLogTarget(ta, { ...log, targetType: "EVIDENCE" }, questions), "Evidence");
  assert.equal(assessmentLogAction(ta, log.action), "Answer changed");
  assert.equal(buildLogQuestions(null).size, 0);
});

test("hierarchical filters scope options and clear descendants on parent changes", async () => {
  const { changeLogFilter, emptyLogFilters, logFilterOptions } = await import("../../../../src/app/assessment/assessmentLogs.ts");
  const model = { dimensions: [
    { id: "D1", modules: [{ code: "M1", practices: [{ id: 1, questions: [{ id: 11 }] }, { id: 2, questions: [{ id: 22 }] }] }] },
    { id: "D2", modules: [{ code: "M1", practices: [{ id: 3, questions: [{ id: 33 }] }] }, { code: "M2", practices: [] }] },
  ] } as import("../../../../src/api/types.ts").MaturityModel;
  assert.equal(logFilterOptions(model, emptyLogFilters).modules.length, 0);
  assert.equal(logFilterOptions(model, emptyLogFilters).practices.length, 0);
  const selected = { dimensionId: "D1", moduleCode: "M1", practiceId: "1", questionId: "11" };
  assert.deepEqual(logFilterOptions(model, selected).questions.map(q => q.id), [11]);
  assert.deepEqual(logFilterOptions(model, { ...selected, dimensionId: "D2" }).practices.map(p => p.id), [3]);
  assert.deepEqual(changeLogFilter(selected, "dimensionId", "D2"), { dimensionId: "D2", moduleCode: "", practiceId: "", questionId: "" });
  assert.deepEqual(changeLogFilter(selected, "moduleCode", ""), { dimensionId: "D1", moduleCode: "", practiceId: "", questionId: "" });
  assert.equal(changeLogFilter(selected, "practiceId", "2").questionId, "");
});

test("row shortcuts select the full question hierarchy or the evidence practice", async () => {
  const { logEntryFilters } = await import("../../../../src/app/assessment/assessmentLogs.ts");
  const model = { dimensions: [
    { id: "D1", modules: [{ code: "M1", practices: [{ id: 10, questions: [{ id: 1001 }] }] }] },
    { id: "D2", modules: [{ code: "M1", practices: [{ id: 20, questions: [{ id: 2001 }] }] }] },
  ] } as import("../../../../src/api/types.ts").MaturityModel;
  assert.deepEqual(logEntryFilters(log, model), { dimensionId: "D1", moduleCode: "M1", practiceId: "10", questionId: "1001" });
  const evidence = { ...log, targetType: "EVIDENCE", targetId: 1001, beforeValue: { practiceId: 10 }, afterValue: { practiceId: 20 } };
  assert.deepEqual(logEntryFilters(evidence, model), { dimensionId: "D2", moduleCode: "M1", practiceId: "20", questionId: "" });
  assert.deepEqual(logEntryFilters({ ...evidence, afterValue: null }, model), { dimensionId: "D1", moduleCode: "M1", practiceId: "10", questionId: "" });
  assert.equal(logEntryFilters({ ...log, targetType: "ASSESSMENT" }, model), null);
  assert.equal(logEntryFilters(log, null), null);
  assert.equal(logEntryFilters({ ...log, targetId: 9999 }, model), null);
});

test("evaluator events and before/after reviews use readable descriptions", async () => {
  const { assessmentLogAction } = await import("../../../../src/app/assessment/assessmentLogs.ts");
  const review = { ...log, actorRole: "EVALUATOR", action: "QUESTION_REVIEW_CHANGED" };
  assert.equal(describeAssessmentLog(ta, review), "Maria updated the review of “Q1 — Is a policy in place?”.");
  assert.equal(formatLogValue(ta, review, { validationStatus: "FLAGGED", manualScore: null, reviewerNote: "Clarify the policy" }),
    "Review: Changes requested\nNo manual score\nReviewer note: Clarify the policy");
  assert.equal(formatLogValue(ta, review, { validationStatus: "ACCEPTED", manualScore: 1, reviewerNote: null }),
    "Review: Accepted\nManual score: 1\nNo reviewer note");
  for (const action of ["QUESTION_REVIEW_CHANGED", "EVALUATOR_REMARKS_CHANGED", "EVALUATION_COMPLETED", "CHANGES_REQUESTED"]) {
    assert.ok(!describeAssessmentLog(ta, { ...review, action }).includes("updated “"));
    assert.notEqual(assessmentLogAction(ta, action), "Item updated");
  }
});

test("lifecycle milestones distinguish creation, status changes, and ordinary edits", async () => {
  const { isLifecycleLog, logStatusTransition, logActivityViews } = await import("../../../../src/app/assessment/assessmentLogs.ts");
  assert.equal(isLifecycleLog(log), false);
  const created = { ...log, action: "ASSESSMENT_CREATED", beforeValue: null, afterValue: { status: "DRAFT" } };
  assert.equal(isLifecycleLog(created), true);
  assert.equal(logStatusTransition(ta, created), "Created · Draft");
  assert.equal(logStatusTransition(ta, { ...log, beforeValue: "DRAFT", afterValue: "PENDING_REVIEW" }), "Draft → Pending review");
  assert.equal(logStatusTransition(ta, { ...log, beforeValue: { status: "PENDING_REVIEW" }, afterValue: { status: "CHANGES_REQUESTED" } }), "Pending review → Changes requested");
  assert.equal(logStatusTransition(ta, { ...log, action: "ASSESSMENT_RESET", beforeValue: "DRAFT", afterValue: "DRAFT" }), "Draft");
  assert.equal(isLifecycleLog({ ...log, action: "ASSESSMENT_STATUS_CHANGED" }), true);
  assert.equal(logActivityViews.length, 5);
});

const activityModel: MaturityModel = {
  id: 1, name: "Security", description: "", isActive: true,
  dimensions: [{ id: "D1", name: "Controls", description: "", modules: [
    { id: 7, code: "M1", name: "Access", practices: [
      { id: 10, name: "Policy", questions: [{ id: 1001, type: "boolean", text: "Policy?", weight: 1, help: "" }] },
    ] },
    { id: 8, code: "M2", name: "Recovery", practices: [
      { id: 20, name: "Backups", questions: [{ id: 2001, type: "boolean", text: "Backups?", weight: 1, help: "" }] },
    ] },
  ] }],
};
const activityLog = (id: number, patch: Partial<AssessmentLog> = {}): AssessmentLog => ({
  ...log, id, occurredAt: `2026-12-06T16:00:0${id}Z`, ...patch,
});

test("team activity combines answer and evidence edits within the same module, keeping the latest time", () => {
  const newest = activityLog(3);
  const items = summarizeTeamActivity(ta, [newest,
    activityLog(2, { action: "EVIDENCE_ADDED", targetType: "EVIDENCE", targetId: 77, afterValue: { practiceId: 10 } }),
    activityLog(1, { action: "EVIDENCE_REMOVED", targetType: "EVIDENCE", targetId: 78, afterValue: null, beforeValue: { practiceId: 10 } }),
  ], activityModel);
  assert.deepEqual(items, [{ id: newest.id, actorUserId: 7, text: "Maria worked on Access.", occurredAt: newest.occurredAt }]);
});

test("team activity retains evidence changes from another module", () => {
  const items = summarizeTeamActivity(ta, [activityLog(3),
    activityLog(2, { action: "EVIDENCE_ADDED", targetType: "EVIDENCE", targetId: 77, afterValue: { practiceId: 20 } }),
    activityLog(1, { action: "ASSESSMENT_CREATED", targetType: "ASSESSMENT", targetId: 23 }),
  ], activityModel);
  assert.deepEqual(items.map(item => item.text), [
    "Maria worked on Access.", "Maria worked on Recovery.", "Maria created the assessment.",
  ]);
});

test("team activity groups by module identity even when two modules share a name", () => {
  const sameNames: MaturityModel = { ...activityModel, dimensions: activityModel.dimensions.map(dimension => ({
    ...dimension, modules: dimension.modules.map(module => ({ ...module, name: "Controls" })),
  })) };
  const items = summarizeTeamActivity(ta, [activityLog(2), activityLog(1, { targetId: 2001 })], sameNames);
  assert.deepEqual(items.map(item => item.id), [2, 1]);
});

test("unresolved activity stays separate instead of disappearing into a known module", () => {
  for (const patch of [
    { action: "EVIDENCE_ADDED", targetType: "EVIDENCE", targetId: 77, afterValue: { practiceId: 9999 } },
    { targetId: 9999 },
  ]) {
    const unresolved = activityLog(1, patch);
    const items = summarizeTeamActivity(ta, [activityLog(2), unresolved], activityModel);
    assert.equal(items.length, 2);
    assert.equal(items[1].text, describeAssessmentLog(ta, unresolved));
  }
});

test("evidence activity uses the last known practice for deletions or unrecognized current metadata", () => {
  for (const afterValue of [null, "legacy metadata", { practiceId: 9999 }]) {
    const items = summarizeTeamActivity(ta, [activityLog(1, {
      action: "EVIDENCE_REMOVED", targetType: "EVIDENCE", targetId: 77,
      afterValue, beforeValue: { practiceId: 20 },
    })], activityModel);
    assert.equal(items[0].text, "Maria worked on Recovery.");
  }
});

test("team activity preserves different actors and lifecycle boundaries, and limits the resulting items", () => {
  const logs = [activityLog(4), activityLog(3, { actorUserId: 8, actorName: "Rui" }),
    activityLog(2, { action: "ASSESSMENT_SUBMITTED", targetType: "ASSESSMENT", targetId: 23 }), activityLog(1)];
  assert.deepEqual(summarizeTeamActivity(ta, logs, activityModel, 10).map(item => item.id), [4, 3, 2, 1]);
  assert.deepEqual(summarizeTeamActivity(ta, logs, activityModel).map(item => item.id), [4, 3, 2]);
  assert.deepEqual(summarizeTeamActivity(ta, logs, activityModel, 0), []);
  assert.deepEqual(summarizeTeamActivity(ta, [], activityModel), []);
});

test("repeated administrative actions collapse only for the same actor and target", () => {
  const patch = { action: "MODULE_ASSIGNEES_CHANGED", targetType: "MODULE", targetId: 7 };
  const items = summarizeTeamActivity(ta, [activityLog(4, patch), activityLog(3, patch),
    activityLog(2, { ...patch, targetId: 8 }), activityLog(1, { ...patch, actorUserId: 8 }),
  ], activityModel);
  assert.deepEqual(items.map(item => item.id), [4, 2, 1]);
});

test("mode and assignment activity names settings separately from saved contributions", () => {
  const mode={...log,action:"MODULE_ASSIGNMENT_MODE_CHANGED",targetType:"ASSESSMENT"};
  assert.match(describeAssessmentLog(ta,mode),/module assignment settings/);
  assert.equal(formatLogValue(ta,mode,{enabled:true,assignments:[]}),"Module assignments enabled");
  assert.equal(formatLogValue(ta,mode,{enabled:false}),"Module assignments disabled");
  assert.equal(formatLogValue(ta,{...log,action:"MODULE_ASSIGNEES_CHANGED"},{assignees:["Ana"]}),"Assigned people: Ana");
});
