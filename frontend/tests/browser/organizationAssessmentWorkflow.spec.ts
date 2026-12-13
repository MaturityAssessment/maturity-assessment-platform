import type { Page } from "@playwright/test";
import { test, expect } from "./assessment.fixture";
import type { AssessmentResponse, MaturityModel } from "../../src/api/types";

type Create = { maturityModelId: number; name: string; context: string | null; operationKey: string };
async function workflow(page: Page, initial: AssessmentResponse, model: MaturityModel) {
  const stored = new Map<number, AssessmentResponse>([[initial.id, initial]]);
  const creates: Create[] = [], leases: number[] = [], saves: number[] = [], submissions: number[] = [];
  const state = { failure: "" as "" | "network" | "conflict" | "inactive" };
  const summary = { ...model, version: 1, moduleCount: 3, totalQuestions: 4, dimensionCount: 2 };
  await page.route("**/api/v1/maturity-model", route => route.fulfill({ json: [summary] }));
  await page.route("**/api/v1/domain", route => route.fulfill({ json: [] }));
  let tokenSequence=0;
  const tokens = new Map<string, { token: string; revision: number; practiceId: number; expiresAt: string }>();
  await page.route("**/api/v1/assessments/**", async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/^.*\/api\/v1\/assessments\//, "");
    const method = request.method();
    if (path === "organization" && method === "POST") {
      const body = request.postDataJSON() as Create; creates.push(body);
      if (state.failure === "network") return route.abort("failed");
      if (state.failure) return route.fulfill({ status: 409, json: { errorCode: state.failure === "conflict" ? "ASSESSMENT_NAME_EXISTS" : "MODEL_VERSION_NOT_ACTIVE" } });
      const existing = stored.size + 41;
      const assessment: AssessmentResponse = { ...initial, id: existing, name: body.name, context: body.context || undefined,
        shared: true, moduleAssignmentsEnabled: false, metadataRevision: 1, assessedOrganizationId: 1, assessedOrganizationName: "Test organization",
        creator: { userId: 7, name: "Workspace Tester", accountDeleted: false }, availability: "AVAILABLE",
        questionEvaluations: {}, evidence: [], permissions: { canRead: true, canManage: true, canSubmit: true, canEditResponses: true, canEditAllModules: true, canDelete: false, assignedModuleIds: [] } };
      stored.set(existing, assessment); return route.fulfill({ json: assessment });
    }
    if (path === "visible") return route.fulfill({ json: [...stored.values()] });
    if (path.startsWith("drafts/by-model-lineage/")) return route.fulfill({ json: [...stored.values()] });
    const id = Number(path.split("/")[0]), assessment = stored.get(id);
    if (!assessment) return route.fallback();
    const practiceId = Number(path.match(/\/practices\/(\d+)/)?.[1]), key = `${id}/${practiceId}`;
    if (path === String(id)) return route.fulfill({ json: assessment });
    if (path.endsWith("/collaboration")) return route.fulfill({ json: { assignments: [], eligiblePeople: [], invitations: [], practices: [] } });
    if (path.endsWith("/lease/release")) { if (request.postDataJSON().token === tokens.get(key)?.token) tokens.delete(key); return route.fulfill({ json: {} }); }
    if (path.endsWith("/lease")) {
      leases.push(id);
      const lease = method === "PUT" && tokens.get(key) || { token: `${id}-${practiceId}-${++tokenSequence}`, revision: 0, practiceId, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      tokens.set(key, lease); return route.fulfill({ json: lease });
    }
    if (method === "PUT" && /\/practices\/\d+$/.test(path)) {
      const fields = await new Response(new Uint8Array(request.postDataBuffer()!), { headers: { "content-type": request.headers()["content-type"] } }).formData();
      const write = JSON.parse(String(fields.get("practice")));
      const scope = new Set(model.dimensions.flatMap(d => d.modules.flatMap(m => m.practices.filter(p => p.id === practiceId).flatMap(p => p.questions.map(q => q.id)))));
      assessment.questionEvaluations = Object.fromEntries([...Object.entries(assessment.questionEvaluations || {}).filter(([, value]) => !scope.has(value.questionId)),
        ...Object.entries(write.questionResponses as Record<string, { questionId: number; response: number }>).map(([responseKey, value]) => [responseKey, { ...value, responseKey }])]);
      const lease = tokens.get(key)!; lease.revision++; saves.push(id);
      return route.fulfill({ json: { assessment, lease } });
    }
    if (path.endsWith("/submission-review")) return route.fulfill({ json: { assessment, activeEditors: [], reviewToken: String(id) } });
    if (path.endsWith("/submit")) {
      submissions.push(id); assessment.status = "PENDING_REVIEW";
      assessment.permissions = { ...assessment.permissions!, canSubmit: false, canEditResponses: false, canEditAllModules: false };
      return route.fulfill({ json: assessment });
    }
    if (path.endsWith("/details")) {
      const body = request.postDataJSON(); Object.assign(assessment, body, { metadataRevision: (assessment.metadataRevision || 0) + 1 });
      return route.fulfill({ json: assessment });
    }
    return route.fallback();
  });
  return { stored, creates, leases, saves, submissions, state };
}

for (const width of [1440, 375]) test(`organization creation keeps errors inline, focuses the name and retries the same request key (${width}px)`, async ({ page, assessmentApp }) => {
  await page.setViewportSize({ width, height: 900 });
  const app = await workflow(page, assessmentApp.assessment, assessmentApp.model);
  await page.goto("assessment/setup?modelId=3");
  const dialog = page.getByRole("dialog"), name = dialog.getByLabel("Assessment name", { exact: true });
  await expect(dialog.getByText("Organization: Test organization")).toBeVisible();
  await expect(dialog.getByText("Just me", { exact: true })).toHaveCount(0);
  await dialog.getByRole("searchbox", { name: "Search models", exact: true }).fill("different search");
  await expect(dialog.getByRole("combobox", { name: "Model", exact: true })).toHaveValue("3");
  await dialog.getByRole("searchbox", { name: "Search models", exact: true }).fill("");
  await name.fill("Quarterly review"); await dialog.getByLabel("Assessment context", { exact: true }).fill("Retain this context");
  app.state.failure = "conflict"; await dialog.getByRole("button", { name: "Create assessment", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("already has an assessment"); await expect(name).toBeFocused();
  app.state.failure = "inactive"; await dialog.getByRole("button", { name: "Create assessment", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("active model version");
  expect(app.creates[0].operationKey).toBe(app.creates[1].operationKey);
  app.state.failure = "network";
  await dialog.getByRole("button", { name: "Create assessment", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  expect(app.creates[2].operationKey).toBe(app.creates[1].operationKey);
  await expect(dialog.getByLabel("Assessment context", { exact: true })).toHaveValue("Retain this context");
  await name.fill("Another review"); app.state.failure = "";
  await dialog.getByRole("button", { name: "Create assessment", exact: true }).click();
  await expect(page).toHaveURL(/assessment\?draftId=42$/);
  expect(app.creates[3].operationKey).not.toBe(app.creates[0].operationKey);
  expect(app.stored.get(42)?.context).toBe("Retain this context");
});

test("two named instances keep exact identity through creation, practice saves, discovery and submission", async ({ page, assessmentApp }) => {
  const app = await workflow(page, assessmentApp.assessment, assessmentApp.model);
  for (const [name, id] of [["First review", 42], ["Second review", 43]] as const) {
    await page.goto("assessment/setup?modelId=3");
    await page.getByLabel("Assessment name", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Create assessment", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`assessment\\?draftId=${id}$`));
    await page.goto(`assessment/D1/M1/P1?draftId=${id}`);
    const answer = page.locator('[data-practice-key="practice-10"]').getByRole("radio", { name: "Yes", exact: true });
    await expect(answer).toBeEnabled(); await page.locator('[data-practice-key="practice-10"]').getByText("Yes", { exact: true }).click();
    await expect.poll(() => app.saves.includes(id)).toBe(true);
    await page.goto(`assessment?draftId=${id}`);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  expect(app.stored.get(42)?.questionEvaluations?.D1_M1_10_100.response).toBe(1);
  expect(app.stored.get(43)?.questionEvaluations?.D1_M1_10_100.response).toBe(1);
  // Complete the retained practices, then submit only the selected instance's saved snapshot.
  const second = app.stored.get(43)!;
  second.questionEvaluations = Object.fromEntries([10, 11, 12, 20].map(practice => {
    const key = `${practice === 20 ? "D2" : "D1"}_${practice === 12 ? "M2" : "M1"}_${practice}_${practice * 10}`;
    return [key, { responseKey: key, questionId: practice * 10, response: 1, initialScore: null }];
  }));
  await page.goto("assessment?draftId=43&tab=team");
  await page.getByRole("button", { name: "Review and submit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review your assessment", exact: true })).toBeVisible();
  expect(app.submissions).toEqual([]);
  await page.getByRole("button", { name: "Submit assessment", exact: true }).click();
  await expect.poll(() => app.submissions).toEqual([43]);
  expect(app.stored.get(42)?.status).toBe("DRAFT");
});

test("read-only organization viewers never request a practice editing session", async ({ page, assessmentApp }) => {
  assessmentApp.assessment.permissions = { canRead: true, canManage: false, canSubmit: false, canEditResponses: false, canEditAllModules: false, canDelete: false, assignedModuleIds: [] };
  const app = await workflow(page, assessmentApp.assessment, assessmentApp.model);
  await page.goto("assessment/D1/M1/P1?draftId=41");
  await expect(page.locator('[data-practice-key="practice-10"]').getByRole("radio").first()).toBeDisabled();
  expect(app.leases).toEqual([]);
});

test("legacy model-only bookmarks show every exact instance without creating work", async ({ page, assessmentApp }) => {
  const app = await workflow(page, assessmentApp.assessment, assessmentApp.model);
  app.stored.set(42, { ...assessmentApp.assessment, id: 42, name: "Exact second instance" });
  await page.goto("assessment?modelId=3");
  const picker = page.getByRole("dialog", { name: "Choose assessment", exact: true });
  await expect(picker.getByText("Assessment review", { exact: true })).toBeVisible();
  await expect(picker.getByText("Exact second instance", { exact: true })).toBeVisible();
  await picker.getByRole("button", { name: "Open", exact: true }).nth(1).click();
  await expect(page).toHaveURL(/assessment\?draftId=42$/);
  expect(app.creates).toEqual([]);
});
