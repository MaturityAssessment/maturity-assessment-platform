import { NextIntlClientProvider } from "next-intl";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import en from "../../../../messages/en.json" with { type: "json" };
import type { AssessmentResponse, MaturityModel } from "../../../../src/api/types.ts";
import { buildWorkDetail, nextStep } from "../../../../src/app/dashboard/homeWork.ts";
import { buildPracticeSteps, readAssessmentRouteContext } from "../../../../src/app/assessment/assessmentRoutes.ts";
import { hydrateQuestionResponses } from "../../../../src/app/assessment/assessmentQuestionResponses.ts";

const require = createRequire(import.meta.url);
const sourceRoot = fileURLToPath(new URL("../../../../src/", import.meta.url));
const cache = new Map<string, any>();

// Render the destination's production content, leaving out unrelated navigation and exports.
function load(path: string): any {
  const filename = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find(p => existsSync(p) && /\.(ts|tsx|mjs)$/.test(p));
  assert.ok(filename, path);
  if (cache.has(filename)) return cache.get(filename);
  const exports = {}; cache.set(filename, exports);
  const localRequire = (id: string): any => id === "@/components/navigation/UserMenu" || id === "@/components/navigation/TopNavbarWithTabs" ||
    (id === "./AssessmentResultsTab" && filename.endsWith("AssessmentDashboard.tsx"))
    ? { __esModule: true, default: () => null } : id === "./AssessmentTopBar" && filename.endsWith("AssessmentDashboard.tsx")
    ? { __esModule: true, default: () => null, AssessmentBarTab: () => null, AssessmentBarButton: () => null }
    : id === "@/components" ? { Modal: () => null }
    : id.startsWith("@/") ? load(resolve(sourceRoot, id.slice(2)))
    : id.startsWith(".") ? load(resolve(dirname(filename), id)) : require(id);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2015, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  new Function("require", "exports", outputText)(localRequire, exports);
  return exports;
}

const Dashboard = load(resolve(sourceRoot, "app/assessment/AssessmentDashboard.tsx")).default;
const Team = load(resolve(sourceRoot, "app/assessment/AssessmentTeamTab.tsx")).default;
const model = {
  id: 3, name: "Security", levels: [], dimensions: [{ id: "D1", name: "Controls", modules: [
    { id: 101, code: "M1", name: "Access", practices: [
      { id: 10, code: "P1", name: "Accounts", questions: [{ id: 1, text: "Policy?", type: "boolean", required: true }] },
    ] },
  ] }],
} as unknown as MaturityModel;
const noOp = () => {};

test("Home's completed-draft action renders submission controls at its destination", () => {
  for (const shared of [false, true]) {
    const assessment: AssessmentResponse = {
      id: 42, maturityModelId: 3, shared, status: "DRAFT", isCompleted: false, createdAt: "2026-12-01T00:00:00Z",
      overallAverage: null, overallMaturityLevel: null,
      // An administrator can submit a team's work without answering modules themselves.
      permissions: { canManage: shared, canSubmit: true, canEditResponses: !shared, canDelete: false, assignedModuleIds: [] },
      questionEvaluations: { q1: { questionId: 1, responseKey: "D1_M1_10_1", response: true, initialScore: null } },
    };
    const detail = buildWorkDetail(assessment, model, null);
    const step = nextStep({ assessment, stage: "answering" }, detail);
    assert.equal(step.kind, "submit");
    const routeContext = readAssessmentRouteContext(step.href.split("?")[1]);
    const practiceSteps = buildPracticeSteps(model);
    const teamPanel = shared ? createElement(Team, {
      assessment, model, user: { id: 7, organizationAdministrator: true }, state: { assignments: [], eligiblePeople: [], invitations: [], practices: [] },
      sharedError: null, practiceSteps, answeredPracticeKeys: new Set(practiceSteps.map(practice => practice.key)),
      practiceHref: noOp, onRefresh: noOp, onSubmit: noOp, submitting: false, beforeConvert: noOp, onConversionFinished: noOp,
    }) : undefined;
    const html = renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "en", messages: en, timeZone: "UTC", children:
      createElement(Dashboard, {
        assessment, model, practiceSteps, formData: hydrateQuestionResponses(assessment.questionEvaluations), evidenceFiles: new Map(),
        routeContext, activeTab: routeContext?.tab ?? "overview", teamPanel,
        canReview: !shared, requiredComplete: true, readOnly: shared, completed: false, changesRequested: false, isPreparingReview: false,
        error: null, saveStatus: "saved", saveError: null, respondentUpdatedResponseKeys: new Set(), tourInvitation: null,
        onStartTour: noOp, onDismissTourInvitation: noOp, onTabChange: noOp,
        onReview: noOp, onSubmitShared: noOp, onRetrySave: noOp, onInputChange: noOp, onClearAnswer: noOp, onEvidenceItemsChange: noOp,
      }),
    }));
    assert.match(html, shared ? />Submit for the team<\/button>/ : />Review and submit<\/span>/);
  }
});
