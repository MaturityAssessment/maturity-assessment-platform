import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { MaturityModel } from "../../src/api/types";
import { test, expect, type AssessmentApp } from "./assessment.fixture";

const referenceDirectory = resolve("../docs/scoring-correctness/reference");
const input = JSON.parse(readFileSync(resolve(referenceDirectory, "model-894-assessments-560-562.json"), "utf8"));
const expected = JSON.parse(readFileSync(resolve(referenceDirectory, "model-894-expected.json"), "utf8"));

/** Original sanitized answers and independently corrected snapshots; all API traffic is intercepted. */
function useReference(app: AssessmentApp, assessmentId: number) {
  const original = input.assessments.find((a: any) => a.id === assessmentId);
  const reference = expected.assessments.find((a: any) => a.assessmentId === assessmentId);
  app.model = {
    ...structuredClone(input.model), id: 3, name: "cyberDEMO", isActive: true, description: "Smoke-test model", version: 1,
    levels: input.model.levels.map((l: any) => ({ number: l.levelNumber, name: l.name })),
    dimensions: input.model.dimensions.map((d: any) => ({ ...d, id: d.code, modules: d.modules.map((m: any) => ({
      ...m, practices: m.practices.map((p: any) => ({ ...p, questions: p.questions.map((q: any) => ({ ...q, choices: JSON.parse(q.choiceOptions) })) })),
    })) })),
  } as MaturityModel;
  const global = reference.elements.find((e: any) => e.type === "global");
  app.assessment = {
    ...app.assessment, status: "COMPLETED", isCompleted: true, maturityModelVersion: 1,
    overallAverage: Math.round(global.displayExact.value * 10) / 10, overallNormalizedScore: global.score.value,
    overallMaturityLevelNumber: global.levelNumber, overallMaturityLevel: app.model.levels!.find(l => l.number === global.levelNumber)!.name,
    scoreState: "computed", evaluatorInsight: null,
    questionEvaluations: Object.fromEntries(original.responses.map((r: any) => [r.responseKey, r])),
    dimensionResults: reference.elements.filter((e: any) => e.type === "dimension").map((e: any) => ({
      dimensionId: e.code, dimensionName: app.model.dimensions.find(d => d.id === e.code)!.name,
      averageScore: Math.round(e.displayExact.value * 10) / 10, normalizedScore: e.score.value,
      maturityLevel: app.model.levels!.find(l => l.number === e.levelNumber)!.name, totalScore: 0,
      totalQuestions: app.model.dimensions.find(d => d.id === e.code)!.modules.reduce((n, m) => n + m.practices.reduce((total, p) => total + p.questions.length, 0), 0),
      scoreState: e.state,
    })),
    elementResults: reference.elements.map((e: any) => ({
      elementType: e.type, name: e.code, dimensionId: e.type === "global" ? null : e.code.split(".")[0],
      moduleCode: null, practiceCode: null, questionCode: null, state: e.state,
      normalizedScore: e.score.value, exactScore: e.score.exact.includes("/") ? e.score.exact : `${e.score.exact}/1`,
      includedCount: e.includedCount, coverage: e.coverage,
      responseKey: e.type === "question" ? original.responses.find((r: any) => r.questionId === e.questionId).responseKey : null,
    })),
  };
}

for (const locale of ["en", "pt-PT"]) for (const id of [560, 561, 562]) {
  test(`automatic smoke assessment ${id} shows calculated results and factual minima (${locale})`, async ({ page, context, baseURL, assessmentApp: app }, testInfo) => {
    useReference(app, id);
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.goto("assessment?draftId=41&tab=results");
    const results = page.getByRole("tabpanel", { name: locale === "en" ? "Results" : "Resultados", exact: true });
    await expect(results.getByText(locale === "en" ? "Assessment results" : "Resultados da avaliação", { exact: true })).toBeVisible();
    await expect(results.getByText(locale === "en" ? "15 scored" : "15 pontuados", { exact: true })).toBeVisible();
    await expect(results.getByRole("heading", { name: /Evaluator recommendations|Recomendações do revisor|Notes on evaluated items|Notas sobre os itens revistos/ })).toHaveCount(0);
    await expect(results.getByText(/did not add|não acrescentou|Final evaluation|Revisão final|Not reviewed/)).toHaveCount(0);
    const label = locale === "en" ? id === 562 ? "Lowest scoring dimensions" : "Lowest scoring dimension"
      : id === 562 ? "Dimensões com menor pontuação" : "Dimensão com menor pontuação";
    const summary = results.getByRole("article").filter({ has: page.getByText(label, { exact: true }) });
    const lowest = id === 560 ? ["Protection"] : id === 561 ? ["Response and recovery"] : ["Governance and risk", "Response and recovery"];
    for (const name of lowest) await expect(summary.getByRole("heading")).toContainText(name);
    if (id === 561) await expect(summary.getByRole("heading")).not.toContainText("Protection");
    const details = results.getByRole("region", { name: locale === "en" ? "Calculation details" : "Detalhes do cálculo", exact: true });
    await expect(details.locator("details")).not.toHaveAttribute("open");
    await expect(details.getByRole("table")).not.toBeVisible();
    await details.locator("summary").click();
    await expect(details.getByRole("table")).toBeVisible();
    await expect(details.getByText(locale === "en" ? /not maturity or evidence quality/ : /não a maturidade nem a qualidade da evidência/)).toBeVisible();
    await details.locator("summary").click();
    await page.screenshot({ path: testInfo.outputPath(`automatic-${id}-${locale}.png`), fullPage: true });
    expect(app.saves).toHaveLength(0);
    expect(app.submissionAttempts).toHaveLength(0);
  });
}

for (const autoEvaluated of [true, false]) for (const content of ["empty", "remarks", "notes", "both"]) {
  test(`recorded assessor content is shown independently (${autoEvaluated ? "automatic history" : "manual"}, ${content})`, async ({ page, assessmentApp: app }) => {
    const remarks = content === "remarks" || content === "both";
    const notes = content === "notes" || content === "both";
    app.model.autoEvaluated = autoEvaluated;
    app.assessment = { ...app.assessment, status: "COMPLETED", isCompleted: true,
      overallAverage: 1.5, overallMaturityLevel: "Managed", evaluatorInsight: remarks ? "Recorded assessor conclusions" : "  ",
      questionEvaluations: { D1_M1_10_100: { responseKey: "D1_M1_10_100", questionId: 100, response: 1,
        initialScore: 1, reviewerNote: notes ? "Recorded question note" : "" } },
    };
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto("assessment?draftId=41&tab=results");
    await expect(page.getByRole("heading", { name: "Managed", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Evaluator recommendations", exact: true })).toHaveCount(remarks ? 1 : 0);
    await expect(page.getByRole("heading", { name: "Notes on evaluated items", exact: true })).toHaveCount(notes ? 1 : 0);
    await expect(page.getByText("Recorded assessor conclusions", { exact: true })).toHaveCount(remarks ? 1 : 0);
    await expect(page.getByText("Recorded question note", { exact: true })).toHaveCount(notes ? 1 : 0);
    await expect(page.getByText(/did not add|No item-specific notes|unavailable feedback/)).toHaveCount(0);
  });
}

test("withheld results and question calculation flags stay visible outside collapsed details", async ({ page, assessmentApp: app }) => {
  useReference(app, 561);
  app.assessment.elementResults![0].state = "flagForReview";
  const dimension = app.assessment.elementResults!.find(e => e.elementType === "dimension")!;
  dimension.state = "withheld"; dimension.normalizedScore = null;
  await page.goto("assessment?draftId=41&tab=results");
  const notices = page.getByRole("list", { name: "Calculation notices", exact: true });
  await expect(notices.getByText(/Flag for review/)).toBeVisible();
  await expect(notices.getByText(/Withheld/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Calculation details", exact: true }).locator("details")).not.toHaveAttribute("open");
});
