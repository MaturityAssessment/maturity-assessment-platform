import { editorTranslator as editorMessages } from "../../../helpers/editorMessages.mts";
import { createTranslator } from "next-intl";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as React from "react";
import ts from "typescript";
import { createEmptyDocument, hydrateDocument, serializeDocument } from "../../../../src/app/maturity-models/editor/model/editorDocument.ts";
import { prepareWorkbookImport, removeWorkbookLevelSource, workbookImportNotice } from "../../../../src/app/maturity-models/editor/model/editorImport.ts";
import * as codeModule from "../../../../src/app/maturity-models/editor/model/editorCodes.ts";
import { TEXT_LIMITS } from "../../../../src/config/textLimits.ts";
import { validateDocument } from "../../../../src/app/maturity-models/editor/model/editorValidation.ts";
import { compareDocuments } from "../../../../src/app/maturity-models/editor/model/editorChanges.ts";
import { createInitialEditorState, editorReducer } from "../../../../src/app/maturity-models/editor/state/editorReducer.ts";
import * as documentModule from "../../../../src/app/maturity-models/editor/model/editorDocument.ts";
import * as changeModule from "../../../../src/app/maturity-models/editor/model/editorChanges.ts";
import * as importModule from "../../../../src/app/maturity-models/editor/model/editorImport.ts";
import { EDITOR_STEPS } from "../../../../src/app/maturity-models/editor/model/editorTypes.ts";
import type { MaturityModelEditorImportResponse } from "../../../../src/api/types.ts";

const require = createRequire(import.meta.url);
const englishMessages = JSON.parse(readFileSync(new URL("../../../../messages/en.json", import.meta.url), "utf8"));
const editorTranslator = createTranslator({ locale: "en", messages: englishMessages, namespace: "editor" });

function completeDocument() {
  const document = createEmptyDocument();
  document.name = "Existing model"; document.description = "Keep identity"; document.domainId = 5;
  const dimension = document.dimensions[0]; dimension.name = "Dimension";
  const module = dimension.modules[0]; module.name = "Module";
  const practice = module.practices[0]; practice.name = "Practice"; practice.questions[0].text = "Question?";
  return document;
}
function response(document = completeDocument()): MaturityModelEditorImportResponse {
  return { success: true, message: "Loaded", document, sources: {
    model: { sheet: "Model", row: 2, cells: { name: "A2", description: "B2", autoEvaluated: "C2" } },
    "levels.0": { sheet: "Levels", row: 5, cells: { name: "B5" } },
    "dimensions.0": { sheet: "Dimensions", row: 2, cells: { name: "B2", weight: "D2", mappingRules: "F2" } },
    "dimensions.0.modules.0": { sheet: "Modules", row: 4, cells: { name: "C4", weight: "E4" } },
    "dimensions.0.modules.0.practices.0": { sheet: "Practices", row: 6, cells: { name: "D6" } },
    "dimensions.0.modules.0.practices.0.questions.0": { sheet: "Questions", row: 10, cells: { text: "G10", weight: "F10", choices: "I10", type: "H10" } },
  } };
}

test("successful import preserves supplied codes and incomplete values until explicitly corrected", () => {
  const raw = completeDocument(); raw.name = ""; raw.levels[0].name = "";
  const dimension = raw.dimensions[0]; dimension.code = "ExternalCode"; dimension.mappingRules = [{ levelNumber: 2, minimumScore: 1.2 }];
  dimension.modules[0].weight = null as any;
  const question = dimension.modules[0].practices[0].questions[0]; question.weight = null as any; question.text = "";
  question.type = "multiple_choice"; question.choices = [{ label: "A", score: 2 }];
  const imported = prepareWorkbookImport(response(raw), false, null, null);
  assert.equal(imported.dimensions[0].code, "ExternalCode");
  assert.deepEqual(imported.dimensions[0].mappingRules, dimension.mappingRules);
  assert.ok(Number.isNaN(imported.dimensions[0].modules[0].weight));
  assert.ok(Number.isNaN(imported.dimensions[0].modules[0].practices[0].questions[0].weight));
  assert.equal(imported.dimensions[0].modules[0].practices[0].questions[0].choices![0].score, 2);
  const issues = validateDocument(imported, editorMessages);
  assert.ok(issues.some(i => i.field === "model-name" && i.source === "Model!A2"));
  assert.ok(issues.some(i => i.field === "level-0-name" && i.source === "Levels!B5"));
  assert.ok(issues.some(i => i.field?.endsWith("-weight") && i.source === "Modules!E4"));
  assert.ok(issues.some(i => i.questionKey && i.field?.endsWith("-text") && i.source === "Questions!G10"));
  assert.ok(issues.some(i => /answer options/.test(i.message) && i.source === "Questions!I10"));
  assert.ok(issues.some(i => /mapping thresholds/.test(i.message)));
  const loadedAgain = hydrateDocument(JSON.parse(JSON.stringify(imported)), false);
  assert.ok(Number.isNaN(loadedAgain.dimensions[0].modules[0].practices[0].questions[0].weight));
  assert.deepEqual(loadedAgain.dimensions[0].mappingRules, dimension.mappingRules);
  assert.equal("workbookSources" in serializeDocument(imported), false);
});

test("valid imports use the same validation as manual creation and missing types remain actionable", () => {
  const imported = prepareWorkbookImport(response(), false, null, null);
  assert.deepEqual(validateDocument(imported, editorMessages), []);
  const question = imported.dimensions[0].modules[0].practices[0].questions[0]; question.type = "" as any;
  const issue = validateDocument(imported, editorMessages).find(i => i.field?.endsWith("-type"));
  assert.equal(issue?.source, "Questions!H10"); assert.equal(issue?.questionKey, question.clientKey);
  question.type = "boolean";
  assert.deepEqual(validateDocument(imported, editorMessages), []);
});

test("empty branches and missing question bounds or point counts survive hydration", () => {
  for (const type of ["likert", "numeric"] as const) {
    const raw = completeDocument(); const q = raw.dimensions[0].modules[0].practices[0].questions[0];
    q.type = type; q.scalePointCount = null as any; q.rangeMin = null as any; q.rangeMax = null as any;
    const imported = prepareWorkbookImport(response(raw), false, null, null);
    assert.ok(validateDocument(imported, editorMessages).some(i => i.questionKey && /scale points|integer bounds/.test(i.message)));
  }
  const raw = completeDocument(); raw.dimensions[0].modules = [];
  const imported = prepareWorkbookImport(response(raw), false, null, null);
  assert.deepEqual(imported.dimensions[0].modules, []);
  assert.ok(validateDocument(imported, editorMessages).some(i => /needs a module/.test(i.message) && i.source === "Dimensions, row 2"));
});

test("version imports preserve identity and reconcile retained items while reporting removals", () => {
  const current = completeDocument(); const baseline = structuredClone(current);
  const raw = structuredClone(current); raw.name = "Excel name"; raw.description = "Excel description"; raw.domainId = 99;
  raw.dimensions[0].modules[0].practices = [];
  const imported = prepareWorkbookImport(response(raw), true, current, baseline);
  assert.equal(imported.name, current.name); assert.equal(imported.description, current.description); assert.equal(imported.domainId, current.domainId);
  assert.equal(imported.dimensions[0].clientKey, current.dimensions[0].clientKey);
  assert.equal(imported.dimensions[0].modules[0].clientKey, current.dimensions[0].modules[0].clientKey);
  assert.ok(compareDocuments(baseline, imported, editorMessages, "import", []).counts.removed > 0);
  assert.ok(validateDocument(imported, editorMessages).some(i => /needs a practice/.test(i.message) && i.source === "Modules, row 4"));
  assert.match(editorTranslator("versionImportWarning"), /absent.*removed/); assert.match(editorTranslator("versionImportWarning"), /inactive version/);
  assert.deepEqual(current, baseline);
});

test("stable identities match renamed elements at all four levels without fabricated removals", () => {
  const baseline = completeDocument(); baseline.stableIdentityMatching = true;
  const d = baseline.dimensions[0], m = d.modules[0], p = m.practices[0], q = p.questions[0];
  for (const item of [d, m, p, q]) item.elementKey = crypto.randomUUID();
  const incoming = structuredClone(baseline);
  const items = [incoming.dimensions[0], incoming.dimensions[0].modules[0], incoming.dimensions[0].modules[0].practices[0], incoming.dimensions[0].modules[0].practices[0].questions[0]];
  items.forEach((item, i) => { item.code = `RENAMED_${i}`; item.clientKey = crypto.randomUUID(); });
  const imported = prepareWorkbookImport(response(incoming), true, baseline, baseline);
  const after = [imported.dimensions[0], imported.dimensions[0].modules[0], imported.dimensions[0].modules[0].practices[0], imported.dimensions[0].modules[0].practices[0].questions[0]];
  [d, m, p, q].forEach((item, i) => { assert.equal(after[i].clientKey, item.clientKey); assert.equal(after[i].elementKey, item.elementKey); });
  const changes = compareDocuments(baseline, imported, editorMessages, "import", []);
  assert.equal(changes.counts.added, 0); assert.equal(changes.counts.removed, 0); assert.equal(changes.counts.updated, 4);
  assert.equal(serializeDocument(imported).dimensions[0].elementKey, d.elementKey);
});

test("a new-format external workbook without identities is additions even when codes coincide", () => {
  const baseline = completeDocument(); const incoming = structuredClone(baseline); incoming.stableIdentityMatching = true;
  const imported = prepareWorkbookImport(response(incoming), true, baseline, baseline);
  assert.notEqual(imported.dimensions[0].clientKey, baseline.dimensions[0].clientKey);
  const changes = compareDocuments(baseline, imported, editorMessages, "import", []);
  assert.ok(changes.counts.added); assert.ok(changes.counts.removed);
});

test("stable identity follows an element moved to another parent and metadata stays out of the review", () => {
  const baseline = completeDocument(); baseline.stableIdentityMatching = true;
  baseline.dimensions[0].modules[0].elementKey = crypto.randomUUID();
  const incoming = structuredClone(baseline);
  const moved = incoming.dimensions[0].modules.pop()!;
  incoming.dimensions.push({ ...structuredClone(incoming.dimensions[0]), code: "D02_OTHER", clientKey: crypto.randomUUID(), modules: [moved] });
  const imported = prepareWorkbookImport(response(incoming), true, baseline, baseline);
  assert.equal(imported.dimensions[1].modules[0].clientKey, baseline.dimensions[0].modules[0].clientKey);
  const unchanged = structuredClone(baseline); unchanged.dimensions[0].elementKey = crypto.randomUUID();
  assert.equal(compareDocuments(baseline, unchanged, editorMessages, "source", []).counts.updated, 0);
});

test("opening and reimporting a saved model with legacy codes does not invent removals or renames", () => {
  const saved = completeDocument();
  saved.dimensions[0].code = "dimension_1"; saved.dimensions[0].modules[0].code = "PM_CORE";
  saved.dimensions[0].modules[0].practices[0].code = "P1_TEST";
  const baseline = hydrateDocument(saved, true);
  const imported = prepareWorkbookImport(response(saved), true, baseline, baseline);
  assert.equal(baseline.dimensions[0].code, "dimension_1"); assert.equal(baseline.dimensions[0].modules[0].code, "PM_CORE");
  const comparison = compareDocuments(baseline, imported, editorMessages, "import", []);
  assert.equal(comparison.counts.added, 0); assert.equal(comparison.counts.removed, 0); assert.equal(comparison.counts.updated, 0);
});

test("overlong imported text stays intact and produces editor issues for the affected field", () => {
  const raw = completeDocument(); raw.levels[0].name = "a".repeat(151);
  raw.dimensions[0].name = "a".repeat(151); raw.dimensions[0].modules[0].description = "d".repeat(2001);
  raw.dimensions[0].modules[0].practices[0].questions[0].text = "q".repeat(501);
  const imported = prepareWorkbookImport(response(raw), false, null, null);
  const issues = validateDocument(imported, editorMessages);
  assert.ok(issues.some(i => i.field === "level-0-name" && /150/.test(i.message)));
  assert.ok(issues.some(i => i.source === "Dimensions!B2" && /150/.test(i.message)));
  assert.ok(issues.some(i => i.source === "Questions!G10" && /500/.test(i.message)));
  assert.equal(imported.dimensions[0].name.length, 151);
});

test("failed and partial responses cannot replace a draft; diagnostics retain the offending value", () => {
  const current = completeDocument(); const before = structuredClone(current);
  assert.throws(() => prepareWorkbookImport({ success: false, message: "Failed", document: response().document }, true, current, current), /Failed/);
  assert.deepEqual(current, before);
  const issue = { code: "INVALID_NUMBER", sheet: "Questions", cell: "F10", field: "questionWeight", value: "oops", message: "Use a finite number." };
  const notice = workbookImportNotice({ response: { data: { issues: [issue] } } });
  assert.deepEqual(notice.details, [issue]); assert.equal(notice.messageKey, "workbookFailedCells"); assert.match(editorMessages(notice.messageKey!), /draft has been kept/);
});

function hookHarness(editing: boolean, dirty: boolean, confirm = true) {
  const document = completeDocument();
  let state = { ...createInitialEditorState(editing), document, baseline: editing ? structuredClone(document) : null, dirty, initialized: true };
  const requests: any[] = [], confirmations: string[] = []; const refs: any[] = []; let refCursor = 0;
  let payload = response(); let failure: any; let pending: Promise<void> | undefined; let release: (() => void) | undefined;
  const mocks: Record<string, any> = {
    "next-intl": { useTranslations: (namespace = "editor") => namespace === "editor" ? editorTranslator : createTranslator({ locale: "en", messages: englishMessages, namespace }), useFormatter: () => ({ number: String }) },
    react: { useCallback: (fn: any) => fn, useEffect: () => {}, useMemo: (fn: any) => fn(), useState: () => [[], () => {}],
      useRef: (initial: any) => refs[refCursor++] ?? (refs[refCursor - 1] = { current: initial }),
      useReducer: () => [state, (action: any) => { state = editorReducer(state, action) as typeof state; }] },
    "next/navigation": { useRouter: () => ({ push() {} }) }, "@/context": { useAuth: () => ({ user: { id: 1 } }) },
    "@/api/axios": { __esModule: true, default: { post: async (...args: any[]) => { requests.push(args); if (pending) await pending; if (failure) throw failure; return { data: payload }; } } },
    "../model/editorDocument": documentModule, "../model/editorChanges": changeModule, "../model/editorImport": importModule,
    "../model/editorValidation": { validateDocument }, "../state/editorReducer": { createInitialEditorState, editorReducer },
    "../model/editorTypes": { EDITOR_STEPS },
    "./useEditorDraft": { useEditorDraft: () => ({ readDraft: () => null, clearDraft() {}, draftError: null }) },
    "./useUnsavedNavigationGuard": { useUnsavedNavigationGuard() {} },
  };
  const exports: any = {};
  const code = ts.transpileModule(readFileSync(new URL("../../../../src/app/maturity-models/editor/hooks/useMaturityModelEditor.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("require", "exports", code)((id: string) => mocks[id] ?? (id.startsWith("../") ? {} : require(id)), exports);
  const previousWindow = (globalThis as any).window;
  (globalThis as any).window = { confirm: (message: string) => { confirmations.push(message); return confirm; } };
  return {
    render: () => { refCursor = 0; return exports.useMaturityModelEditor(editing ? "7" : undefined); },
    state: () => state, requests, confirmations, document,
    payload: (value: MaturityModelEditorImportResponse) => { payload = value; },
    fail: (value: any) => { failure = value; },
    delay: () => { pending = new Promise(resolve => { release = resolve; }); }, release: () => release!(),
    dispose: () => { (globalThis as any).window = previousWindow; },
  };
}

test("editing always requires the version warning; cancelling sends no request or draft mutation", async () => {
  const h = hookHarness(true, false, false);
  try {
    assert.equal(await h.render().importWorkbook(new File(["xlsx"], "model.xlsx")), false);
    assert.equal(h.confirmations.length, 1); assert.match(h.confirmations[0], /new inactive version/);
    assert.equal(h.requests.length, 0); assert.equal(h.state().document, h.document);
  } finally { h.dispose(); }
});

test("creation enters the editor only on success and keeps normal validation issues", async () => {
  const h = hookHarness(false, false);
  try {
    const payload = response(); payload.document!.name = ""; h.payload(payload);
    assert.equal(await h.render().importWorkbook(new File(["xlsx"], "model.xlsx")), true);
    assert.equal(h.state().entryChoice, "manual"); assert.equal(h.state().dirty, true); assert.equal(h.state().importing, false);
    assert.equal(h.confirmations.length, 0); assert.ok(validateDocument(h.state().document!, editorMessages).some(i => i.field === "model-name"));
    assert.equal(h.requests.length, 1); assert.equal(h.requests[0][0], "/api/v1/maturity-model/editor/parse-upload");
  } finally { h.dispose(); }
});

test("failed imports keep draft and baseline intact, show structured diagnostics, and permit retries", async () => {
  const h = hookHarness(true, true);
  try {
    const baseline = h.state().baseline;
    h.fail({ response: { data: { issues: [{ code: "INVALID_NUMBER", message: "Use a number.", value: "bad" }] } } });
    const file = new File(["xlsx"], "model.xlsx");
    assert.equal(await h.render().importWorkbook(file), false);
    assert.equal(h.state().document, h.document); assert.equal(h.state().baseline, baseline); assert.equal(h.state().dirty, true);
    assert.equal(h.state().notice?.details?.[0].value, "bad"); assert.equal(h.state().importing, false);
    h.fail(undefined);
    assert.equal(await h.render().importWorkbook(file), true); assert.equal(h.requests.length, 2);
    assert.equal(h.state().provenance, "import"); assert.equal(h.state().baseline, baseline);
    assert.equal(h.requests[0][1].get("sourceModelId"), "7");
  } finally { h.dispose(); }
});

test("in-flight imports cannot overlap and invalid file extensions never reach the server", async () => {
  const h = hookHarness(false, false);
  try {
    assert.equal(await h.render().importWorkbook(new File(["csv"], "model.csv")), false); assert.equal(h.requests.length, 0);
    h.delay(); const editor = h.render(); const file = new File(["xlsx"], "model.xlsx");
    const first = editor.importWorkbook(file);
    assert.equal(await editor.importWorkbook(file), false); assert.equal(h.requests.length, 1);
    h.release(); assert.equal(await first, true);
  } finally { h.dispose(); }
});

// Just enough of useState to render a component again after its handlers ran.
const hooks = { slots: [] as unknown[], index: 0 };
function useHookState(initial: unknown) {
  const slot = hooks.index++;
  if (!(slot in hooks.slots)) hooks.slots[slot] = typeof initial === "function" ? (initial as () => unknown)() : initial;
  return [hooks.slots[slot], (next: unknown) => { hooks.slots[slot] = typeof next === "function" ? (next as (value: unknown) => unknown)(hooks.slots[slot]) : next; }];
}
function render<T>(draw: () => T, fresh = false) {
  if (fresh) hooks.slots = [];
  hooks.index = 0;
  return draw();
}
function component(relative: string, exportName = "default") {
  const exports: any = {};
  const code = ts.transpileModule(readFileSync(new URL(`../../../../src/app/maturity-models/editor/${relative}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mocks: Record<string, any> = {
    "next-intl": { useTranslations: (namespace = "editor") => namespace === "editor" ? editorTranslator : createTranslator({ locale: "en", messages: englishMessages, namespace }), useFormatter: () => ({ number: String }) },
    react: { ...React, useRef: (current: unknown) => ({ current }), useCallback: (callback: unknown) => callback, useState: useHookState },
    "@/app/assessment/AssessmentTopBar": { __esModule: true, default: "top-bar", AssessmentBarTab: "bar-tab" },
    "@/app/assessment/AssessmentNextBar": { __esModule: true, default: "next-bar" },
    "@/components/ui/modal": { Modal: "modal" },
    "@/lib/utils": { cn: (...classes: unknown[]) => classes.filter(Boolean).join(" ") },
    "lucide-react": new Proxy({}, { get: (_target, name) => String(name) }),
    "./components/EditorChrome": { MODELS_HREF: "/curator/maturity-models" },
    "./components/ImportWorkbookDialog": { WORKBOOK_TEMPLATE_HREF: "/template.xlsx" },
    "@/components": { TopNavbar: "navbar", TopNavbarWithTabs: "navbar", UserMenu: "user-menu", Notice: "notice" },
    "./EditorNoticeView": { __esModule: true, default: "notice-view" },
    "./components/EditorNoticeView": { __esModule: true, default: "notice-view" },
    "../model/editorTypes": { EDITOR_STEPS }, "../model/editorImport": importModule,
    "../model/editorCodes": codeModule, "@/config/textLimits": { TEXT_LIMITS },
    "../hooks/useUnsavedNavigationGuard": { confirmLeaveEditor: () => true },
  };
  new Function("require", "exports", code)((id: string) => mocks[id] ?? require(id), exports);
  return exports[exportName];
}
const nodes = (node: any): any[] => !node || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
const content = (node: any): string => node == null || typeof node === "boolean" ? "" : typeof node !== "object" ? String(node) : Array.isArray(node) ? node.map(content).join("") : content(node.props?.children);

test("both file pickers reset after failures so the same workbook can be selected again", async () => {
  let attempts = 0;
  const Entry = component("MaturityModelEditorEntryChoice.tsx");
  const entry = render(() => Entry({ onImportFile: () => { attempts++; return false; } }), true);
  const entryInput = nodes(entry).find(n => n.type === "input" && n.props.type === "file");
  const target = { value: "model.xlsx", files: [new File(["xlsx"], "model.xlsx")] };
  entryInput.props.onChange({ target }); assert.equal(target.value, "");
  entryInput.props.onChange({ target }); assert.equal(attempts, 2);

  // In the editor the workbook is chosen in the import dialog, which closes and forgets the file
  // after every attempt; the failure itself is reported in the editor's notice.
  const Dialog = component("components/ImportWorkbookDialog.tsx");
  let closed = 0;
  const props = { open: true, editing: true, importing: false, onClose: () => { closed++; }, onImport: async () => { attempts++; return false; } };
  const draw = () => render(() => Dialog(props));
  const fileInput = (tree: any) => nodes(tree).find(n => n.type === "input" && n.props.type === "file");
  const importButton = (tree: any) => nodes(tree.props.footer).find(n => n.type === "button" && content(n) === editorTranslator("importAction"));
  let dialog = render(() => Dialog(props), true);
  assert.equal(importButton(dialog).props.disabled, true);
  for (const attempt of [3, 4]) {
    target.value = "model.xlsx";
    fileInput(dialog).props.onChange({ target }); assert.equal(target.value, "");
    dialog = draw();
    assert.equal(importButton(dialog).props.disabled, false);
    importButton(dialog).props.onClick();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(attempts, attempt); assert.equal(closed, attempt - 2);
    dialog = draw();
    assert.equal(importButton(dialog).props.disabled, true);
  }

  const Chrome = component("components/EditorChrome.tsx");
  const chromeProps = { editing: true, step: "overview", issueCountByStep: {}, issues: [], changeCount: 0 };
  assert.ok(!nodes(render(() => Chrome(chromeProps), true)).find(n => n.type === "fieldset").props.disabled);
  const busy = render(() => Chrome({ ...chromeProps, importing: true }), true);
  assert.equal(nodes(busy).find(n => n.type === "fieldset").props.disabled, true);
});

test("fatal error panel displays cell, field, value and guidance without auto dismissal", () => {
  const View = component("components/EditorNoticeView.tsx");
  const rendered = View({ notice: { type: "error", message: "Could not import", details: [{ code: "INVALID_NUMBER", sheet: "Questions", cell: "F10", field: "questionWeight", value: "bad number", message: "Use a finite number." }] }, onDismiss() {} });
  const text = content(rendered);
  assert.match(text, /Questions!F10/); assert.match(text, /questionWeight/); assert.match(text, /bad number/); assert.match(text, /Use a finite number/);
  assert.equal(nodes(rendered).find(n => n.type === "notice").props.durationMs, null);
});

test("the code field shows the actual preserved code and only edits a positional suffix when it matches", () => {
  const CodeField = component("components/FormFields.tsx", "CodeField");
  let changed = "";
  const props = { id: "code", value: "PM_CORE", prefix: "M01_", onChange: (value: string) => { changed = value; } };
  const legacy = CodeField(props);
  const input = nodes(legacy).find(n => n.type === "input");
  assert.equal(input.props.value, "PM_CORE"); assert.doesNotMatch(content(legacy), /M01_/);
  input.props.onChange({ target: { value: "REVISED" } }); assert.equal(changed, "REVISED");
  const canonical = CodeField({ ...props, value: "M01_CORE" });
  const suffix = nodes(canonical).find(n => n.type === "input");
  assert.equal(suffix.props.value, "CORE"); assert.match(content(canonical), /M01_/);
  suffix.props.onChange({ target: { value: "REVISED" } }); assert.equal(changed, "M01_REVISED");
});

test("removing a maturity level preserves the correct Excel source for remaining levels", () => {
  assert.equal(removeWorkbookLevelSource(undefined, 0), undefined);
  const source = (row: number) => ({ sheet: "Levels", row, cells: { name: `B${row}` } });
  const sources = { "level-0": source(2), "level-1": source(3), "level-2": source(4), model: { sheet: "Model", row: 2, cells: {} } };
  const removed = removeWorkbookLevelSource(sources, 1)!;
  assert.equal(removed["level-0"].row, 2); assert.equal(removed["level-1"].row, 4); assert.equal(removed["level-2"], undefined);
  assert.equal(removed.model, sources.model); assert.equal(sources["level-1"].row, 3);
});

test("retained import codes render current-locale remedies without server text or value changes", () => {
  const notice = workbookImportNotice({ response: { data: { message: "Private diagnostic", issues: [
    { code: "INVALID_NUMBER", sheet: "Questions", row: 10, cell: "F10", field: "questionWeight", value: "bad authored value", message: "Private diagnostic" },
    { code: "UNKNOWN_NEW_CODE", value: "", message: "Private diagnostic" },
  ] } } });
  const before = structuredClone(notice);
  for (const locale of ["en", "pt-PT"] as const) {
    const t = createTranslator({ locale, namespace: "editor", messages: JSON.parse(readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), "utf8")) });
    const remedy = importModule.workbookIssueMessage(notice.details![0], t);
    assert.match(remedy, locale === "en" ? /finite number/ : /número finito/);
    assert.equal(importModule.workbookIssueMessage(notice.details![1], t), t("workbookIssueUnknown"));
    assert.equal(importModule.workbookWarningMessage({ code: "IGNORED_SHEET", sheet: "Authored extra sheet", message: "Private diagnostic" }, t), t("workbookWarning_IGNORED_SHEET", { sheet: "Authored extra sheet" }));
    assert.ok(!remedy.includes("Private diagnostic"));
  }
  assert.deepEqual(notice, before);
});

test("save rejections retain operation-specific codes and leave the full draft and baseline intact", async () => {
  const h = hookHarness(true, true);
  try {
    const baseline = structuredClone(h.state().baseline);
    for (const [errorCode, key] of [
      ["DOMAIN_NOT_FOUND", "saveDomainRequired"], ["INVALID_TARGET_PROFILES", "saveProfilesInvalid"],
      ["INVALID_QUESTION_RANGE", "saveQuestionRange"], ["INVALID_MODULE_PREREQUISITES", "savePrerequisitesInvalid"],
      ["NEW_UNRECOGNIZED_CODE", "saveVersionFailed"],
    ]) {
      h.fail({ response: { data: { errorCode, message: "Private diagnostic" } } });
      await h.render().save();
      assert.equal(h.state().notice?.messageKey, key);
      assert.equal(h.state().notice?.message, "");
      assert.equal(h.state().document, h.document);
      assert.deepEqual(h.state().baseline, baseline);
      assert.equal(h.state().saving, false);
    }
  } finally { h.dispose(); }
});
