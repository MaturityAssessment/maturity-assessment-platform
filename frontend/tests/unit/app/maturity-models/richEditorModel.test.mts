import { editorTranslator as editorMessages } from "../../../helpers/editorMessages.mts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { MaturityModelEditorDocument } from "../../../../src/api/types.ts";
import { hydrateDocument, serializeDocument } from "../../../../src/app/maturity-models/editor/model/editorDocument.ts";
import { validateDocument } from "../../../../src/app/maturity-models/editor/model/editorValidation.ts";
import { richEditorDocument } from "../../../fixtures/richEditorModel.mts";

const saved = JSON.parse(readFileSync(new URL("../../../fixtures/richEditorModel.json", import.meta.url), "utf8")) as MaturityModelEditorDocument;

test("the parity fixture JSON matches its generator", () => {
  assert.deepEqual(saved, JSON.parse(JSON.stringify(serializeDocument(richEditorDocument()))));
});

test("the parity fixture loads without validation issues", () => {
  const issues = validateDocument(hydrateDocument(structuredClone(saved), true), editorMessages);
  assert.deepEqual(issues.map(issue => `${issue.severity}: ${issue.message}`), []);
});

test("the parity fixture still covers every editor feature", () => {
  const dimensions = saved.dimensions;
  const modules = dimensions.flatMap(d => d.modules);
  const practices = modules.flatMap(m => m.practices);
  const questions = practices.flatMap(p => p.questions);
  const owners = [...dimensions, ...modules, ...practices];
  const has = (condition: boolean, feature: string) => assert.ok(condition, `missing feature: ${feature}`);

  for (const type of ["boolean", "likert", "multiple_choice", "multiple_selection", "numeric", "percentage", "open_answer"]) {
    has(questions.some(q => q.type === type), `question type ${type}`);
  }
  for (const rule of ["AVERAGE", "WEIGHTED_AVERAGE", "MINIMUM", "MAXIMUM", "SUM", "MEDIAN"]) {
    has(owners.some(o => o.aggregationRule === rule), `aggregation ${rule}`);
  }
  has(questions.some(q => q.branchingRule?.when.kind === "parent"), "single-parent dependency");
  has(questions.some(q => q.branchingRule?.when.kind === "and"), "combined dependency");
  has(questions.some(q => q.hiddenScore != null), "score while hidden");
  has(questions.some(q => q.allowNotApplicable && q.notApplicableScore != null), "not applicable answer");
  has(questions.some(q => !q.required), "optional question");
  has(questions.some(q => q.choices?.some(c => c.rawValue != null)), "multiple selection raw values");
  has(practices.some(p => p.evidenceRequirements?.some(e => e.required)), "required evidence");
  has(practices.some(p => p.evidenceRequirements?.some(e => e.questionCodes?.length)), "evidence linked to questions");
  has(owners.some(o => o.minimumCoverage > 0) && owners.some(o => o.minimumIncludedCount > 0), "completion thresholds");
  has(owners.some(o => o.childStateGatingRules?.some(r => r.effect === "withheld")), "child-state withhold rule");
  has(owners.some(o => o.conditionalGatingRules?.some(r => r.effect === "flagForReview")), "conditional flag rule");
  has(owners.some(o => o.conditionalGatingRules?.some(r => r.effect === "withheld")), "conditional withhold rule");
  has(owners.some(o => o.scoreLimits?.some(l => l.conditionalRule)), "score limit linked to a conditional rule");
  has(owners.some(o => o.scoreLimits?.some(l => l.childStateRule && l.kind === "both")), "floor and ceiling linked to a child-state rule");
  has(modules.some(m => m.visible === false), "hidden module");
  has(modules.some(m => m.prerequisiteModuleCodes?.length), "prerequisite");
  has(modules.some(m => m.coRequisiteModuleCodes?.length), "co-requisite");
  has(modules.some(m => m.mutexModuleCodes?.length), "mutually exclusive modules");
  has(modules.some(m => m.mandatoryBadge) && modules.some(m => m.reinforcesModuleCodes?.length) && modules.some(m => m.substitutesModuleCodes?.length), "informational badges");
  has(dimensions.every(d => d.mappingRules.length === saved.levels.length) && dimensions[0].mappingRules[1].minimumScore !== 0.25, "custom score-to-level thresholds");
  has(saved.levels.some(l => l.description) && saved.levels.some(l => !l.description), "levels with and without descriptions");
  has(saved.targetProfiles!.questions.length > 1 && saved.targetProfiles!.questions.some(q => q.options.some(o => o.destination.type === "question")), "profiling tree");
  has(saved.targetProfiles!.questions.some(q => q.options.some(o => o.destination.type === "none")), "profiling answer without a profile");
  has(saved.targetProfiles!.profiles.some(p => p.expectedLevel == null) && saved.targetProfiles!.profiles.some(p => p.requirements.some(r => r.elementType === "module")), "profile minimums");
  has(!saved.autoEvaluated && saved.changelogMarkdown.length > 0, "manual evaluation and release notes");
});
