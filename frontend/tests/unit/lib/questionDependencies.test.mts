import { createTranslator } from "next-intl";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dependencyMatches, dependencySummary } from "../../../src/lib/questionDependencies.ts";

const fixtures = JSON.parse(readFileSync(new URL("../../../../tests/fixtures/question-dependencies.json", import.meta.url), "utf8"));

for (const fixture of fixtures.cases) {
  test(fixture.name, () => {
    const value = fixture.choiceIndex === undefined ? fixture.value : `choice:${fixture.choiceIndex}`;
    assert.equal(dependencyMatches(fixtures.parents[fixture.parent], fixture.condition, value), fixture.expected);
  });
}


test("dependency summaries use the caller locale without changing activation data", () => {
  const parent = { type: "boolean" as const, code: "AUTHORED_Q1" };
  const condition = { type: "boolean" as const, answers: [true, false] };
  const before = structuredClone(condition);
  for (const locale of ["en", "pt-PT"] as const) {
    const messages = JSON.parse(readFileSync(new URL(`../../../messages/${locale}.json`, import.meta.url), "utf8"));
    const t = createTranslator({ locale, messages, namespace: "assessment" });
    const summary = dependencySummary(parent, condition, t);
    assert.ok(summary.includes("AUTHORED_Q1"));
    assert.ok(summary.includes(t("booleanYes")) && summary.includes(t("booleanNo")));
    assert.equal(dependencySummary(undefined, condition, t), t("dependencyAttention"));
    assert.equal(dependencySummary(parent, { type: "boolean", answers: [] }, t), t("dependencyUpdate", { parent: "AUTHORED_Q1" }));
    assert.equal(dependencyMatches(parent, condition, true), true);
    assert.equal(dependencyMatches(parent, condition, false), true);
    assert.deepEqual(condition, before);
  }
});
