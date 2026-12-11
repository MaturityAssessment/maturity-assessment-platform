import { createFormatter, createTranslator } from "next-intl";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import en from "../../../../messages/en.json" with { type: "json" };
import { SingleFlightAutosaveQueue } from "../../../../src/app/assessment/assessmentAutosave.ts";
import { assessmentHref } from "../../../../src/app/assessment/sharedAssessments.ts";
import { requestErrorKey } from "../../../../src/i18n/requestError.ts";
const translations = (namespace: any) => createTranslator({ locale: "en", messages: en, namespace });
const intl = { useTranslations: translations, useFormatter: () => createFormatter({ locale: "en", timeZone: "UTC" }) };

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
function harness(initialOptions: Record<string, any> = {}) {
  let slots: any[] = [], index = 0, dirty = false, effects: Function[] = [];
  const timers = new Map<number, { fn: Function; delay: number; once?: boolean }>(); let nextTimer = 0;
  let now = Date.now();
  const freshLease = () => ({ ...lease(), expiresAt: new Date(now + 90000).toISOString() });
  const requests: { method: string; url: string; data?: any }[] = [];
  const refreshes: { snapshot: any; preserve?: number }[] = [];
  let put = async (url: string, _data: any): Promise<any> => ({ data: url.endsWith("lease") ? freshLease() : { assessment, lease: { ...freshLease(), revision: 1 } } });
  let post = async (url: string, _data: any): Promise<any> => ({ data: { ...freshLease(), practiceId: Number(url.match(/practices\/(\d+)/)?.[1] ?? 11) } });
  let get = async (url: string): Promise<any> => ({ data: url.endsWith("collaboration") ? { ...emptyState } : assessment });
  let flush = async () => true; let unsaved = false;
  const options: any = { assessment, activePracticeId: 11, steps, flush: () => flush(), hasUnsaved: () => unsaved,
    onRefresh: (snapshot: any, preserve?: number) => refreshes.push({ snapshot, preserve }), ...initialOptions };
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
  const listeners = new Map<string, Set<Function>>();
  let confirmed = true;
  const window = {
    addEventListener(name: string, fn: Function) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name)!.add(fn); },
    removeEventListener(name: string, fn: Function) { listeners.get(name)?.delete(fn); },
    confirm: () => confirmed,
    localStorage: { getItem: () => "access-token" },
    fetch: async (url: string, data: any) => { requests.push({ method: "FETCH", url, data }); return { ok: true }; },
  };
  const exports: any = {};
  const output = ts.transpileModule(readFileSync(resolve(sourceRoot, "app/assessment/useSharedAssessment.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const scopedRequire = (id: string) => id === "next-intl" ? intl : id === "@/i18n/requestError" ? { requestErrorKey } : id === "react" ? react : id === "@/api/axios" ? api : id === "@/config/authStorage" ? { ACCESS_TOKEN_STORAGE_KEY: "test-access-token" } : id === "@/api/organizations" ? { organizationError: (e: any) => e?.response?.data?.message || e.message || "Request failed" }
    : id === "./sharedAssessments" ? requireTypeScript("app/assessment/sharedAssessments.ts") : id === "./assessmentEvidence" ? { getPracticeEvidenceField: (id: number) => `practice_${id}_evidence`, buildEvidencePayload: (evidence: Map<string, any[]>) => ({ metadata: [...evidence.values()].flat(), uploads: [] }) } : require(id);
  const clearTimer = (id: number) => timers.delete(id);
  new Function("require", "exports", "window", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date", output)(scopedRequire, exports, window,
    (fn: Function, delay: number) => { timers.set(++nextTimer, { fn, delay }); return nextTimer; }, clearTimer,
    (fn: Function, delay: number) => { timers.set(++nextTimer, { fn, delay, once: true }); return nextTimer; }, clearTimer,
    class extends Date { static now() { return now; } });
  let current: any;
  const render = () => {
    let count = 0;
    do { dirty = false; index = 0; current = exports.default(options); const pending = effects; effects = []; pending.forEach(fn => fn()); assert.ok(++count < 20); } while (dirty);
    return current;
  };
  render();
  return { render, requests, refreshes, options,
    advance: (ms: number) => { now += ms; },
    emit: (name: string, event: any = {}) => listeners.get(name)?.forEach(fn => fn(event)),
    setConfirm: (value: boolean) => { confirmed = value; },
    setGet: (fn: typeof get) => { get = fn; }, setPost: (fn: typeof post) => { post = fn; }, setPut: (fn: typeof put) => { put = fn; },
    setUnsaved: (value: boolean) => { unsaved = value; }, setFlush: (fn: typeof flush) => { flush = fn; },
    tick: (delay: number) => [...timers.entries()].filter(([, t]) => t.delay === delay).forEach(([id, t]) => { if (t.once) timers.delete(id); t.fn(); }),
    dispose: () => slots.forEach(slot => slot?.cleanup?.()),
  };
}
async function pump(h: ReturnType<typeof harness>) {
  for (let i = 0; i < 10; i++) { h.render(); await settle(); }
  return h.render();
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
    const before = h.requests.length;
    await h.render().acquire(11); await settle(); assert.equal(h.render().canEditPractice, false);
    // The occupancy refresh lets the panel name the editor instead of showing an error.
    assert.equal(h.render().error, null);
    assert.ok(h.requests.slice(before).some(r => r.method === "GET" && r.url.endsWith("collaboration")));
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
    await h.render().acquire(12); assert.match(h.render().error, /not finished saving/);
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

test("opening an assigned practice automatically acquires it", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    assert.equal((await pump(h)).canEditPractice, true);
    assert.equal(h.requests.filter(r => r.method === "POST").length, 1);
  } finally { h.dispose(); }
});

test("an occupied practice opens automatically after its editor releases it", async () => {
  const h = harness({ userId: 3 });
  try {
    await pump(h);
    h.setGet(async url => ({ data: url.endsWith("collaboration") ? { ...emptyState, practices: [{ practiceId: 11, editorId: 4, editorName: "Maria" }] } : assessment }));
    await h.render().refresh(); h.options.autoEditPracticeId = 11;
    assert.equal((await pump(h)).canEditPractice, false);
    assert.equal(h.requests.some(r => r.method === "POST"), false);
    h.setGet(async url => ({ data: url.endsWith("collaboration") ? { ...emptyState } : assessment }));
    h.tick(8000);
    assert.equal((await pump(h)).canEditPractice, true);
  } finally { h.dispose(); }
});

for (const status of [undefined, 408, 429, 503]) {
  test(`acquisition recovers from ${status ?? "a network failure"} after a cooldown`, async () => {
    const h = harness({ userId: 3 });
    try {
      await pump(h); h.options.autoEditPracticeId = 11;
      h.setPost(async () => { throw { response: status ? { status } : undefined, message: "Temporary failure" }; });
      assert.equal((await pump(h)).canEditPractice, false);
      assert.equal(h.render().canRetryAcquire, true);
      h.tick(8000); await pump(h);
      assert.equal(h.requests.filter(r => r.method === "POST").length, 1, "polling must not bypass the cooldown");
      h.setPost(async () => ({ data: lease() })); h.advance(5000); h.tick(5000);
      assert.equal((await pump(h)).canEditPractice, true);
      assert.equal(h.render().error, null);
      assert.equal(h.requests.filter(r => r.method === "POST").length, 2);
    } finally { h.dispose(); }
  });
}

test("a non-transient acquisition error offers an explicit retry without a request loop", async () => {
  const h = harness({ userId: 3 });
  try {
    await pump(h); h.options.autoEditPracticeId = 11;
    h.setPost(async () => { throw { response: { status: 400, data: { errorCode: "MODULE_PREREQUISITES_INCOMPLETE", message: "Private diagnostic" } } }; });
    await pump(h); h.tick(5000); h.tick(8000); await pump(h);
    assert.equal(h.requests.filter(r => r.method === "POST").length, 1);
    assert.equal(h.render().canRetryAcquire, true);
    assert.match(renderPanel(h.render()), /prerequisite modules before submitting.*Try again/);
    h.setPost(async () => ({ data: lease() })); h.render().editHere();
    assert.equal((await pump(h)).canEditPractice, true);
  } finally { h.dispose(); }
});

async function loseWithRecovery(h: ReturnType<typeof harness>) {
  await pump(h); await h.render().acquire(11); h.render(); h.setUnsaved(true);
  h.setPut(async () => { throw { response: { status: 409, data: { message: "Another tab took over." } } }; });
  await assert.rejects(h.render().saveSnapshot(snapshot()));
  assert.equal(h.render().hasRecovery, true);
}

test("discarding recovery unblocks automatic editing in the next practice", async () => {
  const h = harness({ userId: 3 });
  try {
    await loseWithRecovery(h);
    h.options.activePracticeId = 12; h.options.autoEditPracticeId = 12;
    assert.equal((await pump(h)).canEditPractice, false);
    assert.equal(h.requests.some(r => r.method === "POST" && r.url.includes("practices/12")), false);
    await h.render().discardRecovery();
    assert.equal((await pump(h)).canEditPractice, true);
    assert.equal(h.render().hasRecovery, false);
    assert.equal(h.refreshes.at(-1)!.preserve, undefined);
  } finally { h.dispose(); }
});

test("cancelling discard retains unsaved work and blocks the next practice", async () => {
  const h = harness({ userId: 3 });
  try {
    await loseWithRecovery(h);
    h.options.activePracticeId = 12; h.options.autoEditPracticeId = 12; await pump(h);
    h.setConfirm(false); await h.render().discardRecovery();
    assert.equal((await pump(h)).canEditPractice, false);
    assert.equal(h.render().hasRecovery, true);
    assert.equal(h.render().canRetryAcquire, false);
  } finally { h.dispose(); }
});

test("tab takeover waits for Edit here and preserves retained answers on reacquisition", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); h.setUnsaved(true);
    h.setPut(async () => { throw { response: { status: 409 } }; });
    h.tick(25000); await pump(h);
    assert.equal(h.render().suspended, true);
    h.tick(8000); await pump(h);
    assert.equal(h.requests.filter(r => r.method === "POST").length, 1, "the old tab must not take the lease back automatically");
    h.render().editHere();
    assert.equal((await pump(h)).canEditPractice, true);
    assert.equal(h.refreshes.at(-1)!.preserve, 11);
    assert.equal(h.render().suspended, false);
  } finally { h.dispose(); }
});

test("idle release saves first, stays paused, and reopens when input returns", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); let saves = 0;
    h.setFlush(async () => { saves++; return true; });
    h.advance(600000); h.tick(30000); await pump(h);
    assert.equal(saves, 1);
    assert.equal(h.render().lease, null);
    assert.equal(h.render().idleNotice, "away");
    assert.equal(h.requests.filter(r => r.method === "POST" && !r.url.endsWith("release")).length, 1);
    h.tick(8000); await pump(h);
    assert.equal(h.render().canEditPractice, false);
    h.emit("pointerdown");
    assert.equal((await pump(h)).canEditPractice, true);
    assert.equal(h.render().idleNotice, "back");
  } finally { h.dispose(); }
});

test("activity resets the idle countdown", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); h.advance(590000); h.emit("keydown"); h.advance(30000); h.tick(30000); await pump(h);
    assert.notEqual(h.render().lease, null);
    assert.equal(h.requests.some(r => r.url.endsWith("release")), false);
  } finally { h.dispose(); }
});

for (const throws of [false, true]) {
  test(`idle ${throws ? "save exception" : "save failure"} retains the lease and retries without claiming release`, async () => {
    const h = harness({ autoEditPracticeId: 11, userId: 3 });
    try {
      await pump(h);
      h.setFlush(async () => { if (throws) throw new Error("Save unavailable"); return false; });
      h.advance(600000); h.tick(30000); await pump(h);
      assert.notEqual(h.render().lease, null);
      assert.equal(h.render().idleNotice, null);
      assert.ok(h.render().error);
      assert.equal(h.requests.some(r => r.url.endsWith("release")), false);
      h.setFlush(async () => true); h.tick(30000); await pump(h);
      assert.equal(h.render().lease, null);
      assert.equal(h.render().idleNotice, "away");
    } finally { h.dispose(); }
  });
}

test("a temporary release failure is retried rather than suspending the editor", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h);
    h.setPost(async () => { throw { response: { status: 503 } }; });
    h.advance(600000); h.tick(30000); await pump(h);
    assert.notEqual(h.render().lease, null);
    assert.equal(h.render().suspended, false);
    assert.equal(h.render().idleNotice, null);
    h.setPost(async () => ({ data: null })); h.tick(30000); await pump(h);
    assert.equal(h.render().lease, null);
    assert.equal(h.render().idleNotice, "away");
  } finally { h.dispose(); }
});

test("a refresh failure after release does not undo release or suspend editing", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); h.setGet(async () => { throw new Error("Refresh unavailable"); });
    h.advance(600000); h.tick(30000); await pump(h);
    assert.equal(h.render().lease, null);
    assert.equal(h.render().suspended, false);
    assert.equal(h.render().idleNotice, "away");
    assert.match(h.render().error, /Could not update the assessment/);
  } finally { h.dispose(); }
});

test("input during an idle save reopens the practice instead of leaving it paused", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); const save = deferred(); h.setFlush(() => save.promise);
    h.advance(600000); h.tick(30000); await pump(h);
    assert.equal(h.render().idleNotice, null);
    h.emit("keydown"); save.resolve(true); await pump(h);
    assert.equal(h.render().canEditPractice, true);
    assert.equal(h.render().idleNotice, "back");
    assert.equal(h.requests.filter(r => r.method === "POST" && !r.url.endsWith("release")).length, 2);
  } finally { h.dispose(); }
});

test("navigation during an idle save waits and releases the previous practice once", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); const save = deferred(); let saves = 0;
    h.setFlush(() => { saves++; return save.promise; });
    h.advance(600000); h.tick(30000); await pump(h);
    h.options.activePracticeId = 12; h.options.autoEditPracticeId = 12; h.emit("pointerdown");
    await pump(h); const leaving = h.render().leave();
    assert.equal(saves, 1);
    assert.equal(h.requests.some(r => r.method === "POST" && r.url.includes("practices/12")), false);
    save.resolve(true); await leaving; await pump(h);
    assert.equal(h.requests.filter(r => r.url.endsWith("release")).length, 1);
    assert.equal(h.render().lease.practiceId, 12);
  } finally { h.dispose(); }
});

test("closing a saved page releases with authentication and restoring it reacquires", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); h.emit("pagehide");
    const request = h.requests.find(r => r.method === "FETCH")!;
    assert.equal(request.data.keepalive, true);
    assert.equal(request.data.headers.Authorization, "Bearer access-token");
    assert.deepEqual(JSON.parse(request.data.body), { token: "lease-token" });
    h.emit("pageshow", { persisted: true });
    assert.equal((await pump(h)).canEditPractice, true);
    assert.equal(h.requests.filter(r => r.method === "POST").length, 2);
  } finally { h.dispose(); }
});

test("closing with unsaved changes warns and does not release the practice", async () => {
  const h = harness({ autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h); h.setUnsaved(true); let warned = false;
    h.emit("beforeunload", { preventDefault: () => { warned = true; } }); h.emit("pagehide");
    assert.equal(warned, true);
    assert.equal(h.requests.some(r => r.method === "FETCH"), false);
  } finally { h.dispose(); }
});

function renderSharedComponent(name: string, props: any) {
  const cache = new Map<string, any>();
  const load = (path: string): any => {
    const filename = [path, `${path}.ts`, `${path}.tsx`].find(p => existsSync(p)); assert.ok(filename);
    if (cache.has(filename)) return cache.get(filename); const exports = {}; cache.set(filename, exports);
    const localRequire = (id: string) => id === "next-intl" ? intl : id === "@/api/axios" ? {} : id === "@/api/organizations" ? { organizationError: () => "" }
      : id.startsWith("@/") ? load(resolve(sourceRoot, id.slice(2))) : id.startsWith(".") ? load(resolve(dirname(filename), id)) : require(id);
    new Function("require", "exports", ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText)(localRequire, exports); return exports;
  };
  const Component = load(resolve(sourceRoot, `app/assessment/${name}.tsx`)).default;
  return renderToStaticMarkup(createElement(Component, props));
}
function renderPanel(shared: any) {
  return renderSharedComponent("SharedAssessmentPanel", { assessment, model: { dimensions: [] }, user: null, activePractice: steps[0],
    shared, onRefresh() {}, onSubmit() {}, beforeConvert: async () => true, submitting: false });
}
test("the occupied-practice cue and read access render without enabling editing", () => {
  const html = renderPanel({ state: { ...emptyState, practices: [{ practiceId: 11, editorName: "Maria" }] }, lease: null, canEditPractice: false });
  assert.match(html, /Maria is editing this practice/); assert.doesNotMatch(html, /Edit this practice|Save and leave practice/);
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

test("collaboration load failures clear after a successful retry", async () => {
  const h = harness();
  try {
    await pump(h);
    // Start another assessment so the failure is the initial collaboration load.
    h.options.assessment = { ...assessment, id: 42 };
    h.setGet(async () => { throw new Error("Team temporarily unavailable"); });
    const failed = await pump(h);
    assert.match(failed.refreshError, /Could not update the assessment/);
    assert.equal(failed.error, null);
    h.setGet(async url => ({ data: url.endsWith("collaboration") ? emptyState : h.options.assessment }));
    await h.render().refresh();
    assert.equal(h.render().refreshError, null);
    assert.deepEqual(h.render().state, emptyState);
  } finally { h.dispose(); }
});

test("successful polling clears transport failures while preserving editing warnings", async () => {
  const h = harness();
  try {
    await pump(h);
    await h.render().acquire(11);
    await h.render().acquire(12);
    const warning = h.render().error;
    assert.match(warning, /not finished saving/);
    h.setGet(async () => { throw new Error("Connection lost"); });
    h.tick(8000); await pump(h);
    assert.match(h.render().refreshError, /Could not update the assessment/);
    h.setGet(async url => ({ data: url.endsWith("collaboration") ? emptyState : assessment }));
    h.tick(8000); await pump(h);
    assert.equal(h.render().refreshError, null);
    assert.equal(h.render().error, warning);
  } finally { h.dispose(); }
});

const teamProps = { assessment, model: { dimensions: [] }, user: null, state: null, sharedError: null,
  practiceSteps: [], answeredPracticeKeys: new Set(), practiceHref: () => "", onRefresh() {}, onSubmit() {},
  submitting: false, beforeConvert: async () => true, onConversionFinished() {} };

test("the Team tab replaces loading with a visible error and retry after a load failure", () => {
  const loading = renderSharedComponent("AssessmentTeamTab", teamProps);
  assert.match(loading, /Loading the team/);
  const failed = renderSharedComponent("AssessmentTeamTab", { ...teamProps, sharedError: en.errors.sharedOperation });
  assert.match(failed, /role="alert"/);
  assert.match(failed, /Could not update the assessment/);
  assert.match(failed, /Try again/);
  assert.doesNotMatch(failed, /Loading the team/);
  const recovered = renderSharedComponent("AssessmentTeamTab", { ...teamProps, state: emptyState });
  assert.doesNotMatch(recovered, /Loading the team|Team temporarily unavailable|Try again/);
});

test("the Team tab shows refresh errors even when a previous team snapshot exists", () => {
  const html = renderSharedComponent("AssessmentTeamTab", { ...teamProps, state: emptyState, sharedError: en.errors.sharedOperation });
  assert.match(html, /Could not update the assessment/);
  assert.match(html, /Try again/);
});


test("open Team shows saved history and occupancy without assignment cues for ordinary readers", () => {
  const module={ id: 7, name: "Delivery", visible: true, practices: [] };
  const html=renderSharedComponent("AssessmentTeamTab", { ...teamProps, assessment: { ...assessment, moduleAssignmentsEnabled: false }, model: { dimensions: [{ name: "D", modules: [module] }] }, state: { ...emptyState, moduleAssignmentsEnabled: false, collaborationRevision: 0, contributors: [{ moduleId: 7, historicalAttributionIncomplete: true, people: [{ userId: 99, name: "Former colleague", organizationName: "Guest", accountDeleted: true, firstContributedAt: "2020-01-01", lastContributedAt: "2020-02-01" }] }] } });
  assert.match(html,/Former colleague/); assert.match(html,/Account deleted/); assert.match(html,/historical author/);
  assert.doesNotMatch(html,/Assigned people|Enable assignments|no one assigned|Nobody can edit|Your modules/);
});

test("a mode round trip during editing fences the lease and keeps unsaved local recovery", async () => {
  const initial={ ...assessment, collaborationRevision: 0, moduleAssignmentsEnabled: false, permissions: { ...assessment.permissions, canEditAllModules: true } };
  const h=harness({ assessment: initial, autoEditPracticeId: 11, userId: 3 });
  try {
    await pump(h);h.setUnsaved(true);
    h.setGet(async url => ({ data: url.endsWith("collaboration") ? { ...emptyState, moduleAssignmentsEnabled: false, collaborationRevision: 2 } : { ...initial, collaborationRevision: 2 } }));
    h.tick(8000);await pump(h);
    assert.equal(h.render().lease,null);assert.equal(h.render().hasRecovery,true);assert.match(h.render().error,/not saved|kept/i);
  } finally { h.dispose(); }
});
