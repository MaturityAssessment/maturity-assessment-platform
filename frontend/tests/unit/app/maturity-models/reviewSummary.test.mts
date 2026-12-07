import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { MaturityModelEditorDocument } from "../../../../src/api/types.ts";
import { hydrateDocument } from "../../../../src/app/maturity-models/editor/model/editorDocument.ts";
import { compareDocuments } from "../../../../src/app/maturity-models/editor/model/editorChanges.ts";
import { validateDocument } from "../../../../src/app/maturity-models/editor/model/editorValidation.ts";
import { issuePath, reviewStructure } from "../../../../src/app/maturity-models/editor/model/reviewSummary.ts";
import { editorTranslator as editorMessages } from "../../../helpers/editorMessages.mts";

const rich = (): MaturityModelEditorDocument =>
  hydrateDocument(JSON.parse(readFileSync(new URL("../../../fixtures/richEditorModel.json", import.meta.url), "utf8")), true);

test("issues and changes inside a module count on that module, not on its dimension", () => {
  const baseline = rich();
  const draft = structuredClone(baseline);
  const [governance, operations] = draft.dimensions;
  governance.modules[0].practices[0].questions[0].text = "";
  governance.modules[1].practices[0].name = "Renamed practice";
  operations.name = "Daily operations";

  const issues = validateDocument(draft, editorMessages);
  const changes = compareDocuments(baseline, draft, editorMessages).structure;
  const rows = reviewStructure(draft, issues, changes);

  assert.deepEqual(rows.map(row => row.dimension.name), ["Governance", "Daily operations"]);
  assert.equal(rows[0].modules[0].marks.errors, 1);
  assert.equal(rows[0].modules[0].marks.changes, 1);
  assert.equal(rows[0].modules[1].marks.changes, 1);
  assert.deepEqual(rows[0].marks, { errors: 0, warnings: 0, changes: 0 });
  assert.equal(rows[1].marks.changes, 1);
  assert.deepEqual(rows[1].modules[0].marks, { errors: 0, warnings: 0, changes: 0 });
});

test("an untouched draft has no marks, and issues outside Structure are left to the other tabs", () => {
  const draft = rich();
  draft.name = "";
  const issues = validateDocument(draft, editorMessages);
  assert.ok(issues.some(issue => issue.step === "overview"));
  const rows = reviewStructure(draft, issues, []);
  for (const row of rows) {
    assert.deepEqual(row.marks, { errors: 0, warnings: 0, changes: 0 });
    for (const moduleRow of row.modules) assert.deepEqual(moduleRow.marks, { errors: 0, warnings: 0, changes: 0 });
  }
});

test("an issue's path names the element it opens, falling back to code and then to a placeholder", () => {
  const draft = rich();
  const dimension = draft.dimensions[0];
  const modelModule = dimension.modules[0];
  const practice = modelModule.practices[0];
  const issue = (key?: string) => ({ id: "issue", step: "structure" as const, severity: "error" as const, message: "", ...(key && { selection: { type: "practice" as const, key } }) });
  assert.deepEqual(issuePath(draft, issue(practice.clientKey), "Untitled"), ["Governance", modelModule.name, practice.name]);
  modelModule.name = "";
  practice.name = "";
  practice.code = "";
  assert.deepEqual(issuePath(draft, issue(practice.clientKey), "Untitled"), ["Governance", modelModule.code, "Untitled"]);
  assert.deepEqual(issuePath(draft, issue(dimension.clientKey), "Untitled"), ["Governance"]);
  assert.deepEqual(issuePath(draft, issue(), "Untitled"), []);
  assert.deepEqual(issuePath(draft, issue("missing"), "Untitled"), []);
});
