import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SingleFlightAutosaveQueue } from "../../../../src/app/assessment/assessmentAutosave.ts";
import { assessmentHref } from "../../../../src/app/assessment/sharedAssessments.ts";

const require = createRequire(import.meta.url);
const sourceRoot = fileURLToPath(new URL("../../../../src/", import.meta.url));
const assessment: any = { id: 41, shared: true, name: "Shared work", status: "DRAFT", permissions: { canManage: false, canSubmit: false, canEditResponses: true, canDelete: false, assignedModuleIds: [7] } };
const steps: any[] = [{ key: "practice-11", dimension: { id: "D", name: "Dimension" }, module: { id: 7, code: "M", name: "Module" }, practice: { id: 11, name: "First practice", questions: [{ id: 101 }] } },
  { key: "practice-12", dimension: { id: "D", name: "Dimension" }, module: { id: 7, code: "M", name: "Module" }, practice: { id: 12, name: "Second practice", questions: [{ id: 102 }] } }];
const lease = (revision = 0) => ({ practiceId: 11, token: "lease-token", revision, expiresAt: new Date(Date.now() + 90000).toISOString() });
const emptyState = { assignments: [], eligiblePeople: [], invitations: [], practices: [] };
const deferred = () => { let resolve!: (value: any) => void; const promise = new Promise<any>(yes => { resolve = yes; }); return { promise, resolve }; };
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

// Exercise production hook effects/transport with controlled responses and timers.
function harness() {
  let slots: any[] = [], index = 0, dirty = false, effects: Function[] = [];
  const timers = new Map<number, { fn: Function; delay: number }>(); let nextTimer = 0;
  const requests: { method: string; url: string; data?: any }[] = [];
  const refreshes: { snapshot: any; preserve?: number }[] = [];
  let put = async (_url: string, _data: any): Promise<any> => ({ data: { assessment, lease: lease(1) } });
  let post = async (_url: string, _data: any): Promise<any> => ({ data: lease() });
  let get = async (url: string): Promise<any> => ({ data: url.endsWith("collaboration") ? emptyState : assessment });
  let flush = async () => true; let unsaved = false;
  const options: any = { assessment, activePracticeId: 11, steps, flush: () => flush(), hasUnsaved: () => unsaved,
    onRefresh: (snapshot: any, preserve?: number) => refreshes.push({ snapshot, preserve }) };
  const same = (a: any[], b: any[]) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const react: any = {
    useState(initial: any) { const slot = index++; if (!(slot in slots)) slots[slot] = typeof initial === "function" ? initial() : initial;
      return [slots[slot], (next: any) => { const value = typeof next === "function" ? next(slots[slot]) : next; if (!Object.is(value, slots[slot])) { slots[slot] = value; dirty = true; } }]; },
    useRef(initial: any) { const slot = index++; if (!(slot in slots)) slots[slot] = { current: initial }; return slots[slot]; },
    useCallback(fn: Function, deps: any[]) { const slot = index++; if (!same(slots[slot]?.deps, deps)) slots[slot] = { fn, deps }; return slots[slot].fn; },
    useEffect(fn: Function, deps: any[]) { const slot = index++; if (!same(slots[slot]?.deps, deps)) effects.push(() => { slots[slot]?.cleanup?.(); slots[slot] = { deps, cleanup: fn() }; }); },
  };
  const api = { get: (url: string) => { requests.push({ method: "GET", url }); return get(url); },
    post: (url: string, data: any) => { requests.push({ method: "POST", url, data }); return post(url, data); },
    put: (url: string, data: any) => { requests.push({ method: "PUT", url, data }); return put(url, data); } };
  const window = { addEventListener() {}, removeEventListener() {}, confirm: () => true };
  const exports: any = {};
  const output = ts.transpileModule(readFileSync(resolve(sourceRoot, "app/assessment/useSharedAssessment.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const scopedRequire = (id: string) => id === "react" ? react : id === "@/api/axios" ? api : id === "@/api/organizations" ? { organizationError: (e: any) => e?.response?.data?.message || e.message || "Request failed" }
    : id === "./sharedAssessments" ? requireTypeScript("app/assessment/sharedAssessments.ts") : id === "./assessmentEvidence" ? { getPracticeEvidenceField: (id: number) => `practice_${id}_evidence`, buildEvidencePayload: (evidence: Map<string, any[]>) => ({ metadata: [...evidence.values()].flat(), uploads: [] }) } : require(id);
  new Function("require", "exports", "window", "setInterval", "clearInterval", output)(scopedRequire, exports, window,
    (fn: Function, delay: number) => { timers.set(++nextTimer, { fn, delay }); return nextTimer; }, (id: number) => timers.delete(id));
  let current: any;
  const render = () => {
    let count = 0;
    do { dirty = false; index = 0; current = exports.default(options); const pending = effects; effects = []; pending.forEach(fn => fn()); assert.ok(++count < 20); } while (dirty);
    return current;
  };
  render();
  return { render, requests, refreshes, options,
    setGet: (fn: typeof get) => { get = fn; }, setPost: (fn: typeof post) => { post = fn; }, setPut: (fn: typeof put) => { put = fn; },
    setUnsaved: (value: boolean) => { unsaved = value; }, setFlush: (fn: typeof flush) => { flush = fn; },
    tick: (delay: number) => [...timers.values()].filter(t => t.delay === delay).forEach(t => t.fn()),
    dispose: () => slots.forEach(slot => slot?.cleanup?.()),
  };
}
function requireTypeScript(relative: string): any {
  const output = ts.transpileModule(readFileSync(resolve(sourceRoot, relative), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const exports = {}; new Function("require", "exports", output)(require, exports); return exports;
}
function snapshot(): any { return { questionResponses: { D_M_11_101: { questionId: 101, response: "First" }, D_M_12_102: { questionId: 102, response: "Second" } },
  evidenceFiles: new Map([["practice_11_evidence", [{ practiceId: 11 }]], ["practice_12_evidence", [{ practiceId: 12 }]]]), respondentUpdatedResponseKeys: ["D_M_11_101", "D_M_12_102"] }; }

test("exact links keep campaign and assessment identity together", () => {
  assert.equal(assessmentHref({ id: 41, campaignId: 7 }), "/assessment?draftId=41&campaignId=7");
  assert.notEqual(assessmentHref({ id: 41, campaignId: 7 }), assessmentHref({ id: 42, campaignId: 7 }));
});
test("editing is disabled until acquisition, and scoped saves advance the server revision", async () => {
  const h = harness();
  try {
    await settle(); assert.equal(h.render().canEditPractice, false);
    await h.render().acquire(11); assert.equal(h.render().canEditPractice, true);
    await h.render().saveSnapshot(snapshot());
    const request = h.requests.find(r => r.method === "PUT" && !r.url.endsWith("lease"))!;
    const write = JSON.parse(request.data.get("practice"));
    assert.deepEqual(Object.keys(write.questionResponses), ["D_M_11_101"]);
    assert.deepEqual(write.respondentUpdatedResponseKeys, ["D_M_11_101"]);
    assert.deepEqual(JSON.parse(request.data.get("evidenceMetadata")), [{ practiceId: 11 }]);
    assert.equal(write.revision, 0);
    await h.render().saveSnapshot(snapshot());
    assert.equal(JSON.parse(h.requests.filter(r => r.method === "PUT").at(-1)!.data.get("practice")).revision, 1);
  } finally { h.dispose(); }
});
test("occupied practice denial leaves the editing view disabled and names the editor", async () => {
  const h = harness();
  try {
    await settle(); h.setPost(async () => { throw { response: { status: 409, data: { message: "Maria is editing this practice." } } }; });
    await h.render().acquire(11); assert.equal(h.render().canEditPractice, false); assert.match(h.render().error, /Maria/);
  } finally { h.dispose(); }
});
test("a rejected late save retains recovery content and cannot report success", async () => {
  const h = harness();
  try {
    await settle(); await h.render().acquire(11); h.render(); h.setUnsaved(true);
    h.setPut(async () => { throw { response: { status: 409, data: { message: "Assessment was submitted." } } }; });
    let saved = false;
    const queue = new SingleFlightAutosaveQueue({ getRevision: () => 1, save: async () => { await h.render().saveSnapshot(snapshot()); return 1; }, onSaved: () => { saved = true; } });
    assert.equal(await queue.drain(), false); assert.equal(saved, false);
    assert.equal(h.render().canEditPractice, false); assert.equal(h.render().hasRecovery, true);
    assert.match(h.render().error, /not marked saved/);
    await h.render().acquire(11); assert.equal(h.refreshes.at(-1)!.preserve, 11);
  } finally { h.dispose(); }
});
test("save failure prevents release and acquiring another practice", async () => {
  const h = harness();
  try {
    await settle(); await h.render().acquire(11); h.setFlush(async () => false);
    assert.equal(await h.render().leave(), false); assert.equal(h.requests.some(r => r.url.endsWith("release")), false);
    await h.render().acquire(12); assert.match(h.render().error, /Save and leave/);
    assert.equal(h.requests.some(r => r.method === "POST" && r.url.includes("practices/12")), false);
  } finally { h.dispose(); }
});
test("an older heartbeat cannot overwrite a revision returned by a newer save", async () => {
  const h = harness();
  try {
    await settle(); await h.render().acquire(11); h.render(); const heartbeat = deferred();
    h.setPut(async url => url.endsWith("lease") ? heartbeat.promise : { data: { assessment, lease: lease(3) } });
    h.tick(25000); await h.render().saveSnapshot(snapshot()); heartbeat.resolve({ data: lease(0) }); await settle();
    await h.render().saveSnapshot(snapshot());
    assert.equal(JSON.parse(h.requests.filter(r => r.method === "PUT" && !r.url.endsWith("lease")).at(-1)!.data.get("practice")).revision, 3);
  } finally { h.dispose(); }
});
test("a poll begun before acquisition cannot cancel the newly acquired session", async () => {
  const h = harness();
  try {
    await settle(); const poll = deferred(); h.setGet(async url => url.endsWith("collaboration") ? poll.promise : { data: assessment });
    h.tick(8000); await h.render().acquire(11); poll.resolve({ data: emptyState }); await settle();
    assert.equal(h.render().canEditPractice, true);
  } finally { h.dispose(); }
});
test("the occupied-practice cue and read access render without enabling editing", () => {
  const cache = new Map<string, any>();
  const load = (path: string): any => {
    const filename = [path, `${path}.ts`, `${path}.tsx`].find(p => existsSync(p)); assert.ok(filename);
    if (cache.has(filename)) return cache.get(filename); const exports = {}; cache.set(filename, exports);
    const localRequire = (id: string) => id === "@/api/axios" ? {} : id === "@/api/organizations" ? { organizationError: () => "" }
      : id.startsWith("@/") ? load(resolve(sourceRoot, id.slice(2))) : id.startsWith(".") ? load(resolve(dirname(filename), id)) : require(id);
    new Function("require", "exports", ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText)(localRequire, exports); return exports;
  };
  const Panel = load(resolve(sourceRoot, "app/assessment/SharedAssessmentPanel.tsx")).default;
  const html = renderToStaticMarkup(createElement(Panel, { assessment, model: { dimensions: [] }, user: null, activePractice: steps[0],
    shared: { state: { ...emptyState, practices: [{ practiceId: 11, editorName: "Maria" }] }, lease: null, canEditPractice: false }, onRefresh() {}, onSubmit() {}, beforeConvert: async () => true, submitting: false }));
  assert.match(html, /Maria is editing this practice/); assert.match(html, /disabled=""[^>]*>Edit this practice/);
  assert.doesNotMatch(html, /Submit saved assessment/);
});

test("retired organization-viewer bookmarks redirect to the same standard-flow assessment", () => {
  const filename = resolve(sourceRoot, "app/organization/assessments/[id]/page.tsx");
  const exports: any = {};
  const output = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  new Function("require", "exports", output)(() => ({ redirect: (href: string) => { throw new Error(href); }, notFound: () => { throw new Error("not-found"); } }), exports);
  for (const id of ["41", "42"]) assert.throws(() => exports.default({ params: { id } }), new RegExp(`^Error: /assessment\\?draftId=${id}$`));
  assert.throws(() => exports.default({ params: { id: "0" } }), /not-found/);
});
