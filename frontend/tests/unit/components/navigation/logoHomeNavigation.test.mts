import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { createFormatter, createTranslator } from "next-intl";
import en from "../../../../messages/en.json" with { type: "json" };
import { currentPortal, navigationPortals } from "../../../../src/components/navigation/sidebarNavigation.ts";

const require = createRequire(import.meta.url);
const sourceRoot = fileURLToPath(new URL("../../../../src/", import.meta.url));

function harness(role: "USER" | "CURATOR" | "ADMIN" = "USER") {
  const pushes: string[] = [];
  const listeners = new Map<string, Function>();
  const cleanups: Function[] = [];
  let confirmed = true;
  let confirmations = 0;
  const window = {
    confirm: () => { confirmations++; return confirmed; },
    addEventListener: (key: string, fn: Function) => listeners.set(key, fn),
    removeEventListener: (key: string) => listeners.delete(key),
  };
  const document = { ...window };
  const cache = new Map<string, any>();
  function load(path: string): any {
    const filename = [path, `${path}.ts`, `${path}.tsx`].find(p => existsSync(p));
    assert.ok(filename, path);
    if (cache.has(filename)) return cache.get(filename);
    const exports = {};
    cache.set(filename, exports);
    const localRequire = (id: string): any => {
      if (id === "next-intl") return {
        useTranslations: (namespace: any) => createTranslator({ locale: "en", messages: en, namespace }),
        useFormatter: () => createFormatter({ locale: "en" }),
      };
      if (id === "react") return {
        ...React,
        useRef: (current: unknown) => ({ current }),
        useEffect: (effect: Function) => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); },
      };
      if (id === "next/link") return ({ children, ...props }: any) => React.createElement("a", props, children);
      if (id === "next/image") return ({ src, priority, ...props }: any) => React.createElement("img", { ...props, src: src.src });
      if (id === "next/navigation") return { useRouter: () => ({ push: (href: string) => pushes.push(href) }), usePathname: () => "/dashboard" };
      if (id === "@/context") return { useAuth: () => ({ user: { role, organizationName: "IST-MEIC", approvalStatus: "APPROVED", organizationAccess: "ACTIVE" } }) };
      if (id === "./PortalProvider") return { useNavigationPortal: () => {
        const t = createTranslator({ locale: "en", messages: en, namespace: "navigation" });
        const portals = navigationPortals({ role, organizationName: "IST-MEIC" }, t);
        return { portals, portal: currentPortal(portals, "/dashboard") };
      } };
      if (id === "./UserMenu" || id === "@/components/navigation/UserMenu") return () => null;
      if (id === "@/api/axios") return { default: { get: async () => ({ data: [] }) } };
      if (/\.(png|svg)$/.test(id)) return { src: id };
      if (id.startsWith("@/")) return load(resolve(sourceRoot, id.slice(2)));
      if (id.startsWith(".")) return load(resolve(dirname(filename), id));
      return require(id);
    };
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    new Function("require", "exports", "window", "document", outputText)(localRequire, exports, window, document);
    return exports;
  }
  return {
    load: (path: string) => load(resolve(sourceRoot, path)), pushes, listeners,
    confirm: (value: boolean) => { confirmed = value; },
    get confirmations() { return confirmations; },
    dispose: () => cleanups.forEach(fn => fn()),
  };
}

function click(overrides = {}) {
  return { button: 0, defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
    preventDefault() { this.defaultPrevented = true; }, ...overrides };
}

function descendants(node: React.ReactNode): React.ReactElement<any>[] {
  return React.Children.toArray(node).flatMap(child => React.isValidElement<{ children?: React.ReactNode }>(child)
    ? [child, ...descendants(child.props.children)] : []);
}

function assessmentBackLinks(h: ReturnType<typeof harness>, beforeNavigate?: () => Promise<boolean>) {
  const Bar = h.load("app/assessment/AssessmentTopBar.tsx").default;
  const tree = Bar({ title: "Security assessment", backHref: "/assessments", backLabel: "My assessments",
    tabs: null, tabsLabel: "Assessment", beforeNavigate });
  const links = descendants(tree).filter(element => typeof element.type === "function" && element.type.name === "GuardedLink");
  assert.equal(links.length, 2, "both mobile and desktop back links are exercised");
  return links.map(element => (element.type as Function)(element.props));
}

test("assessment back links wait for saving, block repeat clicks and navigate after success", async () => {
  const h = harness();
  let saved!: (result: boolean) => void;
  let calls = 0;
  const links = assessmentBackLinks(h, () => { calls++; return new Promise<boolean>(resolve => { saved = resolve; }); });
  for (const [index, link] of links.entries()) {
    assert.equal(link.props["data-navigation-guard"], "page");
    const event = click();
    const pending = link.props.onClick(event);
    assert.equal(event.defaultPrevented, true);
    await link.props.onClick(click());
    assert.equal(calls, index + 1);
    assert.equal(h.pushes.length, index);
    saved(true);
    await pending;
    assert.deepEqual(h.pushes, Array(index + 1).fill("/assessments"));
  }
});

test("assessment back links remain on the page after failed saving and allow retry", async () => {
  const h = harness();
  let saved = false;
  for (const link of assessmentBackLinks(h, async () => saved)) {
    saved = false;
    const previousPushes = h.pushes.length;
    await link.props.onClick(click());
    assert.equal(h.pushes.length, previousPushes);
    saved = true;
    await link.props.onClick(click());
    assert.equal(h.pushes.length, previousPushes + 1);
    assert.equal(h.pushes.at(-1), "/assessments");
  }
});

test("assessment back links retain native behavior for unguarded and modified clicks", async () => {
  const h = harness();
  for (const link of assessmentBackLinks(h)) {
    const event = click();
    await link.props.onClick(event);
    assert.equal(event.defaultPrevented, false);
  }
  let calls = 0;
  for (const link of assessmentBackLinks(h, async () => { calls++; return true; })) {
    for (const override of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
      const event = click(override);
      await link.props.onClick(event);
      assert.equal(event.defaultPrevented, override.defaultPrevented ?? false);
    }
  }
  assert.equal(calls, 0);
  assert.deepEqual(h.pushes, []);
});

test("every shared navigation logo is an accessible home link, including tabbed chrome", () => {
  const h = harness();
  for (const [name, props] of [
    ["TopNavbar", { title: "Assessment", showUserMenu: false }],
    ["TopNavbarWithTabs", { title: "Model editor", tabs: null, tabsLabel: "Steps" }],
    ["SideNavbar", {}],
  ] as const) {
    const Component = h.load(`components/navigation/${name}.tsx`).default;
    const html = renderToStaticMarkup(React.createElement(Component, props));
    assert.match(html, /<a[^>]*href="\/dashboard"[^>]*aria-label="Go to home"[^>]*title="Go to home"[^>]*><img[^>]*alt="Maturity Assessment Platform"/);
    assert.match(html, /focus-visible:ring-2/);
  }
});

test("only people with a second portal get the portal rail, which carries the home logo", () => {
  const render = (role: "USER" | "CURATOR" | "ADMIN") => {
    const SideNavbar = harness(role).load("components/navigation/SideNavbar.tsx").default;
    return renderToStaticMarkup(React.createElement(SideNavbar));
  };
  const member = render("USER");
  assert.doesNotMatch(member, /aria-label="Portals"/);
  assert.match(member, /<img[^>]*alt="Maturity Assessment Platform"[^>]*src="[^"]*logo-lockup-on-indigo\.svg"/);
  for (const [role, portals] of [["CURATOR", 2], ["ADMIN", 3]] as const) {
    const html = render(role);
    const rail = html.match(/<nav aria-label="Portals".*?<\/nav>/)?.[0] ?? "";
    assert.match(rail, /<a[^>]*href="\/dashboard"[^>]*aria-label="Go to home"[^>]*><img[^>]*alt="Maturity Assessment Platform"[^>]*logo-mark-on-indigo\.svg/);
    assert.equal(rail.match(/aria-current="true"/g)?.length, 1);
    assert.equal(rail.match(/<a /g)?.length, portals + 1);
    assert.match(html, /<p[^>]*>Workspace<\/p><p[^>]*>IST-MEIC<\/p>/);
  }
});

test("home waits for page saving, blocks duplicate clicks, and navigates only after success", async () => {
  const h = harness();
  const Logo = h.load("components/navigation/LogoHomeLink.tsx").default;
  let saved!: (result: boolean) => void;
  let calls = 0;
  const link = Logo({ children: "Logo", beforeNavigateHome: () => { calls++; return new Promise<boolean>(resolve => { saved = resolve; }); } });
  assert.equal(link.props["data-navigation-guard"], "page");
  const event = click();
  const navigation = link.props.onClick(event);
  assert.equal(event.defaultPrevented, true);
  await link.props.onClick(click());
  assert.equal(calls, 1);
  assert.deepEqual(h.pushes, []);
  saved(true);
  await navigation;
  assert.deepEqual(h.pushes, ["/dashboard"]);
});

test("failed saving keeps the user on the page and allows retry", async () => {
  const h = harness();
  const Logo = h.load("components/navigation/LogoHomeLink.tsx").default;
  let saved = false;
  const link = Logo({ children: "Logo", beforeNavigateHome: async () => saved });
  await link.props.onClick(click());
  assert.deepEqual(h.pushes, []);
  saved = true;
  await link.props.onClick(click());
  assert.deepEqual(h.pushes, ["/dashboard"]);
});

test("ordinary links and modified clicks keep native link behavior", async () => {
  const h = harness();
  const Logo = h.load("components/navigation/LogoHomeLink.tsx").default;
  let calls = 0;
  const nativeLink = Logo({ children: "Logo" });
  const event = click();
  await nativeLink.props.onClick(event);
  assert.equal(event.defaultPrevented, false);
  assert.equal(nativeLink.props["data-navigation-guard"], undefined);
  const guarded = Logo({ children: "Logo", beforeNavigateHome: async () => { calls++; return true; } });
  for (const override of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
    const event = click(override);
    await guarded.props.onClick(event);
    assert.equal(event.defaultPrevented, override.defaultPrevented ?? false);
  }
  assert.equal(calls, 0);
  assert.deepEqual(h.pushes, []);
});

test("editor home link uses the existing leave confirmation and cancellation", () => {
  const h = harness();
  const { useUnsavedNavigationGuard } = h.load("app/maturity-models/editor/hooks/useUnsavedNavigationGuard.ts");
  useUnsavedNavigationGuard(true);
  try {
    const anchor = { target: "", hasAttribute: () => false, getAttribute: () => null };
    const event = { ...click(), target: { closest: () => anchor }, stopped: false, stopPropagation() { this.stopped = true; } };
    h.confirm(false);
    h.listeners.get("click")!(event);
    assert.equal(h.confirmations, 1);
    assert.equal(event.defaultPrevented, true);
    assert.equal(event.stopped, true);
    h.confirm(true);
    const accepted = { ...event, defaultPrevented: false, stopped: false };
    h.listeners.get("click")!(accepted);
    assert.equal(h.confirmations, 2);
    assert.equal(accepted.defaultPrevented, false);
    assert.equal(accepted.stopped, false);
    // Links that confirm on their own (the editor's breadcrumb and logo) are not asked twice.
    h.confirm(false);
    const selfGuarded = { ...click(), target: { closest: () => ({ ...anchor, getAttribute: (name: string) => name === "data-navigation-guard" ? "page" : null }) }, stopped: false, stopPropagation() { this.stopped = true; } };
    h.listeners.get("click")!(selfGuarded);
    assert.equal(h.confirmations, 2);
    assert.equal(selfGuarded.defaultPrevented, false);
  } finally { h.dispose(); }
  assert.equal(h.listeners.size, 0);
});
