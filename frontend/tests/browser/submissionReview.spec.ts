import type { AssessmentResponse, MaturityModel } from "../../src/api/types";
import { test, expect } from "./assessment.fixture";

function complete(app: { model: MaturityModel; assessment: AssessmentResponse }) {
  app.assessment.questionEvaluations = Object.fromEntries(app.model.dimensions.flatMap(d => d.modules.flatMap(m => m.practices.flatMap(p => p.questions.map(q => {
    const responseKey = `${d.id}_${m.code}_${p.id}_${q.id}`;
    return [responseKey, { responseKey, questionId: q.id!, response: 1, initialScore: null }];
  })))));
}

for (const locale of ["en", "pt-PT"]) for (const width of [1440, 375]) {
  test(`overview opens review before automatic submission (${locale}, ${width})`, async ({ page, context, baseURL, assessmentApp: app }) => {
    await page.setViewportSize({ width, height: 900 });
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    complete(app); app.model.autoEvaluated = true;
    page.on("dialog", dialog => { throw new Error(`Unexpected submission dialog: ${dialog.message()}`); });
    await page.goto("assessment?draftId=41");
    await page.getByRole("button", { name: locale === "en" ? "Review and submit" : "Rever e submeter", exact: true }).click();
    await expect(page).toHaveURL(/step=submission-review/);
    const submit = page.getByRole("button", { name: locale === "en" ? "Submit assessment" : "Submeter avaliação", exact: true });
    await expect(submit).toBeEnabled();
    await expect(page.getByText(locale === "en" ? "Your results will be calculated when you submit. Editing will close." : "Os resultados serão calculados quando submeter. A edição será encerrada.")).toBeVisible();
    expect(app.submissionAttempts).toHaveLength(0);
    await page.screenshot({ path: `../docs/smoke-test-2026-12-12/issue-3/review-${locale}-${width}.png`, fullPage: true });
    await submit.click();
    await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
    expect(app.submissions).toEqual([41]);
    expect(app.assessment.status).toBe("COMPLETED");
    expect(app.submissionAttempts[0].acknowledgeMissingProfile).toBe(true);
  });
}

test("active editors need acknowledgement; changed answers require another review and a new acknowledgement", async ({ page, assessmentApp: app }) => {
  complete(app); app.model.autoEvaluated = false;
  app.practices = [{ practiceId: 10, editorId: 8, editorName: "Ana", expiresAt: new Date(Date.now() + 3600000).toISOString(), revision: 1 }];
  await page.goto("assessment?draftId=41&tab=team");
  await page.getByRole("button", { name: "Review and submit", exact: true }).click();
  await expect(page.getByText(/Your saved answers will be sent for evaluation/)).toBeVisible();
  const submit = page.getByRole("button", { name: "Submit assessment", exact: true });
  const acknowledgement = page.getByRole("checkbox", { name: /unsaved work will not be included/ });
  await expect(submit).toBeDisabled(); await acknowledgement.check();
  app.assessment.questionEvaluations!.D1_M1_10_100.response = 0;
  await submit.click();
  await expect(page.getByRole("button", { name: "Review updated answers", exact: true })).toBeVisible();
  expect(app.submissions).toEqual([]); expect(app.practices).toHaveLength(1);
  await expect(submit).toBeDisabled();
  await page.getByRole("button", { name: "Review updated answers", exact: true }).click();
  await expect(page.getByText("No", { exact: true })).toBeVisible();
  await expect(acknowledgement).not.toBeChecked(); await acknowledgement.check();
  await submit.click();
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
  expect(app.submissions).toEqual([41]);
  expect(app.submissionAttempts.at(-1)?.acknowledgeActiveEditors).toBe(true);
  expect(app.assessment.status).toBe("PENDING_REVIEW");
});

test("polling flags changed content without replacing the answers being reviewed", async ({ page, assessmentApp: app }) => {
  complete(app);
  await page.goto("assessment?draftId=41&step=submission-review");
  const submit = page.getByRole("button", { name: "Submit assessment", exact: true });
  await expect(submit).toBeEnabled();
  app.assessment.questionEvaluations!.D1_M1_10_100.response = 0;
  await expect(page.getByRole("button", { name: "Review updated answers", exact: true })).toBeVisible({ timeout: 12000 });
  await expect(submit).toBeDisabled(); await expect(page.getByText("No", { exact: true })).toHaveCount(0);
  expect(app.submissionAttempts).toEqual([]);
  await page.getByRole("button", { name: "Review updated answers", exact: true }).click();
  await expect(page.getByText("No", { exact: true })).toBeVisible();
});

test("failed final-practice save retains the answer and retries before opening review", async ({ page, assessmentApp: app }) => {
  complete(app); app.failSaves = true;
  await page.goto("assessment/D2/M1/P1?draftId=41");
  const practice = page.locator('[data-practice-key="practice-20"]');
  await expect(practice.getByRole("radio", { name: "No", exact: true })).toBeEnabled();
  await practice.getByText("No", { exact: true }).click();
  await page.getByRole("button", { name: "Review and submit", exact: true }).click();
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  await expect(practice.getByRole("radio", { name: "No", exact: true })).toBeChecked();
  await expect(page).not.toHaveURL(/step=submission-review/); expect(app.submissionAttempts).toEqual([]);
  app.failSaves = false;
  await page.getByRole("button", { name: "Review and submit", exact: true }).click();
  await expect(page.getByRole("button", { name: "Submit assessment", exact: true })).toBeEnabled();
  expect(app.assessment.questionEvaluations!.D2_M1_20_200.response).toBe(0);
});

test("final practice saves and releases before review; reload and Back do not submit", async ({ page, assessmentApp: app }) => {
  complete(app);
  await page.goto("assessment/D2/M1/P1?draftId=41");
  await expect(page.locator('[data-practice-key="practice-20"]').getByRole("radio").first()).toBeEnabled();
  await page.getByRole("button", { name: "Review and submit", exact: true }).click();
  const submit = page.getByRole("button", { name: "Submit assessment", exact: true });
  await expect(submit).toBeEnabled(); expect(app.releases).toContain(20); expect(app.lease).toBeNull();
  await page.reload(); await expect(submit).toBeEnabled();
  expect(app.submissionAttempts).toEqual([]);
  await page.getByRole("button", { name: "Back to overview", exact: true }).click();
  await expect(page).not.toHaveURL(/step=submission-review/);
  expect(app.submissionAttempts).toEqual([]);
});

test("review bookmark shows incomplete work and review-load failures can retry", async ({ page, assessmentApp: app }) => {
  app.failReviews = true;
  await page.goto("assessment?draftId=41&step=submission-review");
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  app.failReviews = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("Some items need attention before submission.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit assessment", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Practice 10", exact: true }).click();
  await expect(page).toHaveURL(/assessment\/D1\/M1\/P1\?draftId=41/);
  expect(app.submissions).toEqual([]);
});

test("an administrator without module-edit permission can review; a contributor cannot submit", async ({ page, assessmentApp: app }) => {
  complete(app); app.assessment.permissions!.canEditResponses = false;
  app.assessment.permissions!.assignedModuleIds = [];
  await page.goto("assessment?draftId=41&step=submission-review");
  await expect(page.getByRole("button", { name: "Submit assessment", exact: true })).toBeEnabled();
  expect(app.lease).toBeNull();
  app.assessment.permissions!.canSubmit = false; app.assessment.permissions!.canManage = false;
  await page.reload();
  await expect(page.getByText("You do not have permission to perform this action.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit assessment", exact: true })).toHaveCount(0);
  expect(app.submissionAttempts).toEqual([]);
});
