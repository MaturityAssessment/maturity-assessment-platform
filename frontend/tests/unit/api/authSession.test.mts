import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import axios, { AxiosError, CanceledError, type InternalAxiosRequestConfig } from "axios";

function deferred<T = any>() {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const settle = async () => { await new Promise(resolve => setImmediate(resolve)); };

// Execute the production interceptors with real Axios scheduling and controlled transport.
function harness() {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) };
  const keys = { ACCESS_TOKEN_STORAGE_KEY: "access", REFRESH_TOKEN_STORAGE_KEY: "refresh" };
  const window = { location: { pathname: "/filipevm/assessment", href: "" }, dispatchEvent() {} };
  function load(path: string, dependencies: Record<string, unknown>) {
    const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports: any = {};
    new Function("require", "exports", "localStorage", "window", code)((name: string) => {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency ${name}`);
      return dependencies[name];
    }, exports, storage, window);
    return exports;
  }
  const session = load("../../../src/lib/authSession.ts", { "../config/authStorage.ts": keys });
  const requests: Array<{ config: InternalAxiosRequestConfig; auth: unknown; pending: ReturnType<typeof deferred> }> = [];
  const refreshes: Array<{ body: any; pending: ReturnType<typeof deferred> }> = [];
  const transport = axios.create({ adapter: config => {
    const pending = deferred(); requests.push({ config, auth: config.headers.get("Authorization"), pending });
    return pending.promise;
  } });
  const api = load("../../../src/api/axios.ts", {
    "axios": { __esModule: true, default: { create: () => transport, post: (_url: string, body: any) => {
      const pending = deferred(); refreshes.push({ body, pending }); return pending.promise;
    } }, CanceledError },
    "@/lib/authSession": session, "@/config/authStorage": keys,
    "@/lib/authRedirect": { currentReturnTo: () => "/assessment?draftId=41&campaignId=864" },
  }).default;
  const start = (account = "first") => session.startAuthSession({ accessToken: account, refreshToken: `${account}-refresh` });
  const respond = (index: number, status: number, data: any = {}) => {
    const { config, pending } = requests[index];
    const response = { status, data, config, statusText: String(status), headers: {} };
    if (status >= 400) pending.reject(new AxiosError(`HTTP ${status}`, undefined, config, undefined, response));
    else pending.resolve(response);
  };
  start();
  return { api, session, storage, window, requests, refreshes, respond, start };
}

const outcome = (promise: Promise<any>) => promise.catch(error => error);
function assertCanceled(result: unknown) { assert.equal(axios.isCancel(result), true); }

test("concurrent 401s share one refresh and retry with fresh tokens inside the same session", async () => {
  const h = harness(), generation = h.session.authSessionGeneration();
  const first = h.api.get("/first"), second = h.api.put("/second", { value: 1 });
  h.respond(0, 401); h.respond(1, 401); await settle();
  assert.equal(h.refreshes.length, 1);
  assert.deepEqual(h.refreshes[0].body, { refreshToken: "first-refresh" });
  h.refreshes[0].pending.resolve({ data: { accessToken: "renewed", refreshToken: "renewed-refresh" } }); await settle();
  assert.equal(h.requests.length, 4);
  assert.deepEqual(h.requests.slice(2).map(request => request.auth), ["Bearer renewed", "Bearer renewed"]);
  h.respond(2, 200); h.respond(3, 200); await Promise.all([first, second]);
  assert.equal(h.session.authSessionGeneration(), generation);
  assert.equal(h.storage.getItem("access"), "renewed");
});

test("a late 401 after logout cannot refresh, redirect or replay the ended session", async () => {
  const h = harness(), result = outcome(h.api.get("/old"));
  h.session.endAuthSession(); h.respond(0, 401);
  assertCanceled(await result);
  assert.equal(h.refreshes.length, 0); assert.equal(h.requests.length, 1);
  assert.equal(h.window.location.href, ""); assert.equal(h.storage.getItem("access"), null);
});

test("successful responses from the previous session are canceled before consumers receive them", async () => {
  const h = harness(), result = outcome(h.api.get("/old"));
  h.session.endAuthSession(); h.start("next"); h.respond(0, 200, { private: "old account" });
  assertCanceled(await result); assert.equal(h.storage.getItem("access"), "next");
});

for (const nextAccount of [false, true]) for (const success of [false, true]) {
  test(`late refresh ${success ? "success" : "failure"} cannot cross logout${nextAccount ? " and another login" : ""}`, async () => {
    const h = harness(), first = outcome(h.api.get("/first")), second = outcome(h.api.put("/old-write", {}));
    h.respond(0, 401); h.respond(1, 401); await settle();
    h.session.endAuthSession(); if (nextAccount) h.start("next");
    if (success) h.refreshes[0].pending.resolve({ data: { accessToken: "old-renewed", refreshToken: "old-renewed-refresh" } });
    else h.refreshes[0].pending.reject(new Error("Old refresh failed"));
    assertCanceled(await first); assertCanceled(await second);
    assert.equal(h.requests.length, 2); assert.equal(h.window.location.href, "");
    assert.equal(h.storage.getItem("access"), nextAccount ? "next" : null);
    assert.equal(h.storage.getItem("refresh"), nextAccount ? "next-refresh" : null);
  });
}

test("finishing an old refresh cannot release or replace the next session's refresh queue", async () => {
  const h = harness(), old = outcome(h.api.get("/old"));
  h.respond(0, 401); await settle(); h.session.endAuthSession(); h.start("next");
  const next = h.api.get("/next"); h.respond(1, 401); await settle();
  assert.equal(h.refreshes.length, 2);
  h.refreshes[0].pending.reject(new Error("Old failure")); assertCanceled(await old);
  const queued = h.api.get("/next-queued"); h.respond(2, 401); await settle();
  assert.equal(h.refreshes.length, 2);
  h.refreshes[1].pending.resolve({ data: { accessToken: "next-renewed", refreshToken: "next-renewed-refresh" } }); await settle();
  assert.equal(h.requests.length, 5);
  assert.deepEqual(h.requests.slice(3).map(request => request.auth), ["Bearer next-renewed", "Bearer next-renewed"]);
  h.respond(3, 200); h.respond(4, 200); await Promise.all([next, queued]);
  assert.equal(h.window.location.href, ""); assert.equal(h.storage.getItem("access"), "next-renewed");
});

test("a current-session refresh failure retains the safe reauthentication destination and clears tokens", async () => {
  const h = harness(), result = outcome(h.api.get("/protected"));
  h.respond(0, 401); await settle(); h.refreshes[0].pending.reject(new Error("Expired"));
  assert.match((await result).message, /Expired/);
  assert.equal(h.storage.getItem("access"), null); assert.equal(h.storage.getItem("refresh"), null);
  assert.equal(new URL(h.window.location.href, "http://local.test").searchParams.get("returnTo"), "/assessment?draftId=41&campaignId=864");
});

test("missing refresh tokens reauthenticate; login failures never start a refresh loop", async () => {
  const h = harness(); h.storage.removeItem("refresh");
  const result = outcome(h.api.get("/protected")); h.respond(0, 401);
  await result; assert.match(h.window.location.href, /\/login\?returnTo=/); assert.equal(h.refreshes.length, 0);
  h.window.location.href = "";
  const login = outcome(h.api.post("/api/v1/auth/login", {})); h.respond(1, 401);
  assert.equal((await login).response.status, 401);
  assert.equal(h.window.location.href, ""); assert.equal(h.refreshes.length, 0);
});

test("another 401 after one refresh is returned without replaying indefinitely", async () => {
  const h = harness(), result = outcome(h.api.get("/protected"));
  h.respond(0, 401); await settle();
  h.refreshes[0].pending.resolve({ data: { accessToken: "renewed", refreshToken: "renewed-refresh" } }); await settle();
  h.respond(1, 401); assert.equal((await result).response.status, 401);
  assert.equal(h.requests.length, 2); assert.equal(h.refreshes.length, 1);
});
