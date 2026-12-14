import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import ts from "typescript";
import type { AssessmentResponse, MaturityModel } from "../../../../../src/api/types.ts";
import type { CollaborationState } from "../../../../../src/app/assessment/sharedAssessments.ts";
import * as homeWork from "../../../../../src/app/dashboard/homeWork.ts";
import type { HomeWorkItem } from "../../../../../src/app/dashboard/homeWork.ts";

const require = createRequire(import.meta.url);
const model = {
  id: 3, dimensions: [{ id: "D1", modules: [{ id: 101, code: "M1", name: "Access", practices: [
    { id: 10, code: "P1", name: "Accounts", questions: [{ id: 1, type: "boolean", required: true }] },
  ] }] }],
} as MaturityModel;
const joana = { id: 7, name: "Joana Lopes", email: "joana@example.com", organizationName: "Org" };
const rui = { ...joana, id: 8, name: "Rui Costa", email: "rui@example.com" };
const collaboration = (people = [joana]): CollaborationState => ({
  moduleAssignmentsEnabled: true, collaborationRevision: 0, contributors: [],
  assignments: [{ moduleId: 101, people }], eligiblePeople: [], invitations: [], practices: [],
});
const assessment: AssessmentResponse = {
  id: 42, maturityModelId: 3, shared: true, moduleAssignmentsEnabled: true, status: "DRAFT", isCompleted: false,
  overallAverage: null, overallMaturityLevel: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-06T12:00:00Z",
  permissions: { canManage: true, canSubmit: true, canEditResponses: true, canDelete: false, assignedModuleIds: [101] },
};
const work = (patch: Partial<AssessmentResponse> = {}): HomeWorkItem[] => [{ assessment: { ...assessment, ...patch }, stage: "answering" }];

// Execute the production hook with dependency comparisons and cleanup, so refreshes and
// overlapping requests behave as they do across React renders.
function harness(initial = work()) {
  let items = initial;
  let userId: number | undefined = 7;
  const slots: any[] = [];
  let index = 0;
  let dirty = false;
  let effects: Array<() => void> = [];
  const requests: string[] = [];
  let get: (url: string) => unknown | Promise<unknown> = url => url.includes("maturity-model") ? model
    : url.includes("/logs") ? { entries: [] } : collaboration();
  const same = (a?: unknown[], b?: unknown[]) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const react = {
    useState(initialValue: any) {
      const i = index++;
      if (!(i in slots)) slots[i] = initialValue;
      return [slots[i], (next: any) => {
        const value = typeof next === "function" ? next(slots[i]) : next;
        if (!Object.is(value, slots[i])) { slots[i] = value; dirty = true; }
      }];
    },
    useMemo(fn: () => unknown, deps: unknown[]) {
      const i = index++;
      if (!same(slots[i]?.deps, deps)) slots[i] = { value: fn(), deps };
      return slots[i].value;
    },
    useEffect(fn: () => unknown, deps: unknown[]) {
      const i = index++;
      if (!same(slots[i]?.deps, deps)) effects.push(() => {
        slots[i]?.cleanup?.();
        slots[i] = { deps, cleanup: fn() };
      });
    },
  };
  const api = { get: async (url: string, config?: { params?: Record<string, unknown> }) => {
    const category = config?.params?.category;
    const page = config?.params?.page;
    const requested = category ? `${url}?category=${category}${page ? `&page=${page}` : ""}` : url;
    requests.push(requested);
    return { data: await get(requested) };
  } };
  const exports: any = {};
  const { outputText } = ts.transpileModule(readFileSync(new URL("../../../../../src/app/dashboard/hooks/useHomeWork.ts", import.meta.url), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2015, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  new Function("require", "exports", outputText)((id: string) => id === "react" ? react
    : id === "@/api/axios" ? api : id === "../homeWork" ? homeWork : require(id), exports);

  function render(): { details: Record<number, homeWork.HomeWorkDetail>; updates: homeWork.HomeUpdate[]; loading: boolean } {
    let result;
    let attempts = 0;
    do {
      dirty = false; index = 0;
      result = exports.default(items, userId);
      const pending = effects; effects = [];
      pending.forEach(fn => fn());
      assert.ok(++attempts < 20, "unexpected render loop");
    } while (dirty);
    return result;
  }
  return {
    render, requests,
    setItems: (next: HomeWorkItem[]) => { items = next; },
    setUser: (next: number) => { userId = next; },
    setGet: (next: typeof get) => { get = next; },
    settle: async () => { await setImmediate(); return render(); },
    dispose: () => slots.forEach(slot => slot?.cleanup?.()),
  };
}

test("assignment and collaboration refreshes do not depend on the assessment timestamp", async () => {
  const h = harness();
  try {
    assert.equal(h.render().loading, true);
    const initial = await h.settle();
    assert.equal(initial.details[42].modules[0].mine, true);
    assert.equal(initial.details[42].next?.href, "/assessment/D1/M1/P1?draftId=42");
    h.render(); h.render();
    assert.equal(h.requests.length, 3, "ordinary renders must not refetch");

    h.setGet(url => url.includes("maturity-model") ? model : url.includes("/logs") ? { entries: [] } : collaboration([rui]));
    h.setItems(work({ permissions: { ...assessment.permissions!, canEditResponses: false, assignedModuleIds: [] } }));
    const refreshing = h.render();
    assert.equal(refreshing.loading, true);
    assert.deepEqual(refreshing.details, {}, "old practice recommendations must disappear immediately");
    const updated = await h.settle();
    assert.equal(updated.details[42].modules[0].mine, false);
    assert.deepEqual(updated.details[42].modules[0].assignees, [rui]);
    assert.equal(updated.details[42].next, null);
    assert.equal(h.requests.filter(url => url.endsWith("/collaboration")).length, 2);

    // A focus refresh may return identical assessment fields when only teammates changed.
    h.setGet(url => url.includes("maturity-model") ? model : url.includes("/logs") ? { entries: [] } : collaboration([]));
    h.setItems(work({ permissions: { ...assessment.permissions!, canEditResponses: false, assignedModuleIds: [] } }));
    h.render();
    assert.equal((await h.settle()).details[42].modules[0].state, "unassigned");
  } finally { h.dispose(); }
});

test("late responses cannot overwrite a newer assignment snapshot", async () => {
  const h = harness();
  let resolve!: (value: CollaborationState) => void;
  const oldCollaboration = new Promise<CollaborationState>(yes => { resolve = yes; });
  let collaborationRequests = 0;
  h.setGet(url => url.includes("maturity-model") ? model : url.includes("/logs") ? { entries: [] }
    : ++collaborationRequests === 1 ? oldCollaboration : collaboration([]));
  try {
    h.render(); await h.settle();
    h.setItems(work({ permissions: { ...assessment.permissions!, assignedModuleIds: [] } }));
    h.render();
    assert.equal((await h.settle()).details[42].modules[0].mine, false);
    resolve(collaboration());
    const result = await h.settle();
    assert.equal(result.details[42].modules[0].mine, false);
    assert.deepEqual(result.details[42].modules[0].assignees, []);
  } finally { h.dispose(); }
});

test("model load failures fall back to the summary and can recover on the next list refresh", async () => {
  const h = harness();
  try {
    h.setGet(() => Promise.reject(new Error("Offline")));
    h.render();
    assert.deepEqual(await h.settle(), { details: {}, updates: [], loading: false });
    h.setGet(url => url.includes("maturity-model") ? model : url.includes("/logs") ? { entries: [] } : collaboration());
    h.setItems(work()); h.render();
    assert.ok((await h.settle()).details[42].next);
  } finally { h.dispose(); }
});

test("viewer changes and removing ongoing work discard previously loaded details", async () => {
  const h = harness();
  try {
    h.render(); await h.settle();
    h.setUser(8);
    assert.deepEqual(h.render().details, {});
    await h.settle();
    h.setItems([]);
    assert.deepEqual(h.render(), { details: {}, updates: [], loading: false });
  } finally { h.dispose(); }
});

const submittedLog = { id: 5, assessmentId: 42, actorUserId: 8, actorName: "Rui Costa", actorRole: "RESPONDENT", action: "ASSESSMENT_SUBMITTED",
  targetType: "ASSESSMENT", targetId: 42, targetLabel: "", beforeValue: null, afterValue: null, occurredAt: "2026-12-06T12:00:00Z" };

test("work with the reviewer loads only its status updates, not model or team details", async () => {
  const h = harness([{ assessment: { ...assessment, status: "PENDING_REVIEW" }, stage: "review" }]);
  h.setGet(url => url.includes("/logs") ? { entries: [submittedLog], hasMore: false } : Promise.reject(new Error(`Unexpected ${url}`)));
  try {
    assert.equal(h.render().loading, true);
    const result = await h.settle();
    assert.deepEqual(h.requests, ["/api/v1/assessments/42/logs?category=STATUS_UPDATES"]);
    assert.deepEqual(result.details, {});
    assert.deepEqual(result.updates.map(update => [update.kind, update.actors[0].name]), [["submitted", "Rui Costa"]]);
  } finally { h.dispose(); }
});

test("status events are requested directly so answer edits cannot hide team changes", async () => {
  const created = { ...submittedLog, id: 1, action: "ASSESSMENT_CREATED" };
  const accepted = { ...submittedLog, id: 2, action: "CAMPAIGN_PARTICIPATION_ACCEPTED" };
  const joined = { ...submittedLog, id: 3, action: "COLLABORATION_ACCEPTED" };
  const assigned = { ...submittedLog, id: 4, action: "MODULE_ASSIGNEES_CHANGED", targetLabel: "Access" };
  const answers = Array.from({ length: 50 }, (_, index) => ({ ...submittedLog, id: 100 + index, action: "ANSWER_CHANGED", targetType: "QUESTION" }));
  const h = harness([{ assessment: { ...assessment, status: "PENDING_REVIEW" }, stage: "review" }]);
  h.setGet(url => url.endsWith("?category=STATUS_UPDATES") ? { entries: [assigned, joined, accepted, created], hasMore: false }
    : url.endsWith("/logs") ? { entries: answers, hasMore: true } : Promise.reject(new Error(`Unexpected ${url}`)));
  try {
    h.render();
    const result = await h.settle();
    assert.deepEqual(h.requests, ["/api/v1/assessments/42/logs?category=STATUS_UPDATES"]);
    assert.deepEqual(result.updates.map(update => update.kind), ["assigned", "joined", "campaignAccepted", "created"]);
  } finally { h.dispose(); }
});

test("grouped status events span pages until the latest five updates are complete", async () => {
  // Fifty assignment events are one update, so the first page is insufficient.
  const assignments = Array.from({ length: 50 }, (_, index) => ({ ...submittedLog, id: 100 + index, action: "MODULE_ASSIGNEES_CHANGED", targetLabel: `Module ${index}` }));
  const joined = { ...submittedLog, id: 4, action: "COLLABORATION_ACCEPTED" };
  const created = { ...submittedLog, id: 1, action: "ASSESSMENT_CREATED" };
  const h = harness([{ assessment, stage: "answering" }]);
  h.setGet(url => url.includes("maturity-model") ? model : url.includes("/collaboration") ? collaboration()
    : url.endsWith("&page=1") ? { entries: [joined, created], hasMore: false }
    : url.endsWith("?category=STATUS_UPDATES") ? { entries: assignments, hasMore: true } : Promise.reject(new Error(`Unexpected ${url}`)));
  try {
    h.render();
    const result = await h.settle();
    assert.deepEqual(h.requests.filter(url => url.includes("/logs")), [
      "/api/v1/assessments/42/logs?category=STATUS_UPDATES", "/api/v1/assessments/42/logs?category=STATUS_UPDATES&page=1",
    ]);
    assert.deepEqual(result.updates.map(update => update.kind), ["assigned", "joined", "created"]);
    assert.equal(result.updates[0].modules.length, 50);
  } finally { h.dispose(); }
});

test("the fifth update finishes across the page boundary without fetching unrelated older history", async () => {
  const firstPage = [
    { ...submittedLog, id: 100, action: "ASSESSMENT_RESUBMITTED" },
    { ...submittedLog, id: 90, action: "CHANGES_REQUESTED" },
    { ...submittedLog, id: 80 },
    { ...submittedLog, id: 70, action: "ASSESSMENT_CREATED" },
    { ...submittedLog, id: 60, action: "MODULE_ASSIGNEES_CHANGED", targetLabel: "Access" },
  ];
  const secondPage = [
    { ...submittedLog, id: 59, action: "MODULE_ASSIGNEES_CHANGED", targetLabel: "Operations" },
    { ...submittedLog, id: 50, action: "COLLABORATION_ACCEPTED" },
  ];
  const h = harness([{ assessment: { ...assessment, status: "PENDING_REVIEW" }, stage: "review" }]);
  h.setGet(url => url.endsWith("?category=STATUS_UPDATES") ? { entries: firstPage, hasMore: true }
    : url.endsWith("&page=1") ? { entries: secondPage, hasMore: true } : Promise.reject(new Error(`Unexpected ${url}`)));
  try {
    h.render();
    const result = await h.settle();
    assert.equal(h.requests.length, 2);
    assert.equal(result.updates.length, 5);
    assert.deepEqual(result.updates[4].modules, ["Access", "Operations"]);
  } finally { h.dispose(); }
});
