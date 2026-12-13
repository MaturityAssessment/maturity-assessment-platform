import assert from "node:assert/strict";
import test from "node:test";
import type { AssessmentLog, AssessmentResponse, MaturityModel, Question } from "../../../../src/api/types.ts";
import type { CollaborationState } from "../../../../src/app/assessment/sharedAssessments.ts";
import {
  buildWorkDetail,
  homeStage,
  initials,
  isOwnWork,
  latestFinished,
  mergeActivity,
  nextStep,
  questionModules,
  RESULTS_ON_HOME_DAYS,
  selectOngoingWork,
  summarizeActivity,
  workHref,
} from "../../../../src/app/dashboard/homeWork.ts";

const NOW = Date.parse("2026-12-06T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const iso = (offset: number) => new Date(NOW - offset).toISOString();

function assessment(patch: Partial<AssessmentResponse>): AssessmentResponse {
  return { id: 1, overallAverage: null, overallMaturityLevel: null, isCompleted: false, status: "DRAFT", createdAt: iso(10 * DAY), userId: 7, permissions: { canRead: true, canEditResponses: true, canEditAllModules: true, canSubmit: true, canManage: true, canDelete: false, assignedModuleIds: [] }, ...patch };
}

const question = (id: number): Question => ({ id, weight: 1, text: `Q${id}`, type: "boolean", help: "", required: true });

// Two modules: M1 (practices 10, 11) and M2 (practice 20).
const MODEL = {
  id: 3, name: "Model", description: "", isActive: true,
  dimensions: [{
    id: "D1", name: "Dimension",
    modules: [
      { id: 101, code: "M1", name: "Access control", practices: [
        { id: 10, code: "AC-1", name: "Accounts", questions: [question(1)] },
        { id: 11, code: "AC-2", name: "Reviews", questions: [question(2)] },
      ] },
      { id: 102, code: "M2", name: "Operations", practices: [
        { id: 20, code: "OP-1", name: "Backups", questions: [question(3)] },
      ] },
    ],
  }],
} as unknown as MaturityModel;

const answer = (practiceId: number, moduleCode: string, questionId: number) => ({
  [`q${questionId}`]: { responseKey: `D1_${moduleCode}_${practiceId}_${questionId}`, questionId, response: true, initialScore: null },
});

test("stages map statuses to Home's words and keep results for 14 days", () => {
  assert.equal(homeStage(assessment({ status: "DRAFT" }), NOW), "answering");
  assert.equal(homeStage(assessment({ status: "CHANGES_REQUESTED" }), NOW), "changes");
  assert.equal(homeStage(assessment({ status: "PENDING_REVIEW" }), NOW), "review");
  assert.equal(homeStage(assessment({ status: "COMPLETED", updatedAt: iso(RESULTS_ON_HOME_DAYS * DAY) }), NOW), "results");
  assert.equal(homeStage(assessment({ status: "COMPLETED", updatedAt: iso(RESULTS_ON_HOME_DAYS * DAY + 1) }), NOW), null);
});

test("own work: personal assessments of the viewer and team work they manage or answer", () => {
  assert.equal(isOwnWork(assessment({ userId: 7 }), 7), true);
  assert.equal(isOwnWork(assessment({ userId: 8 }), 7), true);
  const team = (canManage: boolean, assignedModuleIds: number[]) => assessment({ shared: true, userId: 8,
    permissions: { canManage, canSubmit: false, canEditResponses: assignedModuleIds.length > 0, canDelete: false, assignedModuleIds } });
  assert.equal(isOwnWork(team(true, []), 7), true);
  assert.equal(isOwnWork(team(false, [101]), 7), true);
  assert.equal(isOwnWork(team(false, []), 7), false);
});

test("ongoing work puts requested changes first, then the most recent, and leaves old results out", () => {
  const items = selectOngoingWork([
    assessment({ id: 1, status: "PENDING_REVIEW", updatedAt: iso(1 * DAY) }),
    assessment({ id: 2, status: "DRAFT", updatedAt: iso(3 * DAY) }),
    assessment({ id: 3, status: "DRAFT", updatedAt: iso(1 * DAY) }),
    assessment({ id: 4, status: "CHANGES_REQUESTED", updatedAt: iso(5 * DAY) }),
    assessment({ id: 5, status: "COMPLETED", updatedAt: iso(2 * DAY) }),
    assessment({ id: 6, status: "COMPLETED", updatedAt: iso(40 * DAY) }),
    assessment({ id: 7, status: "DRAFT", userId: 99, permissions: undefined }),
  ], 7, NOW);
  assert.deepEqual(items.map(item => [item.assessment.id, item.stage]),
    [[4, "changes"], [1, "review"], [3, "answering"], [5, "results"], [2, "answering"]]);
});

test("latest finished assessment ignores age and other people's work", () => {
  const latest = latestFinished([
    assessment({ id: 1, status: "COMPLETED", updatedAt: iso(90 * DAY) }),
    assessment({ id: 2, status: "COMPLETED", updatedAt: iso(30 * DAY) }),
    assessment({ id: 3, status: "COMPLETED", updatedAt: iso(1 * DAY), userId: 99, permissions: undefined }),
    assessment({ id: 4, status: "DRAFT" }),
  ], 7);
  assert.equal(latest?.id, 2);
  assert.equal(latestFinished([assessment({ status: "DRAFT" })], 7), null);
});

test("personal work: every module is the viewer's and the next practice is the first unanswered", () => {
  const detail = buildWorkDetail(assessment({ id: 42, questionEvaluations: answer(10, "M1", 1) }), MODEL, null);
  assert.deepEqual(detail.modules.map(m => [m.name, m.answered, m.total, m.state, m.mine]),
    [["Access control", 1, 2, "progress", true], ["Operations", 0, 1, "todo", true]]);
  assert.equal(detail.answeredPractices, 1);
  assert.equal(detail.totalPractices, 3);
  assert.equal(detail.next?.practiceName, "Reviews");
  assert.equal(detail.next?.left, 1);
  assert.equal(detail.next?.href, "/assessment/D1/M1/AC-2?draftId=42");
});

test("team work: next practice only in assigned modules, unassigned modules marked once people are known", () => {
  const collaboration: CollaborationState = {
  moduleAssignmentsEnabled: true, collaborationRevision: 0, contributors: [],
    assignments: [{ moduleId: 101, people: [{ id: 8, name: "Joana Lopes", email: "j@example.com", organizationName: "Org" }] }],
    eligiblePeople: [], invitations: [], practices: [],
  };
  const team = assessment({ id: 5, shared: true, moduleAssignmentsEnabled: true, campaignId: 9, questionEvaluations: { ...answer(10, "M1", 1), ...answer(11, "M1", 2) },
    permissions: { canManage: true, canSubmit: true, canEditResponses: true, canDelete: false, assignedModuleIds: [102] } });
  const detail = buildWorkDetail(team, MODEL, collaboration);
  assert.deepEqual(detail.modules.map(m => [m.name, m.state, m.mine, m.assignees.length]),
    [["Access control", "done", false, 1], ["Operations", "unassigned", true, 0]]);
  assert.equal(detail.next?.moduleName, "Operations");
  assert.equal(detail.next?.href, "/assessment/D1/M2/OP-1?draftId=5&campaignId=9");
  assert.equal(buildWorkDetail(team, MODEL, null).modules[1].state, "todo");
  const notAssigned = assessment({ ...team, permissions: { ...team.permissions!, assignedModuleIds: [] } });
  assert.equal(buildWorkDetail(notAssigned, MODEL, collaboration).next, null);
});

test("next step follows the stage, the person's modules and who can submit", () => {
  const personal = assessment({ id: 42, questionEvaluations: answer(10, "M1", 1) });
  const step = (item: AssessmentResponse, stage: Parameters<typeof nextStep>[0]["stage"], detail = buildWorkDetail(item, MODEL, null)) => nextStep({ assessment: item, stage }, detail);
  assert.equal(step(personal, "answering").kind, "practice");
  assert.equal(nextStep({ assessment: personal, stage: "answering" }).kind, "open");
  assert.deepEqual(step(personal, "review"), { kind: "review", href: "/assessment?draftId=42" });
  assert.deepEqual(step(personal, "results"), { kind: "results", href: "/assessment?draftId=42&tab=results" });
  const finished = assessment({ id: 42, questionEvaluations: { ...answer(10, "M1", 1), ...answer(11, "M1", 2), ...answer(20, "M2", 3) } });
  assert.deepEqual(step(finished, "answering"), { kind: "submit", href: "/assessment?draftId=42&step=submission-review" });
  assert.equal(step(finished, "changes").kind, "changes");
  const permissions = { canManage: true, canSubmit: true, canEditResponses: true, canDelete: false, assignedModuleIds: [] as number[] };
  const managing = assessment({ id: 5, shared: true, permissions });
  assert.deepEqual(step(managing, "answering"), { kind: "team", href: "/assessment?draftId=5&tab=team" });
  const answering = assessment({ id: 5, shared: true, questionEvaluations: answer(20, "M2", 3), permissions: { ...permissions, canSubmit: false, assignedModuleIds: [102] } });
  assert.equal(step(answering, "answering").kind, "answered");
  assert.equal(workHref(assessment({ id: 8, campaignId: 3 }), "results"), "/assessment?draftId=8&campaignId=3&tab=results");
});

test("completed team drafts lead managers to submission review, including managers without modules", () => {
  for (const assignedModuleIds of [[], [101]]) {
    const team = assessment({ id: 42, shared: true, campaignId: 9,
      questionEvaluations: { ...answer(10, "M1", 1), ...answer(11, "M1", 2), ...answer(20, "M2", 3) },
      permissions: { canManage: true, canSubmit: true, canEditResponses: assignedModuleIds.length > 0, canDelete: false, assignedModuleIds },
    });
    assert.deepEqual(nextStep({ assessment: team, stage: "answering" }, buildWorkDetail(team, MODEL, null)),
      { kind: "submit", href: "/assessment?draftId=42&campaignId=9&step=submission-review" });
  }
});

test("expired campaign drafts open read-only instead of offering practices or submission", () => {
  for (const shared of [false, true]) for (const complete of [false, true]) {
    const draft = assessment({ id: 42, shared, campaignId: 9, campaignEndsAt: new Date(NOW).toISOString(),
      questionEvaluations: complete ? { ...answer(10, "M1", 1), ...answer(11, "M1", 2), ...answer(20, "M2", 3) } : {},
      // Even permissions loaded just before the deadline must not offer editing after it.
      permissions: { canManage: shared, canSubmit: true, canEditResponses: true, canDelete: false, assignedModuleIds: [101, 102] },
    });
    const item = { assessment: draft, stage: "answering" as const };
    const detail = buildWorkDetail(draft, MODEL, null);
    assert.equal(nextStep(item, detail, NOW - 1).kind, complete ? "submit" : "practice");
    assert.deepEqual(nextStep(item, detail, NOW), { kind: "open", href: "/assessment?draftId=42&campaignId=9" });
    assert.equal(nextStep(item, detail, NOW + DAY).kind, "open");
  }
  const legacy = assessment({ campaignEndsAt: iso(DAY) });
  assert.equal(nextStep({ assessment: legacy, stage: "answering" }, buildWorkDetail(legacy, MODEL, null), NOW).kind, "open");
});

test("response and submission permissions are honored independently", () => {
  for (const shared of [false, true]) {
    const draft = assessment({ shared, permissions: {
      canManage: false, canSubmit: false, canEditResponses: false, canDelete: false, assignedModuleIds: [101],
    } });
    const detail = buildWorkDetail(draft, MODEL, null);
    assert.equal(detail.next,null);
    assert.equal(nextStep({ assessment: draft, stage: "answering" }, detail).kind, "open");
    const answered = { ...detail, next: null, answeredPractices: detail.totalPractices };
    assert.equal(nextStep({ assessment: draft, stage: "answering" }, answered).kind, "open");
    const editingOnly = { ...draft, permissions: { ...draft.permissions!, canEditResponses: true } };
    assert.equal(nextStep({ assessment: editingOnly, stage: "answering" }, buildWorkDetail(editingOnly,MODEL,null)).kind, "practice");
    assert.equal(nextStep({ assessment: editingOnly, stage: "answering" }, { ...buildWorkDetail(editingOnly,MODEL,null), next:null, answeredPractices:detail.totalPractices }).kind, "answered");
  }
});

test("requested corrections remain actionable after a campaign deadline", () => {
  const draft = assessment({ status: "CHANGES_REQUESTED", campaignEndsAt: iso(DAY), permissions: {
    canManage: false, canSubmit: true, canEditResponses: true, canEditAllModules: true, canDelete: false, assignedModuleIds: [],
  } });
  const detail = buildWorkDetail(draft, MODEL, null);
  const item = { assessment: draft, stage: "changes" as const };
  assert.equal(nextStep(item, detail, NOW).kind, "practice");
  assert.equal(nextStep(item, { ...detail, next: null }, NOW).kind, "changes");
});

function log(id: number, patch: Partial<AssessmentLog>): AssessmentLog {
  return { id, assessmentId: 5, actorUserId: 8, actorName: "Joana Lopes", actorRole: "RESPONDENT", action: "ANSWER_ADDED",
    targetType: "QUESTION", targetId: 1, targetLabel: "Q", beforeValue: null, afterValue: null, occurredAt: iso(0), ...patch };
}

test("activity groups other people's answers per module and skips the viewer and reviewers", () => {
  const modules = questionModules(MODEL);
  assert.equal(modules.get(3), "Operations");
  const activity = summarizeActivity([
    log(1, { targetId: 1, occurredAt: iso(30 * 60 * 1000) }),
    log(2, { targetId: 2, occurredAt: iso(10 * 60 * 1000) }),
    log(3, { targetId: 3, occurredAt: iso(5 * 60 * 1000) }),
    log(4, { actorUserId: 7, actorName: "Me" }),
    log(5, { actorRole: "EVALUATOR", action: "EVALUATION_COMPLETED", targetType: "ASSESSMENT" }),
    log(6, { action: "COLLABORATION_ACCEPTED", targetType: "COLLABORATION", actorName: " ", actorEmail: "rui@example.com", occurredAt: iso(DAY) }),
    log(7, { targetId: 1, occurredAt: iso(DAY + 3 * 60 * 60 * 1000) }),
    log(8, { action: "SHARED_DETAILS_CHANGED", targetType: "ASSESSMENT" }),
    log(9, { targetId: 999 }),
  ], modules, 7);
  assert.deepEqual(activity.map(item => [item.kind, item.moduleName ?? null, item.count, item.actorName]), [
    ["answered", "Operations", 1, "Joana Lopes"],
    ["answered", "Access control", 2, "Joana Lopes"],
    ["joined", null, 1, "rui@example.com"],
    ["answered", "Access control", 1, "Joana Lopes"],
  ]);
});

test("merged activity is newest first and limited", () => {
  const item = (key: string, offset: number) => ({ key, assessmentId: 1, actorId: 1, actorName: "A", kind: "joined" as const, count: 1, occurredAt: iso(offset) });
  assert.deepEqual(mergeActivity([[item("a", 3), item("b", 1)], [item("c", 2)]], 2).map(entry => entry.key), ["b", "c"]);
});

test("initials use the first and last word", () => {
  assert.equal(initials("Marta da Costa"), "MC");
  assert.equal(initials("pedro"), "P");
  assert.equal(initials("  "), "?");
  assert.equal(initials("Test User #3"), "TU");
});

test("open work shows saved contributors rather than stale assignees and still offers all eligible modules", () => {
  const former={userId:99,name:"Former colleague",organizationName:"Guest",accountDeleted:true,firstContributedAt:"2020-01-01",lastContributedAt:"2020-02-01"};
  const state={moduleAssignmentsEnabled:false,collaborationRevision:2,contributors:[{moduleId:101,people:[former],historicalAttributionIncomplete:false}],assignments:[{moduleId:101,people:[{id:7,name:"Assigned only",email:"private@example.test",organizationName:"Org"}]}],eligiblePeople:[],invitations:[],practices:[]};
  const detail=buildWorkDetail(assessment({moduleAssignmentsEnabled:false}),MODEL,state);
  assert.deepEqual(detail.modules[0].assignees,[]);
  assert.deepEqual(detail.modules[0].contributors?.map(p=>p.id),[99]);
  assert.equal(detail.modules[1].mine,true);assert.equal(detail.modules[1].state,"todo");
});
