import type { Locator } from "@playwright/test";
import { test, expect } from "./assessment.fixture";

async function expectTwoLines(notice: Locator) {
  await expect(notice).toBeVisible();
  const size = await notice.evaluate(element => {
    const text = element.lastElementChild!;
    const style = getComputedStyle(text);
    return { height: text.getBoundingClientRect().height, lineHeight: Number.parseFloat(style.lineHeight),
      scrollWidth: element.scrollWidth, width: element.clientWidth };
  });
  expect(size.height).toBeLessThanOrEqual(size.lineHeight * 2 + 1);
  expect(size.scrollWidth).toBeLessThanOrEqual(size.width);
}

for (const locale of ["en", "pt-PT"]) for (const width of [1440, 375]) {
  test(`departed-practice warning links to its module within two lines (${locale}, ${width})`, async ({ page, context, baseURL, assessmentApp: app }) => {
    await page.setViewportSize({ width, height: 900 });
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    // Both dimensions reuse M1: the skipped answer belongs to D2, not D1.
    app.model.dimensions[1].modules[0].name = "Operations module with a long name that must fit within the compact warning";
    app.assessment.campaignId = 9;
    await page.goto("assessment?draftId=41&campaignId=9");
    const progress = page.locator('section[aria-labelledby="assessment-progress"]');
    const notice = progress.locator(".bg-amber-50");
    await expect(progress).toBeVisible();
    await expect(notice).toHaveCount(0);
    await page.getByRole("link", { name: /Operations module with a long name/ }).click();
    await page.getByRole("region", { name: locale === "en" ? "Next step" : "Próximo passo", exact: true })
      .getByRole("button", { name: locale === "en" ? "Start" : "Começar", exact: true }).click();
    const question = page.locator('[data-practice-key="practice-20"]');
    await expect(question.getByRole("radio").first()).toBeEnabled();
    await page.getByRole("button", { name: locale === "en" ? "Back to overview" : "Voltar à visão geral", exact: true }).click();
    await expect(notice).toContainText(locale === "en" ? "1 required answer missing" : "1 resposta obrigatória em falta");
    const link = notice.getByRole("link", { name: app.model.dimensions[1].modules[0].name, exact: true });
    await expect(link).toHaveAttribute("href", /\/assessment\/D2\/M1\?draftId=41&campaignId=9/);
    await expectTwoLines(notice);
    await page.screenshot({ path: `../docs/smoke-test-2026-12-12/issue-11/warning-${locale}-${width}.png`, fullPage: true });
    // The link is keyboard accessible and retains the assessment/campaign context.
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/assessment\/D2\/M1\?draftId=41&campaignId=9/);
    await page.getByRole("region", { name: locale === "en" ? "Next step" : "Próximo passo", exact: true })
      .getByRole("button", { name: locale === "en" ? "Start" : "Começar", exact: true }).click();
    await expect(question.getByRole("radio").first()).toBeEnabled();
    await question.getByText(locale === "en" ? "Yes" : "Sim", { exact: true }).click();
    await page.locator('header a[href*="/assessment/D2/M1?"]:visible').click();
    await page.getByRole("button", { name: locale === "en" ? "Back to overview" : "Voltar à visão geral", exact: true }).click();
    await expect(notice).toHaveCount(0);
    await expect(progress).toContainText(locale === "en" ? "1 of 4 practices answered" : "1 de 4 práticas respondidas");
  });
}

test("returned assessments link all blocker types, keep multiple modules compact and advance after fixes", async ({ page, assessmentApp: app }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  app.assessment.status = "CHANGES_REQUESTED";
  app.model.dimensions[0].modules[0].practices[0].questions[0] = {
    id: 100, text: "Number", type: "numeric", required: true, rangeMin: 0, rangeMax: 10, weight: 1, help: "",
  };
  app.assessment.questionEvaluations = { D1_M1_10_100: { responseKey: "D1_M1_10_100", questionId: 100, response: 11 } };
  app.model.dimensions[0].modules[1].practices[0].questions[0].required = false;
  app.model.dimensions[0].modules[1].practices[0].requiresEvidence = true;
  await page.goto("assessment?draftId=41");
  const notice = page.locator('section[aria-labelledby="assessment-progress"] .bg-amber-50');
  await expect(notice).toContainText("2 required answers missing · 1 answer needs correction · Required evidence missing");
  await expect(notice).toContainText("+2 modules");
  await expect(notice.getByRole("link")).toHaveText("Governance module");
  await expectTwoLines(notice);
  // Saved corrections are reflected on reload, including the next affected module.
  app.assessment.questionEvaluations.D1_M1_10_100.response = 5;
  app.assessment.questionEvaluations.D1_M1_11_110 = { responseKey: "D1_M1_11_110", questionId: 110, response: 0 };
  await page.reload();
  await expect(notice.getByRole("link")).toHaveText("Follow-up module");
  await expect(notice).toContainText("+1 module");
  await expectTwoLines(notice);
});

for (const locale of ["en", "pt-PT"]) test(`Home identifies the module scope without mobile overflow (${locale})`, async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
  await context.route("**/api/v1/assessments/pending", route => route.fulfill({ json: [] }));
  await page.goto("dashboard");
  await expect(page.getByText(locale === "en" ? "2 of 2 practices left in this module" : "Faltam 2 de 2 práticas neste módulo", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
