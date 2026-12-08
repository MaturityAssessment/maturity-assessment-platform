import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import ts from "typescript";
import * as requests from "../../../../src/components/guided-tour/platformTour.ts";
import * as eligibility from "../../../../src/components/guided-tour/pageTourState.ts";

const require = createRequire(import.meta.url);
const GuidedTour = () => null;
const Invitation = () => null;

// Run the production controller across renders, including effect cleanup and async persistence.
function harness(initialUser: any = {}) {
  let user = { id: 7, helpBalloonsEnabled: true, completedHelpTours: {}, dismissedHelpTourPrompts: {}, ...initialUser };
  let props: any = { tourKey: "my-assessments", steps: [
    { id: "overview", target: "visible", title: "Overview", description: "Find work" },
    { id: "hidden", target: "hidden", title: "Hidden", description: "Unavailable" },
  ], ready: true, title: "Explore assessments", description: "Learn about your work" };
  let currentUrl = new URL("https://app.test/filipevm/assessments");
  const visible = new Set(["visible"]);
  const listeners = new Map<string, () => void>();
  const writes: Array<{ action: string; key: string; version: number }> = [];
  const replacements: string[] = [];
  const preferenceWrites: boolean[] = [];
  const slots: any[] = [];
  let index = 0;
  let dirty = false;
  let effects: Array<() => void> = [];
  const same = (a?: unknown[], b?: unknown[]) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const react = {
    useState(initial: any) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = typeof initial === "function" ? initial() : initial;
      return [slots[slot], (next: any) => {
        const value = typeof next === "function" ? next(slots[slot]) : next;
        if (!Object.is(value, slots[slot])) { slots[slot] = value; dirty = true; }
      }];
    },
    useRef(current: any) { const slot = index++; return slots[slot] ??= { current }; },
    useCallback(fn: any, deps: unknown[]) {
      const slot = index++;
      if (!same(slots[slot]?.deps, deps)) slots[slot] = { fn, deps };
      return slots[slot].fn;
    },
    useEffect(fn: () => unknown, deps: unknown[]) {
      const slot = index++;
      if (!same(slots[slot]?.deps, deps)) effects.push(() => {
        slots[slot]?.cleanup?.();
        slots[slot] = { deps, cleanup: fn() };
      });
    },
  };
  const save = (action: string, field: string) => async (key: string, version: number) => {
    writes.push({ action, key, version });
    user = { ...user, [field]: { ...user[field], [key]: version } };
    dirty = true;
  };
  const auth = {
    completeHelpTour: save("complete", "completedHelpTours"),
    dismissHelpTourPrompt: save("dismiss", "dismissedHelpTourPrompts"),
    setTourRecommendationsEnabled: async (enabled: boolean) => {
      preferenceWrites.push(enabled);
      user = { ...user, helpBalloonsEnabled: enabled };
      dirty = true;
    },
  };
  const router = { replace(href: string) {
    replacements.push(href);
    currentUrl = new URL(`/filipevm${href}`, currentUrl);
  } };
  const window = {
    get location() { return { search: currentUrl.search, href: currentUrl.href }; },
    addEventListener: (key: string, fn: () => void) => listeners.set(key, fn),
    removeEventListener: (key: string) => listeners.delete(key),
  };
  const exports: any = {};
  const { outputText } = ts.transpileModule(readFileSync(new URL("../../../../src/components/guided-tour/PageTour.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  new Function("require", "exports", "window", outputText)((id: string) => {
    if (id === "react") return react;
    if (id === "next/navigation") return { useRouter: () => router, usePathname: () => "/assessments" };
    if (id === "next-intl") return { useTranslations: () => (key: string) => key };
    if (id === "@/context") return { useAuth: () => ({ user, ...auth }) };
    if (id === "./GuidedTour") return GuidedTour;
    if (id === "./TourInvitation") return Invitation;
    if (id === "./platformTour") return requests;
    if (id === "./pageTourState") return eligibility;
    if (id === "./guidedTourTargets") return { getTourTarget: (target: string) => visible.has(target) ? {} : undefined };
    return require(id);
  }, exports, window);
  function render() {
    let result: any;
    let attempts = 0;
    do {
      dirty = false; index = 0;
      result = exports.default(props);
      const pending = effects; effects = [];
      pending.forEach(fn => fn());
      assert.ok(++attempts < 20, "unexpected render loop");
    } while (dirty);
    const children = result.props.children;
    return {
      invitation: children.find((child: any) => child?.type === Invitation)?.props,
      tour: children.find((child: any) => child?.type === GuidedTour)?.props,
    };
  }
  return {
    render, writes, preferenceWrites, replacements, visible, listeners,
    setProps: (next: any) => { props = { ...props, ...next }; },
    setUser: (next: any) => { user = { ...user, ...next }; },
    setUrl: (url: string) => { currentUrl = new URL(url); },
    request: () => listeners.get(requests.PLATFORM_TOUR_EVENT)?.(),
    settle: async () => { await setImmediate(); return render(); },
    dispose: () => slots.forEach(slot => slot?.cleanup?.()),
  };
}

test("manual replay stays on the page, respects visible targets, and works after opting out", async () => {
  const h = harness({ helpBalloonsEnabled: false, completedHelpTours: { "my-assessments": 1 } });
  assert.equal(h.render().invitation, undefined);
  h.request();
  const active = h.render().tour;
  assert.equal(active.open, true);
  assert.deepEqual(active.steps.map((step: any) => step.id), ["overview"]);
  assert.deepEqual(h.replacements, []);
  active.onExit("skipped");
  await h.settle();
  assert.deepEqual(h.writes, [{ action: "dismiss", key: "my-assessments", version: 1 }]);
  h.request();
  assert.equal(h.render().tour.open, true);
  h.dispose();
  assert.equal(h.listeners.size, 0);
});

test("automatic guidance is an invitation; declining it is remembered per page", async () => {
  const h = harness();
  const initial = h.render();
  assert.ok(initial.invitation);
  assert.equal(initial.tour.open, false);
  initial.invitation.onDismiss();
  assert.equal((await h.settle()).invitation, undefined);
  assert.deepEqual(h.writes, [{ action: "dismiss", key: "my-assessments", version: 1 }]);
  h.setProps({ tourKey: "campaigns" });
  assert.ok(h.render().invitation, "declining one page must not suppress another page");
});

test("a requested tour waits for loading and dialogs and consumes its URL only once", () => {
  const h = harness();
  h.setUrl("https://app.test/filipevm/assessments?status=draft&tour=start#work");
  h.setProps({ ready: false });
  assert.equal(h.render().tour.open, false);
  assert.deepEqual(h.replacements, []);
  h.setProps({ ready: true, blocked: true });
  assert.equal(h.render().tour.open, false);
  h.setProps({ blocked: false });
  assert.equal(h.render().tour.open, true);
  assert.deepEqual(h.replacements, ["/assessments?status=draft#work"]);
  h.render().tour.onExit("skipped");
  assert.equal(h.render().tour.open, false);
  assert.equal(h.replacements.length, 1);
});

test("a menu replay requested while loading waits until the page is ready", () => {
  const h = harness({ helpBalloonsEnabled: false });
  h.setProps({ ready: false });
  assert.equal(h.render().tour.open, false);
  h.request();
  assert.equal(h.render().tour.open, false);
  h.setProps({ ready: true });
  assert.equal(h.render().tour.open, true);
  h.render().tour.onExit("skipped");
  assert.equal(h.render().tour.open, false, "the queued request is consumed once");
  h.dispose();
});

test("an open tour freezes its steps and saves the identity it actually taught", async () => {
  const h = harness();
  h.setProps({ tourKey: "dashboard-activity", relatedTourKeys: ["dashboard"] });
  h.render().invitation.onAccept();
  const active = h.render().tour;
  h.setProps({ tourKey: "campaigns", relatedTourKeys: [], steps: [] });
  assert.deepEqual(h.render().tour.steps, active.steps);
  h.render().tour.onExit("completed");
  await h.settle();
  assert.deepEqual(h.writes, [
    { action: "complete", key: "dashboard-activity", version: 1 },
    { action: "complete", key: "dashboard", version: 1 },
  ]);
});

test("removed page content closes guidance without claiming completion", () => {
  const h = harness();
  h.render().invitation.onAccept();
  assert.equal(h.render().tour.open, true);
  h.setProps({ ready: false });
  assert.equal(h.render().tour.open, false);
  assert.deepEqual(h.writes, []);
});

test("turning recommendations off removes an existing invitation and preserves manual replay", () => {
  const h = harness();
  assert.ok(h.render().invitation);
  h.setUser({ helpBalloonsEnabled: false });
  assert.equal(h.render().invitation, undefined);
  h.setProps({ tourKey: "campaigns" });
  assert.equal(h.render().invitation, undefined);
  h.request();
  assert.equal(h.render().tour.open, true);
  assert.deepEqual(h.writes, [], "changing the preference must not complete or dismiss an individual tour");
  h.dispose();
});

test("the initial invitation can disable recommendations without changing tour history", async () => {
  const h = harness();
  assert.equal(h.render().invitation.onDisableRecommendations, undefined);
  h.setProps({ allowDisableRecommendations: true });
  await h.render().invitation.onDisableRecommendations();
  assert.deepEqual(h.preferenceWrites, [false]);
  assert.equal((await h.settle()).invitation, undefined);
  assert.deepEqual(h.writes, []);
  h.setProps({ tourKey: "campaigns" });
  assert.equal(h.render().invitation, undefined);
  h.request();
  assert.equal(h.render().tour.open, true);
  h.dispose();
});
