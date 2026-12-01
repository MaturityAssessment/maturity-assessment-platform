import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function harness() {
  const mobile = { rect: { width: 44, height: 44 }, getBoundingClientRect() { return this.rect; } };
  const desktop = { rect: { width: 0, height: 0 }, getBoundingClientRect() { return this.rect; } };
  let candidates: any[] = [mobile, desktop];
  const code = ts.transpileModule(readFileSync(new URL("../../../../src/components/guided-tour/guidedTourTargets.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports: any = {};
  new Function("exports", "document", code)(exports, { querySelectorAll: (selector: string) => {
    assert.equal(selector, '[data-help-tour~="dashboard-side-nav"]');
    return candidates;
  } });
  return { mobile, desktop, target: () => exports.getTourTarget("dashboard-side-nav"), setCandidates: (next: any[]) => { candidates = next; } };
}

test("the dashboard tour selects the mobile button while the desktop sidebar is hidden", () => {
  const h = harness();
  assert.equal(h.target(), h.mobile);
  h.setCandidates([h.desktop, h.mobile]);
  assert.equal(h.target(), h.mobile);
});

test("the active tour can switch targets when the viewport crosses the desktop breakpoint", () => {
  const h = harness();
  assert.equal(h.target(), h.mobile);
  h.mobile.rect = { width: 0, height: 0 };
  h.desktop.rect = { width: 256, height: 900 };
  assert.equal(h.target(), h.desktop);
  h.mobile.rect = { width: 44, height: 44 }; h.desktop.rect = { width: 0, height: 0 };
  assert.equal(h.target(), h.mobile);
});

test("missing and fully hidden targets do not produce a spotlight at the origin", () => {
  const h = harness(); h.setCandidates([]);
  assert.equal(h.target(), undefined);
  h.setCandidates([h.desktop]);
  assert.equal(h.target(), undefined);
});
