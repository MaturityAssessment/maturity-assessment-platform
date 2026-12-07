import test from "node:test";
import assert from "node:assert/strict";
import { issueDestination } from "../../../../src/app/maturity-models/editor/model/issueNavigation.ts";
import type { EditorIssue } from "../../../../src/app/maturity-models/editor/model/editorTypes.ts";

const issue = (fields: Partial<EditorIssue>): EditorIssue => ({
  id: "issue", step: "structure", severity: "error", message: "Fix this", ...fields,
});

test("element fields choose their tab before the view is rendered", () => {
  for (const kind of ["dimension", "module", "practice"]) {
    for (const field of ["name", "description", "code"]) {
      assert.equal(issueDestination(issue({ field: `${kind}-key-${field}` })).tab, "details");
    }
  }
  assert.equal(issueDestination(issue({ field: "dimension-key-mapping-rules" })).tab, "scoring");
  assert.equal(issueDestination(issue({ field: "module-key-weight", tab: "modules" })).tab, "modules");
  assert.equal(issueDestination(issue({ field: "practice-key-weight", tab: "practices" })).tab, "practices");
});

test("question fields open the correct sheet section but weights stay in the list", () => {
  for (const field of ["text", "code", "type", "choices", "not-applicable-score", "scale-point-count", "range-min"]) {
    const target = issueDestination(issue({ questionKey: "q", field: `question-q-${field}` }));
    assert.equal(target.tab, "questions");
    assert.equal(target.questionKey, "q");
    assert.equal(target.questionSection, "details");
  }
  assert.equal(issueDestination(issue({ questionKey: "q", field: "question-q-dependency" })).questionSection, "dependencies");
  const weight = issueDestination(issue({ questionKey: "q", field: "question-q-weight", tab: "questions" }));
  assert.equal(weight.tab, "questions");
  assert.equal(weight.questionKey, undefined);
});

test("other steps and issues without a field preserve their destination", () => {
  assert.deepEqual(issueDestination(issue({ step: "overview", field: "model-name" })), { tab: undefined, field: "model-name" });
  assert.equal(issueDestination(issue({})).tab, undefined);
});
