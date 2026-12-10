import test from "node:test";
import assert from "node:assert/strict";
import { assessmentCapabilities as resolveCapabilities, mergeAgentReviews, reviewNeedsAttention } from "../../../../src/app/assessment/evaluation/evaluationState.ts";
import type { AssessmentResponse, AgentEvaluationDraftResponse } from "../../../../src/api/types.ts";
import type { EvaluationQuestion, QuestionReviewDraft } from "../../../../src/app/assessment/evaluation/types.ts";

const assessmentCapabilities: typeof resolveCapabilities = (assessment, user, campaignId, evaluationMode = true) => resolveCapabilities(assessment, user, campaignId, evaluationMode);

const assessment = { id: 1, userId: 10, status: "PENDING_REVIEW", isCompleted: false } as AssessmentResponse;
const admin = { id: 20, role: "ADMIN" as const };
const respondent = { id: 10, role: "USER" as const };
test("only authenticated evaluators in explicit evaluation mode can review submitted assessments", () => {
  for (const role of ["ADMIN", "CURATOR"] as const) {
    assert.deepEqual(assessmentCapabilities(assessment, { id: 20, role }), { canEvaluate: true, canEditEvaluation: true, canEditResponses: false, canSubmit: false, canManage: false });
  }
  for (const user of [respondent, null, undefined]) {
    assert.equal(assessmentCapabilities(assessment, user).canEvaluate, false);
    assert.equal(assessmentCapabilities(assessment, user).canEditResponses, false);
  }
  assert.equal(resolveCapabilities(assessment, admin, "123").canEvaluate, false);
  assert.equal(resolveCapabilities(assessment, admin, "123", true).canEvaluate, true);
  assert.equal(assessmentCapabilities({ ...assessment, status: "DRAFT" }, admin).canEvaluate, false);
});
test("completed and returned evaluations are read-only, while respondents use server editing rights", () => {
  for (const status of ["COMPLETED", "CHANGES_REQUESTED"] as const) {
    const caps = assessmentCapabilities({ ...assessment, status }, admin);
    assert.equal(caps.canEvaluate, true);
    assert.equal(caps.canEditEvaluation, false);
    assert.equal(caps.canEditResponses, false);
  }
  for (const role of ["USER", "CURATOR", "ADMIN"] as const) {
    assert.equal(assessmentCapabilities({ ...assessment, status: "CHANGES_REQUESTED", permissions: { canEditResponses: true, canSubmit: false, canManage: false, canDelete: false, assignedModuleIds: [] } }, { id: 10, role }).canEditResponses, true);
  }
  assert.equal(assessmentCapabilities({ ...assessment, status: "DRAFT", permissions: { canEditResponses: true, canSubmit: false, canManage: false, canDelete: false, assignedModuleIds: [] } }, respondent).canEditResponses, true);
  assert.equal(assessmentCapabilities({ ...assessment, status: "CHANGES_REQUESTED" }, null, "token").canEditResponses, false);
  assert.equal(assessmentCapabilities({ ...assessment, isCompleted: true }, admin).canEditEvaluation, false);
});
test("agent merge protects partial, saved, cleared, and in-flight human reviews", () => {
  const reviews: Record<string, QuestionReviewDraft> = {
    saved: { validationStatus: "ACCEPTED", reviewerNote: "" },
    note: { reviewerNote: "Human note" },
    score: { manualScore: 0, reviewerNote: "" },
    cleared: { reviewerNote: "" },
    untouched: { reviewerNote: "" },
  };
  const draft = { questionEvaluations: Object.fromEntries([...Object.keys(reviews), "foreign"].map(key => [key, { validationStatus: "FLAGGED", reviewerNote: "Agent note" }])) } as AgentEvaluationDraftResponse;
  const result = mergeAgentReviews(reviews, draft, new Set(["cleared"]));
  for (const key of ["saved", "note", "score", "cleared"]) assert.deepEqual(result[key], reviews[key]);
  assert.equal(result.untouched.validationStatus, "FLAGGED");
  assert.equal(result.foreign, undefined);
  assert.equal(reviews.untouched.validationStatus, undefined);
});
test("review navigation includes missing scores and notes even when a status is selected", () => {
  const automatic = { requiresManualScore: false } as EvaluationQuestion;
  const manual = { requiresManualScore: true } as EvaluationQuestion;
  assert.equal(reviewNeedsAttention(automatic, { reviewerNote: "" }), true);
  assert.equal(reviewNeedsAttention(automatic, { validationStatus: "ACCEPTED", reviewerNote: "" }), false);
  assert.equal(reviewNeedsAttention(manual, { validationStatus: "ACCEPTED", reviewerNote: "" }), true);
  assert.equal(reviewNeedsAttention(automatic, { validationStatus: "ADJUSTED", manualScore: 0, reviewerNote: "" }), true);
  assert.equal(reviewNeedsAttention(automatic, { validationStatus: "ADJUSTED", manualScore: 0, reviewerNote: "Evidence differs" }), false);
  assert.equal(reviewNeedsAttention(automatic, { validationStatus: "FLAGGED", reviewerNote: "Please clarify" }), true);
});

test("server permissions distinguish organization readers, contributors and administrators", () => {
  const draft = { ...assessment, shared: true, status: "DRAFT", permissions: { canManage: false, canSubmit: false, canEditResponses: false, canDelete: false, assignedModuleIds: [] } } as AssessmentResponse;
  assert.equal(assessmentCapabilities(draft, respondent, "123").canEditResponses, false);
  const manager = assessmentCapabilities({ ...draft, permissions: { ...draft.permissions!, canManage: true, canSubmit: true } }, admin);
  assert.equal(manager.canManage, true); assert.equal(manager.canSubmit, true); assert.equal(manager.canEditResponses, false);
  const contributor = assessmentCapabilities({ ...draft, permissions: { ...draft.permissions!, canEditResponses: true, assignedModuleIds: [7] } }, respondent);
  assert.equal(contributor.canEditResponses, true); assert.equal(contributor.canSubmit, false); assert.equal(contributor.canManage, false);
});

 test("administrator assessment reads require explicit evaluator entry", () => {
  assert.equal(resolveCapabilities(assessment, admin).canEvaluate, false);
  assert.equal(resolveCapabilities(assessment, admin, null, true).canEvaluate, true);
  assert.equal(resolveCapabilities(assessment, respondent, null, true).canEvaluate, false);
});

 test("campaign expiry freezes drafts while returned work remains editable", () => {
  const expired = { ...assessment, status: "DRAFT", campaignEndsAt: "2000-01-01T00:00:00Z", permissions: { canEditResponses: true, canSubmit: true } } as AssessmentResponse;
  assert.equal(resolveCapabilities(expired, respondent, "123").canEditResponses, false);
  assert.equal(resolveCapabilities(expired, respondent, "123").canSubmit, false);
  assert.equal(resolveCapabilities({ ...expired, status: "CHANGES_REQUESTED" }, respondent, "123").canEditResponses, true);
  assert.equal(resolveCapabilities({ ...expired, status: "CHANGES_REQUESTED" }, respondent, "123").canSubmit, true);
});

test("creator snapshots and missing permissions never authorize editing", () => {
  const draft: AssessmentResponse = { ...assessment, status: "DRAFT" };
  assert.equal(resolveCapabilities(draft, respondent).canEditResponses, false);
  assert.equal(resolveCapabilities(draft, respondent, "legacy-campaign").canSubmit, false);
});
