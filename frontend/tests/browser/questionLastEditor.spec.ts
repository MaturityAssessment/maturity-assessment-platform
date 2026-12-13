import { test, expect } from "./assessment.fixture";

for (const [width, locale, prefix] of [[1440, "en", "Last edited by"], [375, "pt-PT", "Última edição por"]] as const) {
  test(`question attribution shows full names on hover and focus and refreshes saved colleagues' edits (${width}px)`, async ({ page, context, baseURL, assessmentApp }) => {
    await page.setViewportSize({ width, height: 900 });
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    assessmentApp.assessment.shared = true;
    assessmentApp.assessment.questionEvaluations = {
      D1_M1_10_100: { questionId: 100, responseKey: "D1_M1_10_100", response: 1 },
    };
    assessmentApp.assessment.questionLastEditors = {
      100: { userId: 12, name: "Ana Maria Ferreira" },
      110: { userId: 13, name: "Bruno Costa" },
    };
    await page.goto("assessment/D1/M1/P1?draftId=41");
    const card = page.locator('[data-practice-key="practice-10"]').getByRole("article");
    const ana = card.getByRole("img", { name: `${prefix} Ana Maria Ferreira`, exact: true });
    await expect(ana).toHaveText("AF");
    await expect(card.getByRole("img", { name: `${prefix} Bruno Costa`, exact: true })).toHaveCount(0);
    await ana.hover();
    await expect(page.getByRole("tooltip", { name: `${prefix} Ana Maria Ferreira`, exact: true })).toBeVisible();
    await page.mouse.move(0, 0);
    await ana.focus();
    await expect(page.getByRole("tooltip", { name: `${prefix} Ana Maria Ferreira`, exact: true })).toBeVisible();
    // The existing assessment refresh supplies both the new answer and attribution.
    assessmentApp.assessment.questionEvaluations.D1_M1_10_100.response = 0;
    assessmentApp.assessment.questionLastEditors[100] = { userId: 13, name: "Bruno Costa" };
    await expect(card.getByRole("img", { name: `${prefix} Bruno Costa`, exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(ana).toHaveCount(0);
    await page.reload();
    const bruno = card.getByRole("img", { name: `${prefix} Bruno Costa`, exact: true });
    await expect(bruno).toHaveText("BC");
    await bruno.focus();
    await expect(page.getByRole("tooltip", { name: `${prefix} Bruno Costa`, exact: true })).toBeVisible();
  });
}

test("only successful saves change the editor, and clearing retains saved attribution", async ({ page, assessmentApp }) => {
  assessmentApp.failSaves = true;
  await page.goto("assessment/D1/M1/P1?draftId=41");
  const card = page.locator('[data-practice-key="practice-10"]').getByRole("article");
  await expect(card.getByRole("img", { name: /^Last edited by/ })).toHaveCount(0);
  await expect(card.getByRole("radio", { name: "Yes", exact: true })).toBeEnabled();
  await card.getByText("Yes", { exact: true }).click();
  await expect(page.getByText("Changes not saved", { exact: true })).toBeVisible();
  await expect(card.getByRole("img", { name: /^Last edited by/ })).toHaveCount(0);
  assessmentApp.failSaves = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  const editor = card.getByRole("img", { name: "Last edited by Workspace Tester", exact: true });
  await expect(editor).toHaveText("WT");
  await card.getByRole("button", { name: "Clear answer", exact: true }).click();
  await expect.poll(() => assessmentApp.assessment.questionEvaluations?.D1_M1_10_100).toBeUndefined();
  await expect(editor).toBeVisible();
  await page.reload();
  await expect(editor).toBeVisible();
  await expect(card.getByRole("radio").first()).not.toBeChecked();
});
