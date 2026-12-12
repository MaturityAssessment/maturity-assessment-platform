import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createTranslator } from "next-intl";
import ts from "typescript";

const require = createRequire(import.meta.url);
const sourceRoot = fileURLToPath(new URL("../../../../src/", import.meta.url));
const navbarFile = "components/navigation/SideNavbar.tsx";
const newCampaignFile = "app/curator/campaigns/new/page.tsx";
const settingsFile = "app/curator/campaigns/[id]/CampaignSettingsTab.tsx";
const elements = (node: any): any[] => node == null || typeof node !== "object" ? []
  : Array.isArray(node) ? node.flatMap(elements) : [node, ...elements(node.props?.children)];

// Execute production pages, their form handlers, navigation, and the navigation guard.
// Unrelated child views stay as elements; each rendered component keeps its own hook state.
function harness(pathname: string, locale: "en" | "pt-PT" = "en") {
  const messages = JSON.parse(readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), "utf8"));
  const translations = new Map<string, any>();
  const window = Object.assign(new EventTarget(), {
    confirm: (message: string) => { prompts.push(message); return confirmed; },
  });
  const prompts: string[] = [];
  const routes: string[] = [];
  let confirmed = false;
  const model = { id: 9, name: "Security", isActive: true, version: 1, totalQuestions: 0, dimensionCount: 0, moduleCount: 0 };
  const catalog = { loading: true, listLoadFailed: false, modelGroups: [], domains: [], canManage: false };
  const user = { id: 7, role: "CURATOR", organizationName: "Org", organizationAccess: "ACTIVE" };
  const api = {
    get: async (url: string) => ({ data: url.includes("maturity-model") ? [model] : url.includes("auth/organizations") ? [{ id: 4, name: "Team" }] : [] }),
    patch: async (..._args: any[]) => ({}),
    put: async (..._args: any[]) => ({}),
  };
  const router = { push: (href: string) => routes.push(href), replace: (href: string) => routes.push(href) };
  const contexts = new Map<string, any>();
  let current: any;
  const same = (a?: unknown[], b?: unknown[]) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const react = {
    useState(initial: any) {
      const context = current, slot = context.index++;
      if (!(slot in context.slots)) context.slots[slot] = typeof initial === "function" ? initial() : initial;
      return [context.slots[slot], (next: any) => {
        const value = typeof next === "function" ? next(context.slots[slot]) : next;
        if (!Object.is(value, context.slots[slot])) { context.slots[slot] = value; context.dirty = true; }
      }];
    },
    useMemo(fn: () => unknown, deps: unknown[]) {
      const slot = current.index++;
      if (!same(current.slots[slot]?.deps, deps)) current.slots[slot] = { value: fn(), deps };
      return current.slots[slot].value;
    },
    useCallback(fn: any, deps: unknown[]) { return react.useMemo(() => fn, deps); },
    useRef(value: any) { const slot = current.index++; return current.slots[slot] ??= { current: value }; },
    useId: () => "menu",
    useEffect(fn: () => unknown, deps: unknown[]) {
      const context = current, slot = context.index++;
      if (!same(context.slots[slot]?.deps, deps)) context.effects.push(() => {
        context.slots[slot]?.cleanup?.();
        context.slots[slot] = { deps, cleanup: fn() };
      });
    },
  };
  const modules = new Map<string, any>();
  const stubs = new Map<string, any>();
  const actual = new Set([
    navbarFile, "components/guided-tour/useTourNavigationGuard.ts", "components/guided-tour/platformTour.ts",
    "components/navigation/sidebarNavigation.ts", "components/navigation/portalThemes.ts", "components/navigation/portalRoutes.ts",
    "app/curator/campaigns/campaignForm.ts", "app/curator/campaigns/[id]/campaignFormat.ts",
  ].map(file => resolve(sourceRoot, file)));
  const stub = (id: string) => {
    if (!stubs.has(id)) {
      const Component = () => null;
      Component.displayName = id;
      stubs.set(id, new Proxy({ __esModule: true, default: Component }, {
        get: (target: any, key: string) => key in target ? target[key] : target[key] = () => null,
      }));
    }
    return stubs.get(id);
  };
  function load(filename: string): any {
    if (modules.has(filename)) return modules.get(filename);
    const exports = {};
    modules.set(filename, exports);
    const customRequire = (id: string): any => {
      if (id === "react") return react;
      if (id === "next-intl") return {
        useTranslations: (namespace = "") => {
          if (!translations.has(namespace)) translations.set(namespace, createTranslator({ locale, messages, namespace }));
          return translations.get(namespace);
        },
        useLocale: () => locale,
      };
      if (id === "next/navigation") return { useRouter: () => router, usePathname: () => pathname, useSearchParams: () => new URLSearchParams() };
      if (id.endsWith("/PortalProvider") || id === "./PortalProvider") return { useNavigationPortal: () => {
        const navigation = load(resolve(sourceRoot, "components/navigation/sidebarNavigation.ts"));
        const portals = navigation.navigationPortals(user, createTranslator({ locale, messages, namespace: "navigation" }));
        return { portals, portal: navigation.currentPortal(portals, pathname) };
      } };
      if (id === "@/context") return { useAuth: () => ({ user, isAuthenticated: true }) };
      if (id === "@/api/axios") return api;
      if (id === "@/i18n/requestError") return { requestErrorKey: (_error: any, fallback: string) => fallback };
      if (id === "@/lib/utils") return { cn: (...values: string[]) => values.join(" ") };
      if (id === "./useNavigationCounts") return { useNavigationCounts: () => ({}) };
      if (id === "./useMaturityModelCatalog") return { __esModule: true, default: () => catalog };
      if (id === "./useModelAssessmentStart") return { __esModule: true, default: () => ({ selection: null, checkingModelId: null }) };
      if (id === "@/components") return {
        SideNavbar: load(resolve(sourceRoot, navbarFile)).default,
        Modal: stub(id).Modal, PageLoading: stub(id).PageLoading, AlertNotification: stub(id).AlertNotification,
      };
      if (id.startsWith(".") || id.startsWith("@/")) {
        const path = id.startsWith("@/") ? resolve(sourceRoot, id.slice(2)) : resolve(dirname(filename), id);
        const file = [path, `${path}.ts`, `${path}.tsx`].find(candidate => existsSync(candidate) && actual.has(candidate));
        return file ? load(file) : stub(id);
      }
      if (id === "react/jsx-runtime" || id === "lucide-react") return require(id);
      return stub(id);
    };
    const output = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2015, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    new Function("require", "exports", "window", output)(customRequire, exports, window);
    return exports;
  }
  const render = (file: string, props: any = {}) => {
    if (!contexts.has(file)) contexts.set(file, { slots: [], effects: [], index: 0 });
    current = contexts.get(file);
    let tree: any, attempts = 0;
    do {
      current.index = 0; current.dirty = false;
      tree = load(resolve(sourceRoot, file)).default(props);
      current.effects.splice(0).forEach((fn: () => void) => fn());
      assert.ok(++attempts < 20, "unexpected render loop");
    } while (current.dirty);
    return tree;
  };
  return {
    render, prompts, routes, api, catalog,
    confirm: (value: boolean) => { confirmed = value; },
    startTour: () => elements(render(navbarFile)).find(node => node.props?.onStartTour).props.onStartTour(),
    settle: () => setImmediate(),
    dispose: () => contexts.forEach(context => context.slots.forEach((slot: any) => slot?.cleanup?.())),
  };
}

test("declining a tour redirect preserves the new campaign's name and recipients", async () => {
  const h = harness("/curator/campaigns/new");
  try {
    h.render(newCampaignFile); await h.settle();
    let tree = h.render(newCampaignFile);
    elements(tree).find(node => node.type === "input" && node.props.maxLength === 150).props.onChange({ target: { value: "Security review" } });
    elements(tree).find(node => node.type === "input" && node.props.type === "checkbox").props.onChange({ target: { checked: true } });
    h.render(newCampaignFile);
    h.startTour();
    assert.deepEqual(h.routes, []);
    assert.match(h.prompts[0], /discard your unsaved changes/);
    tree = h.render(newCampaignFile);
    assert.equal(elements(tree).find(node => node.type === "input" && node.props.maxLength === 150).props.value, "Security review");
    assert.equal(elements(tree).find(node => node.type === "input" && node.props.type === "checkbox").props.checked, true);
    h.confirm(true); h.startTour();
    assert.deepEqual(h.routes, ["/curator/campaigns?tour=start"]);
  } finally { h.dispose(); }
});

test("unchanged campaign defaults do not require a discard confirmation", async () => {
  const h = harness("/curator/campaigns/new");
  try {
    h.render(newCampaignFile); await h.settle(); h.render(newCampaignFile);
    h.startTour();
    assert.deepEqual(h.prompts, []);
    assert.deepEqual(h.routes, ["/curator/campaigns?tour=start"]);
  } finally { h.dispose(); }
});

for (const [field, edit] of [
  ["recipients", (tree: any) => elements(tree).find(node => node.type === "input" && node.props.type === "checkbox").props.onChange({ target: { checked: true } })],
  ["model", (tree: any) => elements(tree).find(node => node.type === "select").props.onChange({ target: { value: "10" } })],
  ["deadline", (tree: any) => elements(tree).find(node => node.type === "input" && node.props.type === "datetime-local").props.onChange({ target: { value: "2099-03-01T12:00" } })],
  ["profile", (tree: any) => elements(tree).find(node => node.props?.onChange && node.props?.value === null && "model" in node.props).props.onChange({ existingProfileId: "target" })],
] as const) test(`changing only the new campaign's ${field} protects it from a tour redirect`, async () => {
  const h = harness("/curator/campaigns/new");
  try {
    h.render(newCampaignFile); await h.settle();
    edit(h.render(newCampaignFile)); h.render(newCampaignFile);
    h.startTour();
    assert.deepEqual(h.routes, []);
    assert.equal(h.prompts.length, 1);
  } finally { h.dispose(); }
});

test("campaign deadline edits are protected until successfully saved", async () => {
  const h = harness("/curator/campaigns/42", "pt-PT");
  const props = { campaign: { id: 42, createdAt: "2026-01-01T12:00:00Z", endsAt: "2099-01-01T12:00:00Z", participants: [], targetProfile: null }, model: {}, onChanged: async () => {} };
  try {
    let tree = h.render(settingsFile, props);
    elements(tree).find(node => node.type === "input").props.onChange({ target: { value: "2099-03-01T12:00" } });
    tree = h.render(settingsFile, props);
    h.startTour();
    assert.deepEqual(h.routes, []);
    assert.match(h.prompts[0], /alterações não guardadas/);
    let finish!: () => void;
    h.api.patch = () => new Promise(resolve => { finish = () => resolve({}); });
    elements(tree).find(node => node.type === "form").props.onSubmit({ preventDefault() {} });
    h.render(settingsFile, props);
    h.confirm(true); h.startTour();
    assert.deepEqual(h.routes, [], "saving must finish before leaving");
    assert.equal(h.prompts.length, 1, "saving must not offer to discard pending work");
    finish(); await h.settle(); h.render(settingsFile, props);
    h.startTour();
    assert.deepEqual(h.routes, ["/curator/campaigns?tour=start"]);
    assert.equal(h.prompts.length, 1, "saved edits no longer need confirmation");
  } finally { h.dispose(); }
});

test("campaign profile edits remain protected after a failed save", async () => {
  const h = harness("/curator/campaigns/42");
  const props = { campaign: { id: 42, createdAt: "2026-01-01T12:00:00Z", endsAt: "2099-01-01T12:00:00Z", participants: [], targetProfile: null }, model: {}, onChanged: async () => {} };
  try {
    let tree = h.render(settingsFile, props);
    const profile = { customProfile: { id: "custom", name: "Target", requirements: [] } };
    elements(tree).find(node => node.props?.model && node.props?.onChange).props.onChange(profile);
    tree = h.render(settingsFile, props);
    h.api.put = async () => { throw new Error("Offline"); };
    elements(tree).filter(node => node.type === "form")[1].props.onSubmit({ preventDefault() {} });
    await h.settle(); tree = h.render(settingsFile, props);
    h.startTour();
    assert.deepEqual(h.routes, []);
    assert.deepEqual(elements(tree).find(node => node.props?.model && node.props?.onChange).props.value, profile);
    assert.equal(h.prompts.length, 1);
  } finally { h.dispose(); }
});

test("successfully saving an existing profile clears the guard even when the API resolves it to a custom profile", async () => {
  const h = harness("/curator/campaigns/42");
  const campaign: any = { id: 42, createdAt: "2026-01-01T12:00:00Z", endsAt: "2099-01-01T12:00:00Z", participants: [], targetProfile: null };
  const props = { campaign, model: {}, onChanged: async () => {
    campaign.targetProfile = { id: "resolved", name: "Resolved target", requirements: [] };
  } };
  try {
    let tree = h.render(settingsFile, props);
    elements(tree).find(node => node.props?.model && node.props?.onChange).props.onChange({ existingProfileId: "target" });
    tree = h.render(settingsFile, props);
    elements(tree).filter(node => node.type === "form")[1].props.onSubmit({ preventDefault() {} });
    await h.settle(); h.render(settingsFile, props);
    h.startTour();
    assert.deepEqual(h.prompts, []);
    assert.deepEqual(h.routes, ["/curator/campaigns?tour=start"]);
  } finally { h.dispose(); }
});

for (const [page, file] of [
  ["campaigns", "app/curator/campaigns/page.tsx"],
  ["models", "app/maturity-models/page.tsx"],
  ["domains", "app/domains/page.tsx"],
]) test(`${page} keeps its tour mounted in the same position while loading`, async () => {
  const h = harness(`/${page}`);
  function tourPosition(node: any, path: any[] = []): any {
    if (!node || typeof node !== "object") return;
    if (node.type?.displayName === "@/components/guided-tour/WorkspacePageTour") return { props: node.props, path };
    const children = Array.isArray(node.props?.children) ? node.props.children : [node.props?.children];
    for (const [index, child] of children.entries()) {
      const found = tourPosition(child, [...path, { type: node.type, key: node.key, index }]);
      if (found) return found;
    }
  }
  try {
    const initial = tourPosition(h.render(file));
    assert.ok(initial, "the replay listener must be mounted during loading");
    assert.equal(initial.props.ready, false);
    await h.settle(); h.catalog.loading = false;
    const loaded = tourPosition(h.render(file));
    assert.equal(loaded.props.ready, true);
    assert.deepEqual(loaded.path, initial.path, "changing loading state must preserve the controller instance");
  } finally { h.dispose(); }
});
