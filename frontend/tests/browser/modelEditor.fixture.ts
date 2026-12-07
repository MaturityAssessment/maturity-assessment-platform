import { test as base, expect } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Domain, MaturityModelEditorDocument, UserDTO } from "../../src/api/types";

export const SOURCE_MODEL_ID = 900;
const fixturePath = join(__dirname, "../fixtures/richEditorModel.json");

/** The feature-complete model the editor loads when creating a new version. */
export function richModel(): MaturityModelEditorDocument {
  return JSON.parse(readFileSync(fixturePath, "utf8"));
}

type EditorApp = {
  source: MaturityModelEditorDocument;
  domains: Domain[];
  user: UserDTO;
  /** Payloads posted to the create-model or create-version endpoints. */
  saves: { endpoint: "model" | "version"; payload: unknown }[];
  /** Workbooks sent to the import endpoint, which answers with `source`. */
  imports: number;
  /** Messages of the browser's confirm dialogs, in order; they are accepted unless `dismissDialogs`. */
  dialogs: string[];
  dismissDialogs: boolean;
  /** Set when a test leaves the editor on purpose: other pages' requests then get 404s. */
  leaving: boolean;
};

/**
 * Golden payloads were recorded on the original editor design (before the 2026-12 redesign).
 * Set UPDATE_EDITOR_GOLDEN=1 only when a change to what the editor saves is intended.
 */
export function expectGolden(name: string, payload: unknown) {
  const url = join(__dirname, "golden", `${name}.json`);
  const actual = stableIds(JSON.parse(JSON.stringify(payload)));
  if (process.env.UPDATE_EDITOR_GOLDEN === "1") {
    writeFileSync(url, `${JSON.stringify(actual, null, 2)}\n`);
    return;
  }
  expect(actual).toEqual(JSON.parse(readFileSync(url, "utf8")));
}

/** Replaces generated UUIDs (alone or inside codes) with `id-1`, `id-2`… in order of appearance, keeping references intact. */
function stableIds(value: unknown, ids = new Map<string, string>()): unknown {
  if (typeof value === "string") {
    return value.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, uuid => {
      if (!ids.has(uuid)) ids.set(uuid, `id-${ids.size + 1}`);
      return ids.get(uuid)!;
    });
  }
  if (Array.isArray(value)) return value.map(item => stableIds(item, ids));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, stableIds(item, ids)]));
  return value;
}

/** All backend requests stay in the browser; no real account or database is used. */
export const test = base.extend<{ editorApp: EditorApp }>({
  editorApp: [async ({ context, page, baseURL }, use) => {
    const app: EditorApp = {
      source: richModel(),
      domains: [{ id: 1, name: "Public administration" }, { id: 2, name: "Health" }],
      user: {
        id: 5, name: "Model Curator", email: "curator@example.test", role: "CURATOR",
        approvalStatus: "APPROVED", organizationId: 1, organizationName: "Test organization",
        organizationAccess: "ACTIVE", organizationAdministrator: false,
        helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {},
      } as UserDTO,
      saves: [],
      imports: 0,
      dialogs: [],
      dismissDialogs: false,
      leaving: false,
    };
    const errors: string[] = [];
    const unexpected: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", dialog => {
      app.dialogs.push(dialog.message());
      void (app.dismissDialogs ? dialog.dismiss() : dialog.accept());
    });
    await context.addCookies([{ name: "maturity_locale", value: "en", url: baseURL! }]);
    await context.addInitScript(() => {
      localStorage.setItem("assessment_test_token", "test");
      localStorage.setItem("assessment_test_refresh_token", "test");
    });
    await context.route("**/api/**", async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
      const method = request.method();
      let body: unknown = {};
      let status = 200;
      if (path === "/user/me") body = app.user;
      else if (path === "/domain") body = app.domains;
      else if (method === "GET" && path === `/maturity-model/${SOURCE_MODEL_ID}/editor`) body = app.source;
      else if (method === "POST" && (path === "/maturity-model/editor" || path === `/maturity-model/${SOURCE_MODEL_ID}/versions/editor`)) {
        app.saves.push({ endpoint: path === "/maturity-model/editor" ? "model" : "version", payload: request.postDataJSON() });
        body = { id: 901, name: app.source.name, description: app.source.description, levels: [], dimensions: [] };
      } else if (method === "POST" && path === "/maturity-model/editor/parse-upload") {
        app.imports++;
        body = { success: true, message: "Loaded", document: app.source, sources: {} };
      } else if (app.saves.length || app.leaving) status = 404; // pages outside the editor are outside these tests
      else { unexpected.push(`${method} ${path}`); status = 500; }
      await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    });
    await use(app);
    expect(errors, "uncaught browser errors").toEqual([]);
    expect(unexpected, "unmocked API requests").toEqual([]);
  }, { auto: true }],
});

export { expect };
