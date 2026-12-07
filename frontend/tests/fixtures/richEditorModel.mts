/**
 * A model that uses every feature the maturity model editor can save.
 * Browser parity tests load `richEditorModel.json`; regenerate it after changing this file:
 *   node --no-warnings --experimental-strip-types tests/fixtures/richEditorModel.mts > tests/fixtures/richEditorModel.json
 */
import type { MaturityModelEditorDocument, ModelEditorPractice, ModelEditorQuestion } from "../../src/api/types.ts";
import { createEmptyDocument, emptyModule, emptyPractice, emptyQuestion, serializeDocument } from "../../src/app/maturity-models/editor/model/editorDocument.ts";
import { gatingChildren } from "../../src/app/maturity-models/editor/model/conditionalGating.ts";

let keyCount = 0;
const key = () => `fixture-${++keyCount}`;

function question(code: string, text: string, fields: Partial<ModelEditorQuestion>): ModelEditorQuestion {
  return { ...emptyQuestion(1), clientKey: key(), code, text, help: `How to answer ${code}.`, required: true, ...fields };
}

function practice(code: string, name: string, fields: Partial<ModelEditorPractice>, questions: ModelEditorQuestion[]): ModelEditorPractice {
  return { ...emptyPractice(1, 1), clientKey: key(), code, name, description: `${name} description.`, ...fields, questions };
}

export function richEditorDocument(): MaturityModelEditorDocument {
  const document = createEmptyDocument();
  document.name = "Parity fixture model";
  document.description = "Uses every feature of the maturity model editor.";
  document.changelogMarkdown = "## Version notes\n\n- Every editor feature in one model.";
  document.autoEvaluated = false;
  document.domainId = 1;
  document.aggregationRule = "WEIGHTED_AVERAGE";
  document.levels = [
    { number: 1, name: "Initial", description: "Ad hoc." },
    { number: 2, name: "Managed", description: "Planned and tracked." },
    { number: 3, name: "Defined", description: null },
    { number: 4, name: "Optimised", description: "Measured and improved." },
  ];

  const allTypes = practice("P1", "All question types", {
    aggregationRule: "WEIGHTED_AVERAGE", weight: 3, minimumCoverage: 75, minimumIncludedCount: 50,
    evidenceRequirements: [
      { code: "EV1", name: "Signed policy", instructions: "Upload the signed policy.", required: true, format: "FILE", frequency: "yearly", maxAgeDays: 365, questionCodes: null },
      { code: "EV2", name: "Publication link", instructions: "Link to the published page.", required: false, format: "URL", frequency: "adhoc", maxAgeDays: null, questionCodes: ["Q3"] },
    ],
  }, [
    question("Q1", "Is there a policy?", { type: "boolean", booleanCorrectAnswer: true, weight: 2 }),
    question("Q2", "How mature is the policy?", { type: "likert", scalePointCount: 7, scaleMinLabel: "None", scaleMaxLabel: "Full", scaleHighPointIsMaximum: true, weight: 1,
      branchingRule: { version: 1, when: { kind: "parent", code: "Q1", predicate: { kind: "in", values: [true] } } }, hiddenScore: 0 }),
    question("Q3", "Which option fits best?", { type: "multiple_choice", allowNotApplicable: true, notApplicableScore: 0.5, weight: 1,
      choices: [{ id: "q3-a", label: "Not started", score: 0 }, { id: "q3-b", label: "In progress", score: 0.5 }, { id: "q3-c", label: "Done", score: 1 }] }),
    question("Q4", "Which practices are in place?", { type: "multiple_selection", required: false, weight: 0,
      choices: [{ id: "q4-a", label: "Training", score: 0, rawValue: 2 }, { id: "q4-b", label: "Audit", score: 0, rawValue: 3 }, { id: "q4-c", label: "None of the above", score: 0, rawValue: 0 }],
      branchingRule: { version: 1, when: { kind: "and", conditions: [
        { kind: "parent", code: "Q3", predicate: { kind: "in", values: ["q3-b", "q3-c"] } },
        { kind: "parent", code: "Q1", predicate: { kind: "answered" } },
      ] } } }),
    question("Q5", "How many staff were trained?", { type: "numeric", rangeMin: 0, rangeMax: 50, rangeHighValueIsMaximum: true, weight: 1 }),
    question("Q6", "What share of records is classified?", { type: "percentage", rangeMin: 0, rangeMax: 100, rangeHighValueIsMaximum: false, weight: 1 }),
    question("Q7", "Describe the review process.", { type: "open_answer", required: false, weight: 1 }),
  ]);
  const minimum = practice("P2", "Minimum practice", { aggregationRule: "MINIMUM" }, [
    question("Q1", "First check?", { type: "boolean", booleanCorrectAnswer: false }),
    question("Q2", "Second check?", { type: "likert", scalePointCount: 4, scaleMinLabel: "Low", scaleMaxLabel: "High", scaleHighPointIsMaximum: false }),
  ]);
  const maximum = practice("P1", "Maximum practice", { aggregationRule: "MAXIMUM", description: "" }, [
    question("Q1", "Any evidence?", { type: "boolean" }),
  ]);
  const median = practice("P1", "Median practice", { aggregationRule: "MEDIAN" }, [
    question("Q1", "Coverage?", { type: "percentage" }),
    question("Q2", "Count?", { type: "numeric", rangeMin: 1, rangeMax: 10 }),
    question("Q3", "Agreement?", { type: "likert" }),
  ]);
  const sum = practice("P1", "Sum practice", { aggregationRule: "SUM" }, [question("Q1", "Done?", { type: "boolean" })]);
  const average = practice("P1", "Average practice", { aggregationRule: "AVERAGE" }, [question("Q1", "Done?", { type: "boolean" })]);

  const module = (code: string, name: string, fields: Record<string, unknown>, practices: ModelEditorPractice[]) =>
    ({ ...emptyModule(1, 1, 1), clientKey: key(), code, name, description: `${name} description.`, ...fields, practices });

  const governance = document.dimensions[0];
  Object.assign(governance, {
    clientKey: key(), code: "D1", name: "Governance", description: "Direction and control.", weight: 2,
    aggregationRule: "WEIGHTED_AVERAGE", minimumCoverage: 50, minimumIncludedCount: 25,
    mappingRules: [{ levelNumber: 1, minimumScore: 0 }, { levelNumber: 2, minimumScore: 0.3 }, { levelNumber: 3, minimumScore: 0.55 }, { levelNumber: 4, minimumScore: 0.85 }],
    modules: [
      module("M1", "Policy", { aggregationRule: "WEIGHTED_AVERAGE", weight: 2, mandatoryBadge: true, minimumCoverage: 40 }, [allTypes, minimum]),
      module("M2", "Planning", { aggregationRule: "AVERAGE", prerequisiteModuleCodes: ["M1"], coRequisiteModuleCodes: ["M3"], reinforcesModuleCodes: ["M1"] }, [maximum]),
      module("M3", "Resources", { aggregationRule: "MEDIAN", coRequisiteModuleCodes: ["M2"], mutexModuleCodes: ["M4"], substitutesModuleCodes: ["M4"] }, [median]),
      module("M4", "Outsourced resources", { aggregationRule: "SUM", visible: false, mutexModuleCodes: ["M3"] }, [sum]),
    ],
  });
  const operations = {
    ...structuredClone(governance), clientKey: key(), code: "D2", name: "Operations", description: "", weight: 1,
    aggregationRule: "MEDIAN" as const, minimumCoverage: 0, minimumIncludedCount: 0,
    mappingRules: [{ levelNumber: 1, minimumScore: 0 }, { levelNumber: 2, minimumScore: 0.2 }, { levelNumber: 3, minimumScore: 0.5 }, { levelNumber: 4, minimumScore: 0.7 }],
    childStateGatingRules: [], conditionalGatingRules: [], scoreLimits: [],
    modules: [module("M1", "Daily work", { aggregationRule: "MINIMUM" }, [average])],
  };
  document.dimensions.push(operations);

  // Gating rules reference children by their full path, so add them once the structure exists.
  const p1 = governance.modules[0].practices[0];
  const questions = gatingChildren(document, p1.clientKey);
  const flag = { version: 1 as const, effect: "flagForReview" as const, when: { kind: "and" as const, conditions: [
    { kind: "children" as const, quantifier: "any" as const, selection: { codes: [questions[0].code] },
      where: { kind: "and" as const, conditions: [{ kind: "comparison" as const, field: "score" as const, operator: ">=" as const, right: { kind: "literal" as const, value: 0.75 } }] } },
    { kind: "children" as const, quantifier: "every" as const, selection: { codes: [questions[2].code] },
      where: { kind: "and" as const, conditions: [{ kind: "comparison" as const, field: "score" as const, operator: "<" as const, right: { kind: "literal" as const, value: 0.33 } }] } },
  ] } };
  p1.conditionalGatingRules = [flag];
  p1.scoreLimits = [{ kind: "ceiling", value: 0.5, upperValue: null, childStateRule: null, conditionalRule: structuredClone(flag) }];

  const m1 = governance.modules[0];
  const childFlag = { quantifier: "any" as const, state: "withheld" as const, effect: "flagForReview" as const };
  m1.childStateGatingRules = [childFlag, { quantifier: "every", state: "withheld", effect: "withheld" }];
  m1.scoreLimits = [{ kind: "both", value: 0.2, upperValue: 0.8, childStateRule: { ...childFlag }, conditionalRule: null }];

  const modules = gatingChildren(document, governance.clientKey);
  governance.conditionalGatingRules = [{ version: 1, effect: "withheld", name: "Weak policy", description: "Policy must score.", when: { kind: "and", conditions: [
    { kind: "children", quantifier: "any", selection: { codes: [modules[0].code] },
      where: { kind: "and", conditions: [{ kind: "comparison", field: "score", operator: "<", right: { kind: "literal", value: 0.25 } }] } },
  ] } }];
  governance.childStateGatingRules = [{ quantifier: "no", state: "computed", effect: "withheld" }];

  document.targetProfiles = {
    version: 1, rootQuestionId: "pq1",
    questions: [
      { id: "pq1", text: "How large is the organisation?", options: [
        { id: "pq1-a", label: "Small", destination: { type: "question", id: "pq2" } },
        { id: "pq1-b", label: "Large", destination: { type: "profile", id: "large" } },
      ] },
      { id: "pq2", text: "Does it share services?", options: [
        { id: "pq2-a", label: "Yes", destination: { type: "profile", id: "shared" } },
        { id: "pq2-b", label: "No", destination: { type: "none", id: null } },
      ] },
    ],
    profiles: [
      { id: "shared", name: "Small, shared services", description: "Shares services.", expectedLevel: 2,
        requirements: [{ elementType: "dimension", dimensionCode: "D1", moduleCode: null, minimumScore: 0.4 }] },
      { id: "large", name: "Large organisation", description: null, expectedLevel: null,
        requirements: [{ elementType: "module", dimensionCode: "D1", moduleCode: "M1", minimumScore: 0.6 }, { elementType: "dimension", dimensionCode: "D2", moduleCode: null, minimumScore: 0.5 }] },
    ],
  };
  return document;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.stdout.write(`${JSON.stringify(serializeDocument(richEditorDocument()), null, 2)}\n`);
}
