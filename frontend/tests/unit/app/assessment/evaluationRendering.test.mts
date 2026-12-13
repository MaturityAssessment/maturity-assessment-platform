import { NextIntlClientProvider } from "next-intl";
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
import type { AssessmentData, AssessmentEvidenceInputItem, AssessmentResponse, MaturityModel } from "../../../../src/api/types.ts";
import { findContinuePractice } from "../../../../src/app/assessment/assessmentDashboard.ts";
import { isPracticeRequiredComplete } from "../../../../src/app/assessment/assessmentFlowUtils.ts";
import { buildPracticeSteps } from "../../../../src/app/assessment/assessmentRoutes.ts";

const renderToStaticMarkup = (node: Parameters<typeof renderStatic>[0]) =>
  renderStatic(createElement(NextIntlClientProvider, { locale: "en", messages: en, timeZone: "UTC", children: node }));

const require = createRequire(import.meta.url);
const sourceRoot = fileURLToPath(new URL("../../../../src/", import.meta.url));
const cache = new Map<string, any>();
function load(path: string): any {
  const filename = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find(p => existsSync(p) && /\.(ts|tsx|mjs)$/.test(p));
  assert.ok(filename, path);
  if (cache.has(filename)) return cache.get(filename);
  const exports = {}; cache.set(filename, exports);
  const localRequire = (id: string): any => {
    if (id === "@/components/navigation/UserMenu" || id === "@/components/navigation/TopNavbarWithTabs" ||
      (id === "./AssessmentResultsTab" && filename.endsWith("AssessmentDashboard.tsx"))) {
      return { __esModule: true, default: () => null };
    }
    if (id === "@/components/assessment/AssessmentCampaignContext") return () => null;
    if (id === "@/components") return { AgentChatModal: () => null };
    if (id === "next/navigation") return {
      redirect: (url: string) => { throw new Error(`redirect:${url}`); },
      usePathname: () => "/assessment", useRouter: () => ({ push: () => {} }),
    };
    if (id === "next/image") return ({ src, priority, ...props }: any) => createElement("img", { ...props, src: src.src });
    if (id.endsWith(".svg")) return { src: id };
    if (id.startsWith("@/")) return load(resolve(sourceRoot, id.slice(2)));
    if (id.startsWith(".")) return load(resolve(dirname(filename), id));
    return require(id);
  };
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2015, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
  new Function("require", "exports", outputText)(localRequire, exports);
  return exports;
}
const Controls = load(resolve(sourceRoot, "app/assessment/evaluation/QuestionEvaluationControls.tsx")).default;
const Panel = load(resolve(sourceRoot, "app/assessment/evaluation/EvaluationPanel.tsx")).default;
const Step = load(resolve(sourceRoot, "app/assessment/AssessmentStep.tsx")).default;
const noOp = () => {};
const model = { id: 7, name: "Model", levels: [], dimensions: [{ id: "D", name: "Dimension", modules: [] }] };
const assessment = { id: 41, status: "PENDING_REVIEW", createdAt: "2026-01-01", overallAverage: 2, overallMaturityLevel: "2" };
const question = { responseKey: "D_M_1_1", dimensionId: "D", moduleName: "Module", practiceName: "Practice", questionId: 1, question: { id: 1, text: "Policy?", type: "boolean" }, initialScore: 1, requiresManualScore: false };
const evaluation = { editable: true, busy: false, status: "saved", evidence: [], error: null, notice: null, finalRemarks: "", progress: { total: 1, reviewed: 0, flagged: 0, missingManualScores: 0, missingNotes: 0 }, outstanding: [question], questions: [question], reviews: { D_M_1_1: { reviewerNote: "" } }, agentLoading: false, agentReport: null, canFinish: false, canSendBack: false, flush: noOp, remove: noOp, runAgent: noOp, importReport: noOp, setError: noOp, updateRemarks: noOp, transition: noOp, download: noOp, updateReview: noOp };

test("inline controls retain scoring rules across every question type", () => {
  const cases = [
    { type: "boolean", expected: /value="0">Incorrect/, extra: {} },
    { type: "likert", expected: /value="1">Point 1/, extra: { scalePointCount: 3, scaleHighPointIsMaximum: false } },
    { type: "multiple_choice", expected: /value="0.25">Training/, extra: { choices: [{ label: "Training", score: 0.25 }] } },
    { type: "multiple_selection", expected: /max="1"/, extra: {} },
    { type: "numeric", expected: /min="0"/, extra: {} },
    { type: "percentage", expected: /max="1"/, extra: {} },
    { type: "open_answer", expected: /value="3">Level 3/, extra: {} },
  ];
  for (const { type, expected, extra } of cases) {
    const html = renderToStaticMarkup(createElement(Controls, { question: { ...question, question: { ...question.question, type, ...extra }, requiresManualScore: type === "open_answer" }, review: { validationStatus: "ADJUSTED", reviewerNote: "Reason" }, scoreOptions: [{ value: 3, label: "Level 3" }], onChange: noOp }));
    assert.match(html, expected, type);
    assert.match(html, /Reviewer note/);
    assert.doesNotMatch(html, /Submitted answer/);
  }
});
test("evaluation practice renders submitted answer once and practice evidence without upload controls", () => {
  const step = { key: "practice-1", dimension: model.dimensions[0], module: { code: "M", name: "Module" }, practice: { id: 1, name: "Practice", questions: [question.question] } };
  const html = renderToStaticMarkup(createElement(Step, { readOnly: true, evaluationController: evaluation, modelName: "Model", modelMaxLevel: 5, dimensionName: "Dimension", navigationModules: [], activeModuleKey: "M", practiceSteps: [step], activePracticeKey: step.key, formData: { D_M_1_1: 1 }, evidenceFiles: new Map(), respondentUpdatedResponseKeys: new Set(), outstandingFlaggedCount: 0, assistantEnabled: false, questionTourTargetIndexes: {}, nextModuleName: null, onModuleSelect: noOp, onModuleOverview: noOp, onNextModule: null, onPracticeSelect: noOp, onInputChange: noOp, onClearAnswer: noOp, onEvidenceItemsChange: noOp, onOverview: noOp }));
  assert.equal((html.match(/Policy\?/g) || []).length, 1);
  assert.match(html, /No evidence attached/);
  assert.match(html, /Accept/);
  const questionCard = html.slice(html.indexOf("<article"), html.indexOf("</article>") + 10);
  assert.match(questionCard, /Accept/);
  assert.match(questionCard, /Add note/);
  assert.ok(questionCard.indexOf("Accept") < questionCard.indexOf("Initial automated"));
  assert.ok(questionCard.indexOf("Initial automated") < questionCard.indexOf("Add note"));
  assert.doesNotMatch(html, /type="file"/);
  const readonly = renderToStaticMarkup(createElement(Controls, { question, review: { validationStatus: "ACCEPTED", reviewerNote: "Approved" }, scoreOptions: [], onChange: noOp }));
  assert.match(readonly, /Approved/);
});
test("Evaluation panel exposes review actions only while editable, keeping remarks readable", () => {
  const active = renderToStaticMarkup(createElement(Panel, { assessment, model, evaluation, onQuestion: noOp }));
  assert.match(active, /Next question needing review/);
  assert.match(active, /Run local agent beta/);
  assert.match(active, /Finish evaluation/);
  const completed = renderToStaticMarkup(createElement(Panel, { assessment: { ...assessment, status: "COMPLETED" }, model, evaluation: { ...evaluation, editable: false, finalRemarks: "Final assessment remarks" }, onQuestion: noOp }));
  assert.match(completed, /readonly=""/);
  assert.match(completed, /Final assessment remarks/);
  assert.doesNotMatch(completed, /Run local agent beta|Finish evaluation|Request changes/);
});
test("legacy evaluator page redirects into the shared Evaluation tab", () => {
  const Page = load(resolve(sourceRoot, "app/evaluate/[id]/page.tsx")).default;
  assert.throws(() => Page({ params: { id: "41" } }), /redirect:\/curator\/assessment\?draftId=41&mode=evaluation&tab=evaluation/);
});

test("review queue prioritizes outstanding questions and explains missing requirements", () => {
  const readyQuestion = { ...question, responseKey: "ready", question: { ...question.question, text: "Completed question" } };
  const flaggedQuestion = { ...question, responseKey: "flagged", question: { ...question.question, text: "Flagged question" } };
  const scoredQuestion = { ...question, responseKey: "score", requiresManualScore: true, question: { ...question.question, text: "Open response" } };
  const html = renderToStaticMarkup(createElement(Panel, { assessment, model, onQuestion: noOp, evaluation: {
    ...evaluation,
    questions: [readyQuestion, flaggedQuestion, scoredQuestion],
    outstanding: [flaggedQuestion, scoredQuestion],
    reviews: { ready: { validationStatus: "ACCEPTED", reviewerNote: "" }, flagged: { validationStatus: "FLAGGED", reviewerNote: "" }, score: { validationStatus: "ACCEPTED", reviewerNote: "" } },
    progress: { total: 3, reviewed: 3, flagged: 1, missingManualScores: 1, missingNotes: 1 },
  } }));
  assert.doesNotMatch(html, /Completed question/);
  assert.match(html, /Flagged question/);
  assert.match(html, /Score needed/);
  assert.match(html, /Note needed/);
  assert.match(html, /aria-label="Questions reviewed" aria-valuemin="0" aria-valuemax="3" aria-valuenow="3"/);
  assert.match(html, /aria-pressed="true"[^>]*>Needs review/);
  assert.match(html, /aria-label="Search questions"/);
  assert.match(html, /aria-valuetext="3 of 3 reviewed, 1 flagged"/);
  assert.match(html, /style="width:33.33333333333333%" class="h-full bg-amber-500/);
});

test("evaluator overview counts reviewed responses and highlights dimensions needing attention", () => {
  const Overview = load(resolve(sourceRoot, "app/assessment/evaluation/EvaluatorOverview.tsx")).default;
  const readyQuestion = { ...question, responseKey: "ready" };
  const flaggedQuestion = { ...question, responseKey: "flagged" };
  const secondDimension = { id: "E", name: "Operations", modules: [] };
  const completedQuestion = { ...question, responseKey: "completed", dimensionId: "E" };
  const html = renderToStaticMarkup(createElement(Overview, { model: { ...model, dimensions: [...model.dimensions, secondDimension] }, onQuestion: noOp, evaluation: {
    ...evaluation,
    questions: [question, readyQuestion, flaggedQuestion, completedQuestion],
    outstanding: [question, flaggedQuestion],
    reviews: { D_M_1_1: { reviewerNote: "" }, ready: { validationStatus: "ACCEPTED", reviewerNote: "" }, flagged: { validationStatus: "FLAGGED", reviewerNote: "Reason" }, completed: { validationStatus: "ACCEPTED", reviewerNote: "" } },
    progress: { total: 4, reviewed: 3, flagged: 1, missingManualScores: 0, missingNotes: 0 },
  } }));
  assert.match(html, /3\/4 questions reviewed/);
  assert.match(html, /2 need review/);
  assert.match(html, /aria-label="Review Dimension"/);
  assert.match(html, /aria-label="View review for Operations"/);
  assert.match(html, /aria-label="Dimension review progress" aria-valuemin="0" aria-valuemax="3" aria-valuenow="2"/);
  assert.doesNotMatch(html, /answered|Continue Later|Ready to review/);
});

test("evaluator overview handles dimensions with no submitted responses", () => {
  const Overview = load(resolve(sourceRoot, "app/assessment/evaluation/EvaluatorOverview.tsx")).default;
  const html = renderToStaticMarkup(createElement(Overview, { model, onQuestion: noOp, evaluation: { ...evaluation, questions: [], outstanding: [], reviews: {}, progress: { ...evaluation.progress, total: 0, reviewed: 0 } } }));
  assert.match(html, /No submitted responses/);
  assert.match(html, /0\/0 questions reviewed/);
  assert.doesNotMatch(html, /NaN|Review dimension/);
});

test("feedback breadcrumbs link to assessment locations without repeating evidence controls", () => {
  const Feedback = load(resolve(sourceRoot, "app/assessment/AssessmentFeedbackReviewTab.tsx")).default;
  const step = { key: "practice-1", dimension: model.dimensions[0], module: { code: "M", name: "Module" }, practice: { id: 1, code: "P", name: "Practice", questions: [question.question] } };
  const html = renderToStaticMarkup(createElement(Feedback, { readOnly: true, practiceSteps: [step], formData: { D_M_1_1: 1 }, routeContext: { draftId: 41, tab: "evaluation" }, questionEvaluations: { D_M_1_1: { questionId: 1, responseKey: "D_M_1_1", validationStatus: "FLAGGED", reviewerNote: "Check policy" } }, respondentUpdatedResponseKeys: new Set(), onInputChange: noOp, onClearAnswer: noOp }));
  assert.match(html, /href="\/assessment\?draftId=41&amp;tab=overview#assessment-dimension-D"/);
  assert.match(html, /href="\/assessment\/D\/M\?draftId=41&amp;tab=evaluation"/);
  assert.match(html, /href="\/assessment\/D\/M\/P\?draftId=41&amp;tab=evaluation"/);
  assert.doesNotMatch(html, /Shared practice evidence|type="file"/);
  assert.match(html, /Check policy/);
});

test("evaluation navigation shows reviewed progress, flagged segment and completion state", () => {
  const Navigation = load(resolve(sourceRoot, "app/assessment/evaluation/EvaluationNavigation.tsx")).default;
  const html = renderToStaticMarkup(createElement(Navigation, { evaluation: { ...evaluation, progress: { ...evaluation.progress, total: 4, reviewed: 3, flagged: 1 }, error: "Could not save" }, onSummary: noOp, onNext: noOp }));
  assert.match(html, /aria-label="Evaluation navigation"/);
  assert.match(html, /Evaluation summary/);
  assert.match(html, /Next to review/);
  assert.match(html, /aria-valuetext="3 of 4 reviewed, 1 flagged"/);
  assert.match(html, /bg-amber-500 transition-all" style="width:25%"/);
  assert.match(html, /role="alert"[^>]*>Could not save/);
  const completed = renderToStaticMarkup(createElement(Navigation, { evaluation: { ...evaluation, outstanding: [], progress: { ...evaluation.progress, reviewed: 1 } }, onSummary: noOp, onNext: noOp }));
  assert.match(completed, /All questions ready/);
  assert.doesNotMatch(completed, /Next to review/);
});

test("respondent notes open an editor while review remains readable without link or download actions", () => {
  const Upload = load(resolve(sourceRoot, "components/assessment/EvidenceUpload.tsx")).default;
  const Review = load(resolve(sourceRoot, "app/assessment/evaluation/EvidenceReviewList.tsx")).default;
  const text = "Annual review\n\tGovernance owner";
  const note = { id: "note", practiceId: 10, type: "text", description: text, file: null, url: "" };
  const editable = renderToStaticMarkup(createElement(Upload, { practiceId: 10, items: [note], onItemsChange: noOp }));
  assert.match(editable, /Edit evidence/);
  assert.match(editable, /Reference questions/);
  assert.doesNotMatch(editable, /<textarea/);
  assert.match(editable, /Add note/);
  const Editor = load(resolve(sourceRoot, "components/assessment/EvidenceItemEditor.tsx")).default;
  const editor = renderToStaticMarkup(createElement(Editor, { initialItem: note, isNew: true, onSave: noOp, onCancel: noOp }));
  assert.match(editor, /<textarea/);
  assert.match(editor, /maxLength="10000"/);
  const readonly = renderToStaticMarkup(createElement(Upload, { practiceId: 10, items: [note], onItemsChange: noOp, readOnly: true }));
  assert.match(readonly, /Respondent note/);
  assert.ok(readonly.includes(text));
  assert.doesNotMatch(readonly, /<textarea|Download|href=/);
  const reviewed = renderToStaticMarkup(createElement(Review, { evidence: [{ id: 42, evidenceType: "TEXT", description: text }], onDownload: noOp }));
  assert.match(reviewed, /Respondent note/);
  assert.ok(reviewed.includes(text));
  assert.doesNotMatch(reviewed, /Download|href=/);
});

test("question evidence stays separate from answer locks and labels inactive references", () => {
  const QuestionEvidence = load(resolve(sourceRoot, "components/assessment/QuestionEvidence.tsx")).default;
  const References = load(resolve(sourceRoot, "components/assessment/EvidenceQuestionReferences.tsx")).EvidenceQuestionReferenceChips;
  const items = [{ id: "note", evidenceId: 7, practiceId: 10, type: "text", description: "Evidence note", file: null, url: "", referencedQuestionIds: [100] }];
  const props = { questionId: 100, practiceId: 10, items, onItemsChange: noOp };
  const editable = renderToStaticMarkup(createElement(QuestionEvidence, props));
  assert.match(editable, /Add evidence/);
  assert.match(editable, /Respondent note/);
  const readonly = renderToStaticMarkup(createElement(QuestionEvidence, { ...props, readOnly: true }));
  assert.doesNotMatch(readonly, /Add evidence/);
  assert.match(readonly, /Respondent note/);
  const inactive = renderToStaticMarkup(createElement(QuestionEvidence, { ...props, inactive: true }));
  assert.doesNotMatch(inactive, /Add evidence/);
  assert.match(inactive, /Inactive/);
  const unrelated = renderToStaticMarkup(createElement(QuestionEvidence, { ...props, questionId: 101 }));
  assert.doesNotMatch(unrelated, /Respondent note/);
  const chips = renderToStaticMarkup(createElement(References, { referencedQuestionIds: [100], questions: [{ id: 100, code: "Q1", text: "Policy recorded?" }], inactiveQuestionIds: new Set([100]) }));
  assert.match(chips, /Q1: Policy recorded\?/);
  assert.match(chips, /Inactive/);
});

test("editing references in an open editor preserves a file identity received from autosave", () => {
  const { mergeEvidenceEdit } = load(resolve(sourceRoot, "components/assessment/EvidenceItemEditor.tsx"));
  const file = new File(["Policy"], "policy.txt", { type: "text/plain" });
  const original = { id: "file", practiceId: 10, type: "file", description: "Policy", url: "", file, fileName: file.name, referencedQuestionIds: [100] };
  const current = { ...original, evidenceId: 77, file: null, downloadUrl: "/api/v1/evidence/77/download" };
  const result = mergeEvidenceEdit(current, { ...original, referencedQuestionIds: [100, 101] }, original);
  assert.equal(result.evidenceId, 77);
  assert.equal(result.file, null);
  assert.equal(result.downloadUrl, current.downloadUrl);
  assert.deepEqual(result.referencedQuestionIds, [100, 101]);
  const replacement = new File(["Revised policy"], "revised.txt", { type: "text/plain" });
  assert.equal(mergeEvidenceEdit(current, { ...original, file: replacement }, original).file, replacement);
});

const NavigationMenu = load(resolve(sourceRoot, "app/assessment/AssessmentNavigationMenu.tsx")).default;
const ModuleOverview = load(resolve(sourceRoot, "app/assessment/AssessmentModuleOverview.tsx")).default;
const completionPractice = { warningIssues: { missingRequiredAnswerCount: 0, invalidAnswerCount: 0, missingEvidenceCount: 1 }, key: "practice-1", name: "Control practice", order: 0, answeredCount: 6, totalEnabledQuestions: 6, isRequiredComplete: false, isFullyAnswered: false, outstandingFlaggedCount: 0, missingRequiredAnswerCount: 0, invalidAnswerCount: 0, missingEvidenceCount: 1 };
const completionModule = { warningIssues: completionPractice.warningIssues, key: "module-1", name: "Control module", number: 1, answeredCount: 6, totalQuestions: 6, completedPracticeCount: 0, totalPractices: 1, isRequiredComplete: false, isFullyAnswered: false, outstandingFlaggedCount: 0, missingRequiredAnswerCount: 0, invalidAnswerCount: 0, missingEvidenceCount: 1, practices: [completionPractice] };
const navigationProps = { dimensionName: "Governance", modules: [completionModule], activeModuleKey: "module-1", activePracticeKey: "practice-1", onModuleSelect: noOp, onPracticeSelect: noOp };
const navigationTree = ({ dimensionName, modules, ...props }: any) =>
  createElement(NavigationMenu, { ...props, groups: [{ key: "dimension", name: dimensionName, modules }] });

test("respondent navigation names evidence blockers when warning issues are supplied", () => {
  const html = renderToStaticMarkup(navigationTree(navigationProps));
  assert.match(html, /aria-label="Module 1, Control module, Required evidence missing"/);
  assert.match(html, /aria-label="Control practice, Current · Required evidence missing"/);
  assert.doesNotMatch(html, /Incomplete · 6\/6 answered|All questions answered|<span className=&quot;/);
  const visited = renderToStaticMarkup(navigationTree({ ...navigationProps, activePracticeKey: "next", modules: [{ ...completionModule, practices: [completionPractice, { ...completionPractice, key: "next", name: "Next practice" }] }] }));
  assert.match(visited, /aria-label="Control practice, Required evidence missing"/);
});

test("module overview keeps answer progress while explaining the evidence blocker", () => {
  const html = renderToStaticMarkup(createElement(ModuleOverview, { dimension: { name: "Governance" }, module: { name: "Control module" }, moduleNumber: 1, moduleCount: 1, navigationModules: [completionModule], activeModuleKey: "module-1", onOverview: noOp, onPracticeSelect: noOp }));
  assert.match(html, /6 of 6 answered/);
  assert.match(html, /Required evidence missing/);
  assert.match(html, /text-amber-700/);
  assert.match(html, /Continue where you left off/);
  assert.match(html, />Continue<svg/);
});

test("navigation clears evidence warnings once supplied and preserves evaluator progress", () => {
  const readyPractice = { ...completionPractice, warningIssues: undefined, missingEvidenceCount: 0, isRequiredComplete: true, isFullyAnswered: true };
  const readyModule = { ...completionModule, warningIssues: undefined, missingEvidenceCount: 0, isRequiredComplete: true, isFullyAnswered: true, practices: [readyPractice] };
  const html = renderToStaticMarkup(navigationTree({ ...navigationProps, modules: [readyModule] }));
  assert.doesNotMatch(html, /Required evidence missing/);
  assert.match(html, /All questions answered/);
  const evaluator = renderToStaticMarkup(navigationTree({ ...navigationProps, modules: [{ ...completionModule, reviewProgress: "5/6 ready", practices: [{ ...completionPractice, reviewProgress: "5/6 ready" }] }] }));
  assert.match(evaluator, /5\/6 ready/);
  assert.doesNotMatch(evaluator, /Required evidence missing/);
});

test("locked modules render grey navigation with a lock and unmet prerequisite names", () => {
  const Navigation = load(resolve(sourceRoot, "app/assessment/AssessmentNavigationMenu.tsx")).default;
  const locked = { key: "module-B", name: "Advanced", number: 2, locked: true, missingPrerequisites: ["Foundation", "Planning"], practices: [], totalPractices: 1, totalQuestions: 2, answeredCount: 0, completedPracticeCount: 0, isRequiredComplete: false, isFullyAnswered: false, outstandingFlaggedCount: 0, missingRequiredAnswerCount: 2, invalidAnswerCount: 0, missingEvidenceCount: 0 };
  const html = renderToStaticMarkup(createElement(Navigation, { groups: [{ key: "dimension", name: "Dimension", modules: [locked] }], activeModuleKey: "", activePracticeKey: null, onModuleSelect: noOp, onPracticeSelect: noOp }));
  assert.match(html, /Complete first: Foundation, Planning/);
  assert.match(html, />Locked</);
  assert.doesNotMatch(html, /aria-expanded/);
});

test("a locked module landing page explains the lock and disables its practice links", () => {
  const Overview = load(resolve(sourceRoot, "app/assessment/AssessmentModuleOverview.tsx")).default;
  const practice = { key: "practice-B", name: "Advanced practice", order: 1, answeredCount: 1, totalEnabledQuestions: 1, isRequiredComplete: true, isFullyAnswered: true, outstandingFlaggedCount: 0, missingRequiredAnswerCount: 0, invalidAnswerCount: 0, missingEvidenceCount: 0 };
  const module = { key: "module-B", name: "Advanced", number: 2, locked: true, missingPrerequisites: ["Foundation"], practices: [practice], totalPractices: 1, totalQuestions: 1, answeredCount: 1, completedPracticeCount: 1, isRequiredComplete: true, isFullyAnswered: true, outstandingFlaggedCount: 0, missingRequiredAnswerCount: 0, invalidAnswerCount: 0, missingEvidenceCount: 0 };
  const html = renderToStaticMarkup(createElement(Overview, { dimension: { name: "Dimension" }, module: { name: "Advanced" }, moduleNumber: 2, moduleCount: 2, navigationModules: [module], activeModuleKey: "module-B", onOverview: noOp, onPracticeSelect: noOp }));
  assert.match(html, /Module locked/);
  assert.match(html, /<li[^>]*>Foundation<\/li>/);
  assert.match(html, /existing answers and evidence are retained/);
  assert.doesNotMatch(html, /Start with|Continue where you left off/);
  assert.match(html, /disabled=""/);
});

test("module Relationships provides all three controls, with prerequisites restricted to earlier siblings", () => {
  const ModuleEditor = load(resolve(sourceRoot, "app/maturity-models/editor/steps/structure/ModuleEditor.tsx")).default;
  const Relationships = load(resolve(sourceRoot, "app/maturity-models/editor/steps/structure/ModuleRelationshipsField.tsx")).default;
  const { emptyModule } = load(resolve(sourceRoot, "app/maturity-models/editor/model/editorDocument.ts"));
  const modules = ["Foundation", "Current", "Later"].map((name, index) => ({ ...emptyModule(index + 1, 1, 1), name, code: `M0${index + 1}_${name.toUpperCase()}`, visible: false }));
  modules[1].prerequisiteModuleCodes = [modules[0].code];
  const dimension = { clientKey: "dimension", name: "Dimension", modules, gatingRules: [] };
  const editor = renderToStaticMarkup(createElement(ModuleEditor, { dimension, module: modules[1], onSelect: noOp, commands: {} }));
  assert.match(editor, /Relationships/);
  const html = renderToStaticMarkup(createElement(Relationships, { dimension, module: modules[1], onChange: noOp }));
  const prerequisites = html.slice(html.indexOf("Prerequisites"), html.indexOf("Co-requisites"));
  assert.match(prerequisites, /Foundation/);
  assert.doesNotMatch(prerequisites, /Later/);
  assert.match(html, /Co-requisites/);
  assert.match(html, /Mutually exclusive/);
  assert.match(html, /Both modules may be hidden/);
  assert.match(html, /Visibility paths/);
});

test("informational badges appear on the module editor page and never in assessment module views", () => {
  const Editor = load(resolve(sourceRoot, "app/maturity-models/editor/steps/structure/ModuleEditor.tsx")).default;
  const BadgeFields = load(resolve(sourceRoot, "app/maturity-models/editor/steps/structure/ModuleBadgeFields.tsx")).default;
  const { emptyModule } = load(resolve(sourceRoot, "app/maturity-models/editor/model/editorDocument.ts"));
  const modules = ["Foundation", "Current", "Alternative"].map((name, index) => ({ ...emptyModule(index + 1, 1, 1), code: `M0${index + 1}_${name}`, name, visible: index === 1 }));
  modules[1].mandatoryBadge = true;
  modules[1].reinforcesModuleCodes = [modules[0].code]; modules[1].substitutesModuleCodes = [modules[2].code];
  const dimension = { clientKey: "dimension", name: "Dimension", modules, gatingRules: [] };
  const html = renderToStaticMarkup(createElement(Editor, { dimension, module: modules[1], onSelect: noOp, commands: {} }));
  assert.match(html, /aria-label="Informational module badges"/);
  assert.match(html, />Mandatory<|>Mandatory<\/span>/);
  assert.match(html, /Reinforces Foundation/);
  assert.match(html, /Substitutes Alternative/);
  const controls = renderToStaticMarkup(createElement(BadgeFields, { dimension, module: modules[1], onChange: noOp }));
  assert.match(controls, /Informational badges/);
  assert.match(controls, /Hidden and later modules are available/);
  assert.doesNotMatch(controls, /disabled=""/);
  const assessment = renderToStaticMarkup(createElement(ModuleOverview, { modelName: "Model", dimension, module: modules[1], moduleNumber: 2, moduleCount: 3, navigationModules: [], activeModuleKey: "", onOverview: noOp, onModuleSelect: noOp, onPracticeSelect: noOp }));
  assert.doesNotMatch(assessment, /Informational module badges|Mandatory|Reinforces Foundation|Substitutes Alternative/);
});

test("named evidence requirements remain compact and visible in read-only review", () => {
  const Evidence = load(resolve(sourceRoot, "components/assessment/PracticeEvidence.tsx")).default;
  const practice = { id: 10, name: "Practice", questions: [], evidenceRequirements: [
    { code: "report", name: "Monthly incident report", instructions: "Use reporting-period end", required: true, format: "FILE_OR_URL" },
    { code: "policy", name: "Policy", instructions: "Use approval date", required: true, format: "FILE_OR_URL" },
  ] };
  const items = [{ id: "policy", evidenceId: 1, practiceId: 10, requirementCode: "policy", collectedAt: "2020-08-15",
    type: "link", description: "Approved policy", file: null, url: "https://example.com/policy" }];
  const html = renderToStaticMarkup(createElement(Evidence, { practice, items, readOnly: true, onItemsChange: noOp }));
  assert.match(html, /1 of 2 required provided/);
  assert.match(html, /Monthly incident report/);
  assert.match(html, /Missing/);
  assert.match(html, /Evidence date: Aug 15, 2020/);
  assert.match(html, /Additional supporting evidence/);
  assert.doesNotMatch(html, /type="file"|Edit evidence|Add secure link/);
  assert.equal((html.match(/<details/g) || []).length, 3);
});

test("plain undated notes omit evidence date controls and unknown-date labels", () => {
  const Editor = load(resolve(sourceRoot, "components/assessment/EvidenceItemEditor.tsx")).default;
  const Details = load(resolve(sourceRoot, "components/assessment/EvidenceItemDetails.tsx")).default;
  const note = { id: "note", practiceId: 10, type: "text", description: "Context for the team", file: null, url: "" };
  const props = { initialItem: note, questions: [], onSave: noOp, onCancel: noOp };
  for (const isNew of [true, false]) {
    const html = renderToStaticMarkup(createElement(Editor, { ...props, isNew }));
    assert.match(html, /Note text/);
    assert.doesNotMatch(html, /type="date"|Evidence date|legacy date unknown/);
  }
  const details = renderToStaticMarkup(createElement(Details, { item: note, questions: [] }));
  assert.match(details, /Context for the team/);
  assert.doesNotMatch(details, /Evidence date:|Unknown/);
  const dated = renderToStaticMarkup(createElement(Details, { item: { ...note, collectedAt: "2020-08-15" }, questions: [] }));
  assert.match(dated, /Evidence date: Aug 15, 2020/);
  const classified = renderToStaticMarkup(createElement(Editor, { ...props, isNew: true,
    initialItem: { ...note, requirementCode: "statement" }, evidenceRequirements: [
      { code: "statement", name: "Statement", instructions: "Use the statement date", required: true, format: "ANY" },
    ] }));
  assert.match(classified, /type="date"[^>]*required=""/);
});

test("lifecycle warnings appear below the chart only on overview with outdated evidence", () => {
  const Dashboard = load(resolve(sourceRoot, "app/assessment/AssessmentDashboard.tsx")).default;
  const freshness = { evaluatedOn: "2026-11-12", calculatedAt: "2026-11-12T10:00:00Z", nextRefreshAt: null,
    requiredIndicatorCount: 1, outdatedIndicatorCount: 1, unknownDateIndicatorCount: 0, missingIndicatorCount: 0, indicators: [] };
  const props = { model, practiceSteps: [], formData: {}, evidenceFiles: new Map(), activeTab: "overview", readOnly: true,
    completed: true, assessment: { ...assessment, referenceDate: "2026-11-01", currentEvidenceFreshness: freshness },
    isPreparingReview: false, canReview: false, error: null, saveStatus: "saved", saveError: null,
    changesRequested: false, respondentUpdatedResponseKeys: new Set(), tourInvitation: null,
    onStartTour: noOp, onDismissTourInvitation: noOp, onTabChange: noOp,
    onReview: noOp, onRetrySave: noOp, onInputChange: noOp, onClearAnswer: noOp, onEvidenceItemsChange: noOp };
  const render = (patch = {}) => renderToStaticMarkup(createElement(Dashboard, { ...props, ...patch }));
  const html = render();
  // What needs the respondent comes first in the side column, before the dimensions on phones.
  const needs = html.slice(html.indexOf('data-help-tour="assessment-dashboard-progress"'), html.indexOf('data-help-tour="assessment-dashboard-dimensions"'));
  assert.match(needs, /aria-label="Evidence lifecycle"/);
  assert.ok(needs.indexOf("Results are ready") < needs.indexOf('aria-label="Evidence lifecycle"'));
  assert.equal((html.match(/aria-label="Evidence lifecycle"/g) || []).length, 1);
  for (const activeTab of ["results", "review", "evaluation", "logs"]) {
    assert.doesNotMatch(render({ activeTab }), /aria-label="Evidence lifecycle"/);
  }
  for (const currentEvidenceFreshness of [undefined, { ...freshness, outdatedIndicatorCount: 0 },
    { ...freshness, outdatedIndicatorCount: 0, unknownDateIndicatorCount: 1 }]) {
    assert.doesNotMatch(render({ assessment: { ...props.assessment, currentEvidenceFreshness } }), /aria-label="Evidence lifecycle"/);
  }
  const evaluator = render({ evaluationActive: true, evaluation, onEvaluationQuestion: noOp });
  const evaluatorSidebar = evaluator.slice(evaluator.indexOf("<aside"), evaluator.indexOf("</aside>") + 8);
  assert.match(evaluatorSidebar, /aria-label="Evidence lifecycle"/);
  assert.ok(evaluatorSidebar.indexOf("Overall review progress") < evaluatorSidebar.indexOf('aria-label="Evidence lifecycle"'));
});

test("target profile card shows draft actions and inherited campaign profiles, and hides when nobody can set it", () => {
  const Dashboard = load(resolve(sourceRoot, "app/assessment/AssessmentDashboard.tsx")).default;
  const props = { model: { ...model, targetProfiles: {} }, practiceSteps: [], formData: {}, evidenceFiles: new Map(), activeTab: "overview",
    completed: false, assessment: { ...assessment, status: "DRAFT" }, onEditProfiling: noOp,
    isPreparingReview: false, canReview: false, error: null, saveStatus: "saved", saveError: null,
    changesRequested: false, respondentUpdatedResponseKeys: new Set(), tourInvitation: null,
    onStartTour: noOp, onDismissTourInvitation: noOp, onTabChange: noOp,
    onReview: noOp, onRetrySave: noOp, onInputChange: noOp, onClearAnswer: noOp, onEvidenceItemsChange: noOp };
  const render = (patch = {}) => renderToStaticMarkup(createElement(Dashboard, { ...props, ...patch }));
  const html = render();
  const details = html.slice(html.indexOf('data-help-tour="assessment-dashboard-dimensions"'));
  assert.match(details, /Target profile/);
  assert.match(details, /Optional · not set/);
  assert.match(details, /Set target/);
  assert.match(html, /Progress/);
  const profiling = { answers: { size: "small" }, complete: true, profileId: "small", profileName: "Small organization" };
  assert.match(render({ assessment: { ...props.assessment, profiling } }), /Small organization/);
  assert.match(render({ assessment: { ...props.assessment, profiling } }), />Edit</);
  assert.match(render({ assessment: { ...props.assessment, profiling: { ...profiling, complete: false } } }), /Continue setup/);
  assert.match(render({ assessment: { ...props.assessment, profiling: { ...profiling, profileId: null, profileName: null } } }), /No target profile applies/);
  assert.doesNotMatch(render({ onEditProfiling: undefined, assessment: { ...props.assessment, profiling } }), />Edit</);
  assert.doesNotMatch(render({ onEditProfiling: undefined }), /Target profile/);
  assert.doesNotMatch(render({ model }), /Target profile/);
  assert.match(render({ routeContext: { campaignId: "invitation" } }), /Target profile/);
  assert.match(render({ model, onEditProfiling: undefined, assessment: { ...props.assessment, campaignId: 12, profiling } }), /Small organization/);
});

const returnedModel: MaturityModel = {
  id: 1, name: "Security", description: "", isActive: true,
  dimensions: [{ id: "D1", name: "Controls", description: "", modules: [
    { id: 7, code: "M1", name: "Access", practices: [
      { id: 10, code: "P1", name: "Policy", requiresEvidence: true,
        questions: [{ id: 100, type: "numeric", text: "Policy coverage?", weight: 1, help: "", required: true, rangeMin: 0, rangeMax: 10 }] },
    ] },
  ] }],
};
const returnedSteps = buildPracticeSteps(returnedModel);
const returnedEvidence = new Map<string, AssessmentEvidenceInputItem[]>([["practice_10_evidence", [
  { id: "policy", practiceId: 10, type: "link", description: "Policy", file: null, url: "https://example.com/policy" },
]]]);

function renderReturnedAssessment(shared: boolean, formData: AssessmentData, evidenceFiles: Map<string, AssessmentEvidenceInputItem[]>,
  { canSubmit = true, outstanding = false } = {}) {
  const Dashboard = load(resolve(sourceRoot, "app/assessment/AssessmentDashboard.tsx")).default;
  const questionEvaluations: AssessmentResponse["questionEvaluations"] = {
    D1_M1_10_100: { responseKey: "D1_M1_10_100", questionId: 100, validationStatus: "FLAGGED", respondentUpdated: !outstanding },
  };
  const updated = new Set<string>();
  const requiredComplete = returnedSteps.every(step => isPracticeRequiredComplete(step, formData, evidenceFiles));
  const continueStep = findContinuePractice(returnedSteps, {
    formData, evidenceByField: evidenceFiles, questionEvaluations, changesRequested: true,
  });
  return renderToStaticMarkup(createElement(Dashboard, {
    model: returnedModel, practiceSteps: returnedSteps, formData, evidenceFiles,
    assessment: { id: 42, shared, status: "CHANGES_REQUESTED", isCompleted: false,
      permissions: { canManage: shared, canSubmit, canEditResponses: true, assignedModuleIds: [7] } },
    activeTab: "overview", completed: false, changesRequested: true, isPreparingReview: false,
    canReview: !shared && canSubmit && requiredComplete && !outstanding, requiredComplete, continueStep,
    error: null, saveStatus: "saved", saveError: null, questionEvaluations,
    respondentUpdatedResponseKeys: updated, warningPracticeKeys: new Set(), tourInvitation: null,
    onStartTour: noOp, onDismissTourInvitation: noOp, onTabChange: noOp, onReview: noOp, onSubmitShared: noOp,
    onRetrySave: noOp, onInputChange: noOp, onClearAnswer: noOp, onEvidenceItemsChange: noOp,
  }));
}

test("addressed corrections still show required blockers and Continue, including after reloading the assessment", () => {
  const cases: { formData: AssessmentData; evidence: Map<string, AssessmentEvidenceInputItem[]>; warning: RegExp }[] = [
    { formData: {}, evidence: returnedEvidence, warning: /1 required answer missing/ },
    { formData: { D1_M1_10_100: 5 }, evidence: new Map(), warning: /Required evidence missing/ },
    { formData: { D1_M1_10_100: 11 }, evidence: returnedEvidence, warning: /1 answer needs correction/ },
  ];
  for (const shared of [false, true]) for (const scenario of cases) {
    const html = renderReturnedAssessment(shared, scenario.formData, scenario.evidence);
    assert.match(html, /1 of 1 changed/);
    assert.match(html, scenario.warning);
    assert.match(html, /aria-label="Next up"/);
    assert.match(html, /href="\/assessment\/D1\/M1\/P1"/);
    assert.doesNotMatch(html, />Review updates<|>Review and resubmit</);
  }
});

test("resubmission requires complete responses, addressed reviewer requests and submission permission", () => {
  for (const shared of [false, true]) {
    const html = renderReturnedAssessment(shared, { D1_M1_10_100: 5 }, returnedEvidence);
    assert.match(html, />Review and resubmit</);
    assert.doesNotMatch(html, /aria-label="Next up"/);
    for (const options of [{ canSubmit: false }, { outstanding: true }]) {
      assert.doesNotMatch(renderReturnedAssessment(shared, { D1_M1_10_100: 5 }, returnedEvidence, options),
        />Review updates<|>Review and resubmit</);
    }
  }
});

test("the assessment header exposes saving and retry controls at every viewport size", () => {
  const Dashboard = load(resolve(sourceRoot, "app/assessment/AssessmentDashboard.tsx")).default;
  for (const saveStatus of ["saving", "error"]) {
    const html = renderToStaticMarkup(createElement(Dashboard, {
      model, practiceSteps: [], formData: {}, evidenceFiles: new Map(), activeTab: "overview",
      assessment: { ...assessment, status: "DRAFT" }, completed: false, changesRequested: false,
      isPreparingReview: false, canReview: false, error: null, saveStatus, saveError: "Offline",
      respondentUpdatedResponseKeys: new Set(), tourInvitation: null,
      onStartTour: noOp, onDismissTourInvitation: noOp, onTabChange: noOp, onReview: noOp,
      onRetrySave: noOp, onInputChange: noOp, onClearAnswer: noOp, onEvidenceItemsChange: noOp,
    }));
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    const indicator = header.match(new RegExp(`<div[^>]*role="${saveStatus === "error" ? "alert" : "status"}"[^>]*>`))?.[0];
    assert.ok(indicator, "the production header renders the save indicator");
    assert.doesNotMatch(indicator, /\bhidden\b/);
    if (saveStatus === "error") {
      assert.match(header, /Changes not saved/);
      assert.match(header, />\s*Retry\s*<\/button>/);
    }
  }
});

test("fresh module and upcoming practices show neutral progress instead of missing answers", () => {
  const fresh = { ...completionPractice, warningIssues: undefined, answeredCount: 0, missingRequiredAnswerCount: 3, missingEvidenceCount: 0 };
  const started = { ...fresh, key: "started", answeredCount: 1 };
  const module = { ...completionModule, warningIssues: undefined, answeredCount: 1, missingRequiredAnswerCount: 5, practices: [fresh, started] };
  const props = { dimension: { name: "Governance" }, module: { name: "Control module" }, moduleNumber: 1, moduleCount: 1, navigationModules: [module], activeModuleKey: "module-1", onOverview: noOp, onPracticeSelect: noOp };
  const overview = renderToStaticMarkup(createElement(ModuleOverview, props));
  assert.doesNotMatch(overview, /required answers? missing|Required evidence missing/);
  assert.match(overview, /6 questions/);
  const navigation = renderToStaticMarkup(navigationTree({ ...navigationProps, modules: [module], activePracticeKey: "started" }));
  assert.doesNotMatch(navigation, /required answers? missing|Incomplete ·|Required evidence missing/);
  assert.match(navigation, /Current · 1\/6 answered/);
  const warnings = { missingRequiredAnswerCount: 3, invalidAnswerCount: 0, missingEvidenceCount: 0 };
  const departed = { ...fresh, warningIssues: warnings };
  const afterLeaving = renderToStaticMarkup(createElement(ModuleOverview, { ...props, navigationModules: [{ ...module, warningIssues: warnings, practices: [departed, started] }] }));
  assert.match(afterLeaving, /3 required answers missing/);
});

test("reviewing N/A shows its normalized score and uses normalized adjustments for any question type", () => {
  for (const type of ["boolean", "likert", "multiple_choice", "multiple_selection", "numeric", "percentage", "open_answer"]) {
    const row = { ...question, question: { ...question.question, type, allowNotApplicable: true, notApplicableScore: 0.65 },
      responseValue: { notApplicable: true }, initialScore: 0.65, requiresManualScore: false };
    const accepted = renderToStaticMarkup(createElement(Controls, { question: row,
      review: { validationStatus: "ACCEPTED", reviewerNote: "" }, scoreOptions: [], onChange: noOp }));
    assert.match(accepted, /Initial N\/A score: 0.65/);
    assert.doesNotMatch(accepted, /Incorrect|Manual score/);
    const adjusted = renderToStaticMarkup(createElement(Controls, { question: row,
      review: { validationStatus: "ADJUSTED", manualScore: 0.5, reviewerNote: "Reason" }, scoreOptions: [], onChange: noOp }));
    assert.match(adjusted, /Manual normalized score/);
    assert.match(adjusted, /min="0" max="1"/);
  }
});

test("completion results show measured percentages and the withheld state", () => {
  const Completion = load(resolve(sourceRoot, "app/assessment/AssessmentCompletionResults.tsx")).default;
  const html = renderToStaticMarkup(createElement(Completion, { elements: [{ elementType: "practice", name: "Policy", state: "withheld", dimensionId: "D", moduleCode: "M", practiceCode: "P", normalizedScore: null, includedCount: 50, coverage: 25 }] }));
  assert.match(html, /Withheld/);
  assert.match(html, /50\.0%/);
  assert.match(html, /25\.0%/);
  assert.doesNotMatch(html, /Level 1|0\.0 \/ 5/);
});

test("gating controls use percentage thresholds and retain inactive coverage for other methods", () => {
  const Gating = load(resolve(sourceRoot, "app/maturity-models/editor/components/GatingRuleField.tsx")).default;
  const html = renderToStaticMarkup(createElement(Gating, { idPrefix: "practice", aggregationRule: "MINIMUM", isPractice: true, minimumCoverage: 80, minimumIncludedCount: 60, onChange: noOp }));
  assert.match(html, /Completion thresholds/);
  assert.match(html, /Minimum included count \(%\)/);
  assert.match(html, /aria-label="Custom gating rules"/);
  assert.match(html, /id="practice-minimum-coverage"[^>]*disabled=""[^>]*value="80"/);
  assert.doesNotMatch(html, /Edit Completion requirements/);
  assert.doesNotMatch(html, /Add rule|Set score to|specific child/);
});

test("child-state gating controls use the direct child type and show flagged results", () => {
  const Gating = load(resolve(sourceRoot, "app/maturity-models/editor/components/GatingRuleField.tsx")).default;
  const html = renderToStaticMarkup(createElement(Gating, { idPrefix: "module", aggregationRule: "AVERAGE", isPractice: false,
    childType: "practice", minimumCoverage: 0, minimumIncludedCount: 0,
    childStateGatingRules: [{ quantifier: "any", state: "withheld", effect: "flagForReview" }], onChange: noOp }));
  assert.match(html, /Child-state rule 1/); assert.match(html, /At least one practice must match: state is Withheld/);
  assert.match(html, /Flag for review/); assert.doesNotMatch(html, /<select/);
  const Completion = load(resolve(sourceRoot, "app/assessment/AssessmentCompletionResults.tsx")).default;
  const result = renderToStaticMarkup(createElement(Completion, { elements: [{ elementType: "module", name: "Module", state: "flagForReview", includedCount: 75, coverage: 75 }] }));
  assert.match(result, /Flag for review/); assert.match(result, /75\.0%/);
});

test("conditional creation controls expose full references and distinguish selection conditions from same-child comparisons", () => {
  const Conditional = load(resolve(sourceRoot, "app/maturity-models/editor/components/ConditionalGatingField.tsx")).default;
  const html = renderToStaticMarkup(createElement(Conditional, { childType: "practice", childOptions: [{ code: "D1.M1.P1", name: "First" }, { code: "D1.M1.P2", name: "Second" }], value: [{ version: 1, effect: "flagForReview", when: { kind: "and", conditions: [{ kind: "children", quantifier: "any", selection: { codes: ["D1.M1.P1"] }, where: { kind: "and", conditions: [{ kind: "comparison", field: "score", operator: "==", right: { kind: "field", code: "D1.M1.P2", field: "score" } }] } }] } }], onChange: noOp }));
  assert.match(html, /D1\.M1\.P1/); assert.match(html, /D1\.M1\.P2/);
  assert.match(html, /Score is equal to/); assert.match(html, /Add condition lane/);
  assert.match(html, /Edit condition 1: What must be true/);
});

test("agent import rejects invalid reports with stable issues and preserves authored report data", () => {
  const { parseAgentReport } = load(resolve(sourceRoot, "app/assessment/evaluation/AgentReportPanel.tsx"));
  const valid = { assessmentId: 41, summary: "Authored summary", warnings: [{ severity: "high", message: "Authored warning", recommendation: "Authored recommendation" }], inconsistencies: [{ area: "Authored area", observation: "Authored observation" }], nextSteps: ["Authored next step"] };
  for (const [raw, key, values] of [
    [null, "agentObject", undefined], [{ ...valid, assessmentId: "invalid" }, "agentAssessmentId", undefined],
    [{ ...valid, assessmentId: 42 }, "agentAssessmentMismatch", { reportId: 42, assessmentId: 41 }],
    [{ ...valid, summary: "" }, "agentSummary", undefined],
    [{ ...valid, warnings: [null] }, "agentWarningObject", { index: 1 }],
    [{ ...valid, warnings: [{ severity: "unknown" }] }, "agentWarningSeverity", { index: 1 }],
    [{ ...valid, warnings: [{}] }, "agentWarningMessage", { index: 1 }],
    [{ ...valid, inconsistencies: [null] }, "agentInconsistencyObject", { index: 1 }],
    [{ ...valid, inconsistencies: [{}] }, "agentInconsistencyFields", { index: 1 }],
  ]) {
    assert.throws(() => parseAgentReport(raw, 41), (error: any) => {
      assert.deepEqual(error.issue, { key, ...(values ? { values } : {}) }); return true;
    });
  }
  const report = parseAgentReport(valid, 41);
  assert.equal(report.summary, valid.summary);
  assert.deepEqual(report.warnings, valid.warnings.map(w => ({ ...w, questionId: undefined, responseKey: undefined })));
  assert.deepEqual(report.nextSteps, valid.nextSteps);
});
