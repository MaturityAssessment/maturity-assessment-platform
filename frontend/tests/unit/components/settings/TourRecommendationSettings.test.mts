import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
function elements(node: any): any[] {
  if (!node || typeof node !== "object") return [];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(elements)];
}

function harness() {
  let user = { id: 7, helpBalloonsEnabled: true };
  let save: (enabled: boolean) => Promise<void> = async () => {};
  const calls: boolean[] = [];
  const pending: boolean[] = [];
  const slots: any[] = [];
  let index = 0;
  let dirty = false;
  let effects: Array<() => void> = [];
  const same = (a?: unknown[], b?: unknown[]) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const react = {
    useId: () => "tour-preference",
    useState(initial: any) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot], (next: any) => {
        const value = typeof next === "function" ? next(slots[slot]) : next;
        if (!Object.is(value, slots[slot])) { slots[slot] = value; dirty = true; }
      }];
    },
    useRef(current: any) { const slot = index++; return slots[slot] ??= { current }; },
    useEffect(fn: () => unknown, deps: unknown[]) {
      const slot = index++;
      if (!same(slots[slot]?.deps, deps)) effects.push(() => { slots[slot] = { deps }; fn(); });
    },
  };
  const auth = { setTourRecommendationsEnabled: async (enabled: boolean) => {
    calls.push(enabled);
    await save(enabled);
    user = { ...user, helpBalloonsEnabled: enabled };
    dirty = true;
  } };
  const exports: any = {};
  const { outputText } = ts.transpileModule(readFileSync(new URL("../../../../src/components/settings/TourRecommendationSettings.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  new Function("require", "exports", outputText)((id: string) => {
    if (id === "react") return react;
    if (id === "next-intl") return { useTranslations: () => (key: string) => key };
    if (id === "@/context") return { useAuth: () => ({ user, ...auth }) };
    if (id === "@/lib/utils") return { cn: (...classes: string[]) => classes.join(" ") };
    return require(id);
  }, exports);
  const onPendingChange = (value: boolean) => pending.push(value);
  function render() {
    let result: any;
    let attempts = 0;
    do {
      dirty = false; index = 0;
      result = exports.default({ onPendingChange });
      const current = effects; effects = [];
      current.forEach(fn => fn());
      assert.ok(++attempts < 20, "unexpected render loop");
    } while (dirty);
    const nodes = elements(result);
    return {
      toggle: nodes.find(node => node.props?.role === "switch")?.props,
      error: nodes.find(node => node.props?.role === "alert")?.props.children,
      status: nodes.find(node => node.props?.role === "status")?.props.children,
    };
  }
  return { render, calls, pending, setSave: (next: typeof save) => { save = next; }, settle: async () => { await setImmediate(); return render(); } };
}

test("saving the recommendation switch disables duplicate changes and persists the new value", async () => {
  const h = harness();
  let finish!: () => void;
  h.setSave(() => new Promise(resolve => { finish = resolve; }));
  const initial = h.render();
  assert.equal(initial.toggle["aria-checked"], true);
  initial.toggle.onClick();
  initial.toggle.onClick();
  const saving = h.render();
  assert.equal(saving.toggle["aria-checked"], false);
  assert.equal(saving.toggle.disabled, true);
  assert.deepEqual(h.calls, [false]);
  assert.deepEqual(h.pending, [true]);
  finish();
  const saved = await h.settle();
  assert.equal(saved.toggle["aria-checked"], false);
  assert.equal(saved.toggle.disabled, false);
  assert.equal(saved.status, "saved");
  assert.deepEqual(h.pending, [true, false]);
});

test("a failed preference save restores the stored value and allows retry", async () => {
  const h = harness();
  h.setSave(async () => { throw new Error("offline"); });
  h.render().toggle.onClick();
  const failed = await h.settle();
  assert.equal(failed.toggle["aria-checked"], true);
  assert.equal(failed.toggle.disabled, false);
  assert.equal(failed.error, "tourPreferencesSaveFailed");
  h.setSave(async () => {});
  failed.toggle.onClick();
  const retried = await h.settle();
  assert.equal(retried.toggle["aria-checked"], false);
  assert.equal(retried.error, undefined);
  assert.deepEqual(h.calls, [false, false]);
});
