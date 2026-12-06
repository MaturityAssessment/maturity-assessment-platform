import assert from "node:assert/strict";
import test from "node:test";
import type { AssessmentPracticeStep } from "../../../../src/app/assessment/AssessmentStep.tsx";
import type { CollaborationState } from "../../../../src/app/assessment/sharedAssessments.ts";
import {
  CONTENTS_DEFAULT_WIDTH,
  CONTENTS_MAX_WIDTH,
  CONTENTS_MIN_WIDTH,
  buildAssessmentPresence,
  buildLiveEditors,
  clampContentsWidth,
  getContentsPracticeState,
  getModuleAnswerers,
  readContentsWidth,
} from "../../../../src/app/assessment/assessmentWorkspace.ts";

const steps: AssessmentPracticeStep[] = [10, 20].map(id => ({
  key: `practice-${id}`,
  dimension: { id: "D", name: "Dimension", modules: [] },
  module: { id, code: `M${id}`, name: `Module ${id}`, practices: [] },
  practice: { id, name: `Practice ${id}`, questions: [] },
}));
const editing = (practiceId: number, editorId: number, editorName: string): CollaborationState["practices"][number] => ({
  practiceId, editorId, editorName, revision: 0, expiresAt: "2027-01-01T00:00:00Z",
});

test("contents widths recover from invalid storage and stay within the resize limits", () => {
  assert.equal(readContentsWidth(null), CONTENTS_DEFAULT_WIDTH);
  for (const value of ["invalid", "NaN", "Infinity", "-Infinity"]) {
    assert.equal(readContentsWidth(value), CONTENTS_DEFAULT_WIDTH, value);
  }
  assert.equal(readContentsWidth("336"), 336);
  assert.equal(readContentsWidth("-10"), CONTENTS_MIN_WIDTH);
  assert.equal(readContentsWidth("9999"), CONTENTS_MAX_WIDTH);
  assert.equal(clampContentsWidth(351.6), 352);
  assert.equal(clampContentsWidth(CONTENTS_MIN_WIDTH), CONTENTS_MIN_WIDTH);
  assert.equal(clampContentsWidth(CONTENTS_MAX_WIDTH), CONTENTS_MAX_WIDTH);
  assert.equal(clampContentsWidth(Number.NaN), CONTENTS_DEFAULT_WIDTH);
});

test("presence excludes the viewer, deduplicates teammates, and tolerates missing practice locations", () => {
  const practices = [editing(10, 1, "Viewer"), editing(20, 2, "Maria"),
    editing(10, 2, "Maria"), editing(99, 3, "Alex")];
  assert.deepEqual(buildAssessmentPresence(practices, steps, 1), [
    { id: 2, name: "Maria", where: "Module 20" },
    { id: 3, name: "Alex", where: undefined },
  ]);
  assert.deepEqual(buildAssessmentPresence(undefined, steps, 1), []);
  assert.equal(buildAssessmentPresence(practices, steps, undefined).length, 3);
});

test("live editors map practice identities and omit the viewer and unavailable practices", () => {
  assert.deepEqual([...buildLiveEditors([
    editing(10, 1, "Viewer"), editing(20, 2, "Maria"), editing(99, 3, "Alex"),
  ], steps, 1)], [["practice-20", "Maria"]]);
  assert.deepEqual([...buildLiveEditors(undefined, steps, 1)], []);
  assert.deepEqual([...buildLiveEditors([editing(10, 1, "Viewer")], steps, undefined)],
    [["practice-10", "Viewer"]]);
});

test("module answerers combine current assignments with viewer permissions without listing the viewer twice", () => {
  const person = (id: number, name: string) => ({ id, name, email: `${id}@example.test`, organizationName: "Org" });
  const assignments = [{ moduleId: 10, people: [person(1, "Viewer"), person(2, "Maria")] },
    { moduleId: 20, people: [person(3, "Alex")] }];
  assert.deepEqual(getModuleAnswerers(assignments, 10, 1, false), { mine: true, others: ["Maria"] });
  assert.deepEqual(getModuleAnswerers(assignments, 20, 1, false), { mine: false, others: ["Alex"] });
  assert.deepEqual(getModuleAnswerers(assignments, 20, 1, true), { mine: true, others: ["Alex"] });
  assert.deepEqual(getModuleAnswerers(assignments, 99, 1, false), { mine: false, others: [] });
  assert.deepEqual(getModuleAnswerers(undefined, undefined, undefined, true), { mine: true, others: [] });
});

test("contents statuses prioritize locks and requested changes over completion and live activity", () => {
  const practice = { isRequiredComplete: false, answeredCount: 0, outstandingFlaggedCount: 0 };
  const done = { ...practice, isRequiredComplete: true, answeredCount: 2 };
  const flagged = { ...done, outstandingFlaggedCount: 1 };
  assert.equal(getContentsPracticeState(flagged, { locked: true, live: true }), "locked");
  assert.equal(getContentsPracticeState(flagged, { live: true }), "flagged");
  assert.equal(getContentsPracticeState(done, { live: true }), "done");
  assert.equal(getContentsPracticeState({ ...practice, hasWarning: true }, { live: true }), "live");
  assert.equal(getContentsPracticeState({ ...practice, hasWarning: true }), "warning");
  assert.equal(getContentsPracticeState({ ...practice, answeredCount: 1 }), "started");
  assert.equal(getContentsPracticeState(practice), "todo");
});
