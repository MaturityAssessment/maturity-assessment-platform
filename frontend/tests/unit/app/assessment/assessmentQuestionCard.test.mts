import { NextIntlClientProvider, createFormatter, createTranslator } from "next-intl";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup as renderStatic } from "react-dom/server";
import ts from "typescript";
import en from "../../../../messages/en.json" with { type: "json" };

const renderToStaticMarkup = (node: Parameters<typeof renderStatic>[0]) =>
  renderStatic(createElement(NextIntlClientProvider, { locale: "en", messages: en, timeZone: "UTC", children: node }));

// The existing Node test runner strips TS but cannot load TSX. Compile in
// memory so these checks exercise the real adapter and rendered controls.
const require = createRequire(import.meta.url);
const sourceRoot = fileURLToPath(new URL("../../../../src/", import.meta.url));
const cache = new Map<string, any>();
function load(path: string): any {
  const filename = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`]
    .find((candidate) => existsSync(candidate) && /\.(ts|tsx)$/.test(candidate));
  assert.ok(filename, `Missing component: ${path}`);
  if (cache.has(filename)) return cache.get(filename);
  const exports = {};
  cache.set(filename, exports);
  const localRequire = (id: string) => id === "next-intl" ? { useTranslations: (namespace: any) => createTranslator({ locale: "en", messages: en, namespace }), useFormatter: () => createFormatter({ locale: "en", timeZone: "UTC" }) } : id.startsWith("@/")
    ? load(resolve(sourceRoot, id.slice(2)))
    : id.startsWith(".") ? load(resolve(dirname(filename), id)) : require(id);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  new Function("require", "exports", outputText)(localRequire, exports);
  return exports;
}

const Card = load(resolve(sourceRoot, "app/assessment/AssessmentQuestionCard.tsx")).default;
const inputs = load(resolve(sourceRoot, "components/assessment/question-card/index.ts"));
const question = { id: 1, text: "Policy approved?", help: "", weight: 1, type: "boolean" };
function card(overrides: Record<string, any> = {}) {
  return Card({ question, fieldName: "D_M_10_1", value: undefined, disabled: false,
    respondentUpdated: false, onInputChange: () => {}, onClearAnswer: () => {}, ...overrides });
}

test("the adapter selects each input and preserves field callbacks, zero, and explicit none", () => {
  const expected = { boolean: "BooleanQuestionInput", likert: "ScaleQuestionInput",
    multiple_choice: "SingleChoiceQuestionInput", multiple_selection: "MultiSelectQuestionInput",
    numeric: "NumericQuestionInput", percentage: "PercentageQuestionInput", open_answer: "OpenAnswerQuestionInput" };
  for (const [type, name] of Object.entries(expected)) {
    const calls: unknown[] = [];
    const value = type === "multiple_selection" ? [] : type === "open_answer" ? "Policy" : 0;
    const element = card({ question: { ...question, type, choices: [{ label: "No", score: 0 }], rangeMin: 0, rangeMax: 100 }, value,
      onInputChange: (...args: unknown[]) => calls.push(args) });
    const input = element.props.children;
    assert.equal(input.type, inputs[name]);
    assert.deepEqual(input.props.value, value);
    input.props.onChange(value);
    assert.deepEqual(calls, [["D_M_10_1", type === "multiple_choice" ? "choice:0" : value]]);
  }
});

test("review and dependency locks are explicit and clear actions respect them", () => {
  for (const status of ["ACCEPTED", "ADJUSTED", "FLAGGED"]) {
    const element = card({ value: 0, evaluation: { validationStatus: status } });
    const locked = status !== "FLAGGED";
    assert.equal(element.props.interactionDisabled, locked);
    assert.equal(element.props.children.props.disabled, locked);
    assert.equal(typeof element.props.onClear, locked ? "undefined" : "function");
  }
  assert.equal(card({ disabled: true, value: 1 }).props.interactionDisabled, true);
  assert.equal(card({ question: { ...question, id: undefined } }), null);
  const cleared: unknown[] = [];
  card({ value: 0, onClearAnswer: (field: string) => cleared.push(field) }).props.onClear();
  assert.deepEqual(cleared, ["D_M_10_1"]);
});

test("last-editor attribution renders beside the question and coexists with review actions", () => {
  const editor = { userId: 12, name: "Ana Maria Ferreira" };
  for (const overrides of [{ value: 0 }, { value: undefined }, { readOnly: true }, { disabled: true }]) {
    const html = renderToStaticMarkup(card({ lastEditor: editor, ...overrides,
      headerActions: createElement("button", { type: "button" }, "Review answer") }));
    assert.match(html, /aria-label="Last edited by Ana Maria Ferreira"/);
    assert.match(html, /tabindex="0"[^>]*>AF<\/span>/);
    assert.ok(html.indexOf("Policy approved?") < html.indexOf("Last edited by"));
    assert.ok(html.includes("Review answer"));
  }
  assert.doesNotMatch(renderToStaticMarkup(card()), /Last edited by/);
  assert.doesNotMatch(renderToStaticMarkup(card({ lastEditor: { ...editor, name: "  " } })), /Last edited by/);
});

test("choice values use distinct option indexes for single and multiple selection", () => {
  const choices = [{ label: "Policy", score: 0.75 }, { label: "Training", score: 0.25 }];
  const single = card({ question: { ...question, type: "multiple_choice", choices } });
  const multiple = card({ question: { ...question, type: "multiple_selection", choices }, value: [] });
  assert.deepEqual(single.props.children.props.options, [
    { label: "Policy", value: 0 }, { label: "Training", value: 1 },
  ]);
  assert.deepEqual(multiple.props.children.props.options, [
    { label: "Policy", value: 0 }, { label: "Training", value: 1 },
  ]);
  assert.match(renderToStaticMarkup(multiple), /checked=""[^>]*\/>[^<]*<span>None of the above/);
});

test("rendering preserves tour targets, zero selection, and bounded percentage validation", () => {
  const html = renderToStaticMarkup(createElement(Card, {
    question: { ...question, required: true, help: "Guidance" }, fieldName: "answer", value: 0,
    disabled: false, respondentUpdated: false, onInputChange: () => {}, onClearAnswer: () => {},
    onAskAssistant: () => {}, helpTourTargets: { question: true, requirements: true, actions: true, guidance: true },
  }));
  for (const target of ["card", "requirements", "actions", "guidance"]) {
    assert.ok(html.includes(`data-help-tour="assessment-question-${target}"`));
  }
  assert.match(html, /<input[^>]*checked=""[^>]*value="0"/);
  assert.ok(html.includes("Clear answer"));
  assert.ok(html.includes("Ask the assistant about this item"));
  const percentage = renderToStaticMarkup(card({
    question: { ...question, type: "percentage", rangeMin: 0, rangeMax: 100 }, value: 101,
  }));
  assert.match(percentage, /aria-invalid="true"/);
  assert.ok(percentage.includes("Enter a whole number between 0 and 100%"));
  assert.match(percentage, /type="range"/);
});

test("evaluation read-only answers stay visible without a misleading dependency warning", () => {
  for (const type of ["boolean", "likert", "multiple_choice", "multiple_selection", "numeric", "percentage", "open_answer"]) {
    const element = card({ question: { ...question, type }, value: type === "open_answer" ? "Submitted answer" : 1, readOnly: true });
    assert.equal(element.props.interactionDisabled, true);
    assert.equal(element.props.children.props.disabled, true);
    assert.equal(element.props.onClear, undefined);
    assert.equal(element.props.disabledMessage, undefined);
  }
});

test("single choice keeps equal-score options exclusive and emits distinct identities", () => {
  const choices = [{ label: "Yes", score: 1 }, { label: "No", score: 0 }, { label: "Not Applicable", score: 1 }];
  for (const index of [0, 2]) {
    const calls: unknown[] = [];
    const element = card({ question: { ...question, type: "multiple_choice", choices }, value: `choice:${index}`,
      onInputChange: (...args: unknown[]) => calls.push(args) });
    const html = renderToStaticMarkup(element);
    assert.equal((html.match(/checked=""/g) ?? []).length, 1);
    assert.match(html, new RegExp(`checked="" value="${index}"`));
    element.props.children.props.onChange(index);
    assert.deepEqual(calls, [["D_M_10_1", `choice:${index}`]]);
  }
  const legacy = renderToStaticMarkup(card({ question: { ...question, type: "multiple_choice", choices }, value: 1 }));
  assert.equal((legacy.match(/checked=""/g) ?? []).length, 1);
  const empty = renderToStaticMarkup(card({ question: { ...question, type: "multiple_choice", choices } }));
  assert.equal((empty.match(/checked=""/g) ?? []).length, 0);
});

test("ambiguous historical choices ask for an explicit option when they control dependencies", () => {
  const parent = { ...question, type: "multiple_choice", choices: [{ id: "a", label: "A", score: 1 }, { id: "b", label: "B", score: 1 }] };
  const child = { ...question, id: 2, dependsOnQuestionId: parent.id, dependencyCondition: { type: "multiple_choice", optionIds: ["b"] } };
  const html = renderToStaticMarkup(card({ question: parent, value: 1, practiceQuestions: [parent, child] }));
  assert.match(html, /Please select an answer option again/);
  assert.equal((html.match(/checked=""/g) ?? []).length, 0);
});

test("N/A is optional, mutually exclusive with normal answers, and respects review locks", () => {
  assert.doesNotMatch(renderToStaticMarkup(card()), /N\/A \(Not applicable\)/);
  const calls: unknown[] = [];
  const configured = { ...question, allowNotApplicable: true, notApplicableScore: 0.65 };
  const element = card({ question: configured, value: 1, onInputChange: (...args: unknown[]) => calls.push(args) });
  const [normal, option] = element.props.children.props.children;
  const checkbox = option.props.children[0];
  assert.equal(checkbox.props.checked, false);
  checkbox.props.onChange({ target: { checked: true } });
  assert.deepEqual(calls.pop(), ["D_M_10_1", { notApplicable: true }]);
  normal.props.onChange(0);
  assert.deepEqual(calls.pop(), ["D_M_10_1", 0]);
  const selected = card({ question: configured, value: { notApplicable: true }, onInputChange: (...args: unknown[]) => calls.push(args) });
  const [blankInput, selectedOption] = selected.props.children.props.children;
  assert.equal(blankInput.props.value, undefined);
  assert.equal(selectedOption.props.children[0].props.checked, true);
  assert.equal(selected.props.complete, true);
  selectedOption.props.children[0].props.onChange({ target: { checked: false } });
  assert.deepEqual(calls.pop(), ["D_M_10_1", undefined]);
  for (const overrides of [{ readOnly: true }, { disabled: true }, { evaluation: { validationStatus: "ACCEPTED" } }, { evaluation: { validationStatus: "ADJUSTED" } }]) {
    const locked = card({ question: configured, value: { notApplicable: true }, ...overrides });
    assert.equal(locked.props.children.props.children[1].props.children[0].props.disabled, true);
    assert.equal(locked.props.onClear, undefined);
  }
});

test("multiple-selection N/A replaces all selected options and removing N/A does not restore them", () => {
  const calls: unknown[] = [];
  const configured = { ...question, type: "multiple_selection", allowNotApplicable: true, notApplicableScore: 0.65,
    choices: [{ id: "a", label: "A", score: 0.5, rawValue: 1 }, { id: "b", label: "B", score: 1, rawValue: 1 }] };
  const initial = card({ question: configured, value: [0, 1], onInputChange: (...args: unknown[]) => calls.push(args) });
  initial.props.children.props.children[1].props.children[0].props.onChange({ target: { checked: true } });
  assert.deepEqual(calls.pop(), ["D_M_10_1", { notApplicable: true }]);
  const selected = card({ question: configured, value: { notApplicable: true }, onInputChange: (...args: unknown[]) => calls.push(args) });
  const [options, na] = selected.props.children.props.children;
  assert.equal(options.props.value, undefined);
  na.props.children[0].props.onChange({ target: { checked: false } });
  assert.deepEqual(calls.pop(), ["D_M_10_1", undefined]);
  options.props.onChange([1]);
  assert.deepEqual(calls.pop(), ["D_M_10_1", [1]]);
});
