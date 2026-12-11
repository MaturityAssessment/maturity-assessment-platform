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
    : url.endsWith("/logs") ? { entries: [] } : collaboration();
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
  const api = { get: async (url: string) => { requests.push(url); return { data: await get(url) }; } };
  const exports: any = {};
  const { outputText } = ts.transpileModule(readFileSync(new URL("../../../../../src/app/dashboard/hooks/useHomeWork.ts", import.meta.url), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2015, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  new Function("require", "exports", outputText)((id: string) => id === "react" ? react
    : id === "@/api/axios" ? api : id === "../homeWork" ? homeWork : require(id), exports);

  function render(): { details: Record<number, homeWork.HomeWorkDetail>; activity: homeWork.HomeActivity[]; loading: boolean } {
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

    h.setGet(url => url.includes("maturity-model") ? model : url.endsWith("/logs") ? { entries: [] } : collaboration([rui]));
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
    h.setGet(url => url.includes("maturity-model") ? model : url.endsWith("/logs") ? { entries: [] } : collaboration([]));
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
  h.setGet(url => url.includes("maturity-model") ? model : url.endsWith("/logs") ? { entries: [] }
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
    assert.deepEqual(await h.settle(), { details: {}, activity: [], loading: false });
    h.setGet(url => url.includes("maturity-model") ? model : url.endsWith("/logs") ? { entries: [] } : collaboration());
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
    h.setItems([{ assessment, stage: "review" }]);
    assert.deepEqual(h.render(), { details: {}, activity: [], loading: false });
  } finally { h.dispose(); }
});
