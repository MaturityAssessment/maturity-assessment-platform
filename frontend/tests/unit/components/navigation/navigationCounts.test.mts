import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { hasOrganizationDataAccess } from "../../../../src/lib/accountAccess.ts";

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const deferred = () => {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>((done) => { resolve = done; });
  return { promise, resolve };
};

// Run the production hook and its interceptor against controlled transport responses.
function harness(initialUser: any = { id: 1, role: "ADMIN" }) {
  let slots: any[] = [], cursor = 0, effects: Function[] = [];
  let user = { approvalStatus: "APPROVED", organizationAccess: "ACTIVE", ...initialUser };
  let pending: any[] = [{ id: 1 }];
  let users: any[] = [{ approvalStatus: "PENDING" }, { approvalStatus: "APPROVED" }];
  const requests: string[] = [];
  const interceptors = new Map<number, Function>();
  const listeners = new Map<string, Function>();
  let nextInterceptor = 0;
  let get = async (url: string): Promise<any> => ({ data: url.endsWith("/users") ? [...users] : [...pending] });
  const react = {
    useState(initial: any) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [slots[index], (next: any) => { slots[index] = next; }];
    },
    useEffect(effect: Function, deps: any[]) {
      const index = cursor++;
      if (!slots[index] || deps.some((value, i) => !Object.is(value, slots[index].deps[i]))) {
        effects.push(() => { slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: effect() }; });
      }
    },
  };
  const api = {
    get(url: string) { requests.push(url); return get(url); },
    interceptors: { response: {
      use(fn: Function) { interceptors.set(++nextInterceptor, fn); return nextInterceptor; },
      eject(id: number) { interceptors.delete(id); },
    } },
  };
  const window = {
    addEventListener(name: string, fn: Function) { listeners.set(name, fn); },
    removeEventListener(name: string, fn: Function) { if (listeners.get(name) === fn) listeners.delete(name); },
  };
  const code = ts.transpileModule(readFileSync(new URL("../../../../src/components/navigation/useNavigationCounts.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports: any = {};
  new Function("require", "exports", "window", code)((name: string) => {
    if (name === "@/lib/accountAccess") return { hasOrganizationDataAccess };
    if (name === "react") return react;
    if (name === "@/api/axios") return api;
    throw new Error(name);
  }, exports, window);
  const render = () => {
    cursor = 0;
    const result = exports.useNavigationCounts(user);
    effects.splice(0).forEach(effect => effect());
    return result;
  };
  const dispose = () => slots.forEach(slot => slot?.cleanup?.());
  return {
    render, dispose, requests, interceptors, listeners,
    setUser(next: any) { user = next ? { approvalStatus: "APPROVED", organizationAccess: "ACTIVE", ...next } : next; },
    setUsers(next: any[]) { users = next; },
    setPending(next: any[]) { pending = next; },
    setGet(next: typeof get) { get = next; },
    focus() { listeners.get("focus")?.(); },
    mount(next: any) { dispose(); slots = []; user = next ? { approvalStatus: "APPROVED", organizationAccess: "ACTIVE", ...next } : next; return render(); },
    respond(method: string, url: string) {
      const response = { config: { method, url }, data: {} };
      for (const interceptor of interceptors.values()) assert.equal(interceptor(response), response);
    },
  };
}

test("successful approvals, rejections and assessment deletions refresh waiting counts", async () => {
  for (const [method, url] of [
    ["patch", "/api/v1/admin/users/1/approve"],
    ["patch", "/api/v1/admin/users/1/reject"],
    ["delete", "/api/v1/admin/users/1"],
    ["delete", "/api/v1/assessments/1"],
    ["put", "/api/v1/assessments/1/evaluation/complete"],
  ]) {
    const h = harness();
    try {
      h.render(); await settle();
      assert.deepEqual(h.render(), { pendingEvaluations: 1, pendingUsers: 1 });
      h.setUsers([]); h.setPending([]);
      h.respond(method, url); await settle();
      assert.deepEqual(h.render(), { pendingEvaluations: 0, pendingUsers: 0 }, url);
    } finally { h.dispose(); }
  }
});

test("ordinary renders and reads cannot trigger a refresh loop; returning to the app refreshes", async () => {
  const h = harness();
  try {
    h.render(); await settle(); h.render(); h.render();
    h.respond("get", "/api/v1/admin/users");
    h.respond("head", "/api/v1/admin/users");
    h.respond("put", "/api/v1/user/me/help-tours/dashboard/complete");
    h.respond("post", "/api/v1/admin/users-unrelated");
    assert.equal(h.requests.length, 2);
    h.setUsers([]); h.focus(); await settle();
    assert.equal(h.render().pendingUsers, 0);
    assert.equal(h.requests.length, 4);
  } finally { h.dispose(); }
  assert.equal(h.interceptors.size, 0);
  assert.equal(h.listeners.size, 0);
});

test("a slow pre-mutation response cannot overwrite the refreshed counts", async () => {
  const h = harness(); const oldPending = deferred(); const oldUsers = deferred();
  try {
    h.setGet(url => url.endsWith("/users") ? oldUsers.promise : oldPending.promise);
    h.render();
    h.setGet(async () => ({ data: [] }));
    h.respond("patch", "/api/v1/admin/users/1/approve"); await settle();
    assert.equal(h.render().pendingUsers, 0);
    oldPending.resolve({ data: [{ id: 1 }] }); oldUsers.resolve({ data: [{ approvalStatus: "PENDING" }] });
    await settle();
    assert.deepEqual(h.render(), { pendingEvaluations: 0, pendingUsers: 0 });
  } finally { h.dispose(); }
});

test("counts are isolated by account and role, including late responses after logout", async () => {
  const h = harness();
  try {
    h.render(); await settle(); assert.equal(h.render().pendingUsers, 1);
    assert.deepEqual(h.mount({ id: 2, role: "ADMIN" }), {});
    await settle(); assert.equal(h.render().pendingUsers, 1);
    h.setUser({ id: 2, role: "CURATOR" });
    assert.deepEqual(h.render(), {});
    await settle(); assert.deepEqual(h.render(), { pendingEvaluations: 1 });
    h.setUser(null); assert.deepEqual(h.render(), {});
    assert.equal(h.interceptors.size, 0);

    const late = deferred(); h.setGet(() => late.promise);
    h.setUser({ id: 3, role: "ADMIN" }); h.render();
    h.setUser(null); h.render();
    late.resolve({ data: [{ approvalStatus: "PENDING" }] }); await settle();
    assert.deepEqual(h.mount({ id: 3, role: "ADMIN" }), {});
  } finally { h.dispose(); }
});

test("members do not request reviewer data, and curators never request the users list", async () => {
  const h = harness({ id: 1, role: "USER" });
  try {
    assert.deepEqual(h.render(), {}); assert.equal(h.requests.length, 0);
    h.setUser({ id: 1, role: "CURATOR" }); h.render(); await settle();
    assert.deepEqual(h.render(), { pendingEvaluations: 1 });
    assert.deepEqual(h.requests, ["/api/v1/assessments/pending"]);
  } finally { h.dispose(); }
});

test("failure of one endpoint does not hide counts from the successful endpoint", async () => {
  const h = harness();
  try {
    h.setGet(async url => { if (url.endsWith("/users")) throw new Error("Unavailable"); return { data: [{ id: 1 }] }; });
    h.render(); await settle();
    assert.deepEqual(h.render(), { pendingEvaluations: 1 });
  } finally { h.dispose(); }
});

test("an in-flight mutation response cannot start new requests after the sidebar unmounts", async () => {
  const h = harness();
  h.render(); await settle();
  // Axios captures response interceptors when a request starts, before cleanup ejects them.
  const capturedInterceptor = [...h.interceptors.values()][0];
  h.dispose();
  const before = h.requests.length;
  capturedInterceptor({ config: { method: "patch", url: "/api/v1/admin/users/1/approve" } });
  await settle();
  assert.equal(h.requests.length, before);
});
