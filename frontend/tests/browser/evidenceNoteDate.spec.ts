import { test, expect } from "./assessment.fixture";
import en from "../../messages/en.json";
import pt from "../../messages/pt-PT.json";

for (const { locale, messages, campaign, width } of [
  { locale: "en", messages: en, campaign: false, width: 1440 },
  { locale: "pt-PT", messages: pt, campaign: true, width: 375 },
]) {
  test(`plain notes save, edit and reopen without a source date (${locale}, ${campaign ? "campaign" : "standalone"})`, async ({ page, context, baseURL, assessmentApp }) => {
    await context.addCookies([{ name: "maturity_locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    if (campaign) assessmentApp.assessment.campaignId = 9;
    const te = messages.evidence;
    await page.goto(`assessment/D1/M1/P1?draftId=41${campaign ? "&campaignId=9" : ""}`);
    const answer = page.locator('[data-practice-key="practice-10"]').getByRole("radio").first();
    await expect(answer).toBeEnabled();
    const evidence = page.getByRole("region", { name: messages.assessment.practiceEvidence, exact: true });
    await evidence.getByRole("button", { name: te.addNote, exact: true }).click();
    let dialog = page.getByRole("dialog", { name: te.addSupporting, exact: true });
    await expect(dialog.locator('input[type="date"]')).toHaveCount(0);
    await dialog.getByLabel(te.noteText, { exact: true }).fill("Context for the team");
    await dialog.getByRole("button", { name: te.add, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => assessmentApp.assessment.evidence?.[0]?.description).toBe("Context for the team");
    expect(assessmentApp.assessment.evidence?.[0].collectedAt).toBeNull();
    expect(assessmentApp.assessment.evidence?.[0].referencedQuestionIds).toEqual([]);
    expect(assessmentApp.assessment.evidence?.[0].createdAt).toBeTruthy();
    await page.reload();
    await expect(answer).toBeEnabled();
    await expect(evidence.getByText("Context for the team", { exact: true })).toBeVisible();
    await expect(evidence.getByText(te.evidenceDateLabel, { exact: false })).toHaveCount(0);
    await evidence.getByRole("button", { name: te.edit, exact: true }).click();
    dialog = page.getByRole("dialog", { name: te.edit, exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input[type="date"]')).toHaveCount(0);
    await dialog.getByLabel(te.noteText).fill("Updated team context");
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: te.save, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => assessmentApp.assessment.evidence?.[0]?.description).toBe("Updated team context");
    expect(assessmentApp.assessment.evidence?.[0].collectedAt).toBeNull();
    expect(assessmentApp.assessment.evidence?.[0].referencedQuestionIds).toEqual([100]);
    await page.reload();
    await expect(answer).toBeEnabled();
    await page.getByRole("button", { name: te.note, exact: true }).click();
    dialog = page.getByRole("dialog", { name: te.linkedPractice, exact: true });
    await expect(dialog.getByText("Updated team context", { exact: true })).toBeVisible();
    await expect(dialog.getByText(te.evidenceDateLabel, { exact: false })).toHaveCount(0);
  });
}

test("assigning a saved plain note to a named requirement reveals and requires its source date", async ({ page, assessmentApp }) => {
  assessmentApp.model.dimensions[0].modules[0].practices[0].evidenceRequirements = [
    { code: "statement", name: "Statement", instructions: "Use the statement date", required: true, format: "ANY" },
  ];
  assessmentApp.assessment.evidence = [{ id: 1, assessmentId: 41, practiceId: 10,
    evidenceType: "TEXT", description: "Context for the team", collectedAt: null, createdAt: "2026-01-01T10:00:00Z" }];
  await page.goto("assessment/D1/M1/P1?draftId=41");
  const evidence = page.getByRole("region", { name: "Practice evidence", exact: true });
  await evidence.getByText("Additional supporting evidence", { exact: false }).click();
  await evidence.getByRole("button", { name: "Edit evidence", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit evidence", exact: true });
  await expect(dialog.locator('input[type="date"]')).toHaveCount(0);
  await dialog.getByRole("combobox", { name: "Evidence requirement", exact: true }).selectOption("statement");
  const date = dialog.getByLabel(/^Evidence date/);
  await expect(date).toHaveAttribute("required", "");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeVisible();
  expect(await date.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
  expect(assessmentApp.saves).toHaveLength(0);
  await date.fill("2020-10-31");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => assessmentApp.assessment.evidence?.[0]?.requirementCode).toBe("statement");
  expect(assessmentApp.assessment.evidence?.[0].collectedAt).toBe("2020-10-31");
  await page.reload();
  await evidence.locator("summary").filter({ hasText: "Statement" }).click();
  await expect(evidence.getByText("Evidence date: Oct 31, 2020", { exact: true })).toBeVisible();
});
