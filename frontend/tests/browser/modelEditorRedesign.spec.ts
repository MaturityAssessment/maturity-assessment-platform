import type { Page } from "@playwright/test";
import { test, expect, expectGolden, SOURCE_MODEL_ID } from "./modelEditor.fixture";
import { editor } from "./drivers/modelEditorDriver";

/**
 * Behaviour that is new in the redesigned editor, or that moved: what the parity specs cannot see
 * because the saved payload is the same either way.
 */

const openVersion = async (page: Page, width = 1440) => {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
  await expect(page.getByRole("tablist", { name: "Model editor steps" })).toBeVisible();
};
const outline = (page: Page) => page.getByRole("navigation", { name: "Model outline" });
const selectedTab = (page: Page, list: RegExp | string) =>
  page.getByRole("tablist", { name: list }).getByRole("tab", { selected: true });

test("Excel import runs from a dialog that carries the warning, without a second confirmation", async ({ page, editorApp }) => {
  await openVersion(page);
  await page.getByRole("button", { name: "Import a workbook…" }).click();
  const dialog = page.getByRole("dialog", { name: "Import from Excel" });
  await expect(dialog.getByText(/^Replaced: structure, scoring and release notes/)).toBeVisible();
  const importButton = dialog.getByRole("button", { name: "Import", exact: true });
  await expect(importButton).toBeDisabled();
  await dialog.getByLabel("Choose workbook").setInputFiles({ name: "model.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("xlsx") });
  await expect(dialog.getByText("model.xlsx")).toBeVisible();
  await importButton.click();
  await expect(dialog).toBeHidden();
  expect(editorApp.imports).toBe(1);
  expect(editorApp.dialogs).toEqual([]);
  await expect(page.getByText(/^Workbook loaded/)).toBeVisible();
});

test("leaving with unsaved changes asks first, from the breadcrumb and the logo", async ({ page, editorApp }) => {
  await openVersion(page);
  await page.getByLabel("Release notes").fill("Clarified the policy questions.");
  editorApp.dismissDialogs = true;
  const bar = page.locator("header").first();
  // The Models crumb and the logo confirm on their own; the model's crumb goes through the page guard.
  for (const link of [bar.getByRole("link", { name: "Models" }), bar.getByRole("link", { name: /home/i }), bar.getByRole("link", { name: "Parity fixture model" })]) {
    const asked = editorApp.dialogs.length;
    await link.click();
    await expect.poll(() => editorApp.dialogs.length).toBe(asked + 1);
  }
  expect(editorApp.dialogs[0]).toMatch(/^Leave the editor\?/);
  await expect(page).toHaveURL(/\/maturity-models\/900\/edit$/);
  editorApp.dismissDialogs = false;
  editorApp.leaving = true;
  await bar.getByRole("link", { name: "Models" }).click();
  await expect(page).toHaveURL(/\/curator\/maturity-models$/);
  expect(editorApp.dialogs).toHaveLength(4);
});

test("the bottom bar leads to Review, and Review leads back to what needs fixing", async ({ page }) => {
  await openVersion(page);
  await editor.openStep(page, "Structure");
  await editor.select(page, "Module", "Policy");
  await editor.elementTab(page, "Details");
  await page.getByRole("textbox", { name: /^Name/ }).fill("");
  await expect(page.getByRole("tab", { name: "Review 1 issue" })).toBeVisible();
  await expect(page.getByText("1 issue to fix before saving")).toBeVisible();

  await page.getByRole("button", { name: "Review and save" }).click();
  await expect(selectedTab(page, "Model editor steps")).toHaveText(/^Review/);
  await page.getByRole("region", { name: /issue/i }).getByRole("button").first().click();
  await expect(selectedTab(page, "Model editor steps")).toHaveText(/^Structure/);
  await expect(page.locator(":focus")).toHaveAttribute("id", /^module-.+-name$/);

  await page.getByRole("textbox", { name: /^Name/ }).fill("Policy");
  // A question's issue opens that question's side sheet at the field.
  await editor.select(page, "Practice", "All question types");
  const sheet = await editor.openQuestion(page, 3);
  await sheet.getByLabel(/^Question text/).fill("");
  await editor.closeQuestion(page);
  await editor.openStep(page, "Review");
  await page.getByRole("region", { name: /issue/i }).getByRole("button").first().click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Question 3 of 7" })).toBeVisible();
  await expect(page.locator(":focus")).toHaveAttribute("id", /^question-.+-text$/);
  await page.locator(":focus").fill("Which option fits best?");
  await editor.closeQuestion(page);
  await editor.openStep(page, "Review");
  await page.getByRole("button", { name: "Open: Planning" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Planning" })).toBeVisible();
  await expect(selectedTab(page, "Module settings")).toHaveText(/^Practices/);
});

test("score-to-level thresholds can be copied from the first dimension to all", async ({ page }) => {
  await openVersion(page);
  await editor.openStep(page, "Scale and scoring");
  const operationsLevel2 = page.getByLabel("Operations: level 2 minimum (%)");
  await expect(operationsLevel2).toHaveValue("20");
  await page.getByRole("button", { name: "Use Governance’s for all" }).click();
  await expect(operationsLevel2).toHaveValue("30");
  await expect(page.getByLabel("Operations: level 4 minimum (%)")).toHaveValue("85");
});

test("profiling: the first question is chosen with Make first, and Try it follows the tree", async ({ page }) => {
  await openVersion(page);
  await editor.openStep(page, "Target profiles");
  const tryIt = page.getByRole("complementary", { name: "Try the profiling path" });
  await tryIt.getByRole("radio", { name: "Small" }).check();
  await tryIt.getByRole("radio", { name: "Yes" }).check();
  await expect(tryIt.getByRole("status")).toContainText("Small, shared services");
  await tryIt.getByRole("button", { name: "Reset preview" }).click();
  await expect(tryIt.getByRole("status")).toBeHidden();

  // Before: question 1 is asked first. After: question 2 is, and the preview starts there.
  const firstChip = page.getByText("Asked first", { exact: true });
  await expect(firstChip).toHaveCount(1);
  await page.getByRole("button", { name: "Make first" }).click();
  await expect(firstChip).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Make first" })).toHaveCount(1);
  await expect(tryIt.getByRole("group").first()).toContainText("Does it share services?");
});

test("each element opens on its list of children", async ({ page }) => {
  await openVersion(page);
  await editor.openStep(page, "Structure");
  await expect(selectedTab(page, "Dimension settings")).toHaveText(/^Modules/);
  await editor.select(page, "Module", "Policy");
  await expect(selectedTab(page, "Module settings")).toHaveText(/^Practices/);
  await editor.select(page, "Practice", "All question types");
  await expect(selectedTab(page, "Practice settings")).toHaveText(/^Questions/);
  await page.getByRole("navigation", { name: "Location" }).getByRole("button", { name: "Policy" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Policy" })).toBeVisible();
});

test("contents: hidden contents leave only the button to show them, and stay hidden after reload", async ({ page }) => {
  await openVersion(page);
  await editor.openStep(page, "Structure");
  await page.getByRole("button", { name: "Hide contents" }).click();
  await expect(outline(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Show contents" })).toBeFocused();
  await page.reload();
  await editor.openStep(page, "Structure");
  await expect(outline(page)).toBeHidden();
  await page.getByRole("button", { name: "Show contents" }).click();
  await expect(outline(page)).toBeVisible();

  // Unpinned, contents open over the page and close once something is chosen.
  await page.getByRole("button", { name: "Keep beside the page" }).click();
  await editor.select(page, "Module", "Planning");
  await expect(outline(page)).toBeHidden();
  await expect(page.getByRole("heading", { level: 2, name: "Planning" })).toBeVisible();
});

test("contents: right-click opens the row's actions, and each group can add a child in place", async ({ page }) => {
  await openVersion(page);
  await editor.openStep(page, "Structure");
  await outline(page).getByRole("button", { name: /^Practice: Minimum practice/ }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move up" }).click();
  const practices = outline(page).getByRole("button", { name: /^Practice: / });
  await expect(practices.nth(0)).toHaveAccessibleName(/^Practice: Minimum practice/);

  const before = await outline(page).getByRole("button", { name: /^Practice: / }).count();
  await outline(page).getByRole("button", { name: "Add practice in Policy" }).click();
  await expect(outline(page).getByRole("button", { name: /^Practice: / })).toHaveCount(before + 1);
  await expect(page.getByRole("tablist", { name: "Practice settings" })).toBeVisible();
});

test("contents start closed on a phone and close after choosing", async ({ page }) => {
  await openVersion(page, 390);
  await editor.openStep(page, "Structure");
  await expect(outline(page)).toBeHidden();
  await page.getByRole("button", { name: "Show contents" }).click();
  await editor.select(page, "Practice", "Minimum practice");
  await expect(outline(page)).toBeHidden();
  await expect(page.getByRole("heading", { level: 2, name: "Minimum practice" })).toBeVisible();
});

test("a question opens in a side sheet that steps through the practice's questions", async ({ page }) => {
  await openVersion(page);
  await editor.openStep(page, "Structure");
  await editor.select(page, "Practice", "All question types");
  const sheet = await editor.openQuestion(page, 1);
  await expect(sheet.getByRole("heading", { name: "Question 1 of 7" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Previous question" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Next question" }).click();
  await expect(sheet.getByRole("heading", { name: "Question 2 of 7" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Edit question 2:/ })).toHaveAttribute("aria-expanded", "true");
  // The sheet sits beside the list, which stays usable.
  await page.getByRole("button", { name: /^Edit question 3:/ }).click();
  await expect(sheet.getByRole("heading", { name: "Question 3 of 7" })).toBeVisible();
  await sheet.getByRole("tab", { name: /^Show only when/ }).click();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("Preview: test answers show and hide questions as the questionnaire does, and are never saved", async ({ page, editorApp }) => {
  await openVersion(page);
  await editor.openStep(page, "Structure");
  await editor.select(page, "Practice", "All question types");
  await editor.elementTab(page, "Preview");
  const people = page.getByRole("region", { name: "What people see" });
  const status = people.getByRole("status").filter({ hasText: "questions shown" });
  await expect(status).toHaveText("5 of 7 questions shown · None answered");
  // Question 2 appears once question 1 is Yes; question 4 needs question 3 In progress or Done.
  const answer = (label: string) => people.locator("label").filter({ hasText: new RegExp(`^${label}$`) }).click();
  await answer("Yes");
  await expect(status).toHaveText("6 of 7 questions shown · 1 answered");
  await answer("Done");
  await expect(status).toHaveText("7 of 7 questions shown · 2 answered");
  await expect(people.getByText("Evidence: Signed policy")).toBeVisible();
  await people.getByRole("button", { name: "Clear answers" }).click();
  await expect(status).toHaveText("5 of 7 questions shown · None answered");
  await expect(people.getByRole("radio", { name: "Yes" })).not.toBeChecked();

  const outcomes = page.getByRole("complementary", { name: "What this practice can give" });
  await expect(outcomes.getByText("Score is capped at 50% if above.")).toBeVisible();
  await expect(outcomes.getByText("Question 2 is shown only sometimes")).toBeVisible();

  await answer("No");
  await editor.save(page, true);
  await expect.poll(() => editorApp.saves.length).toBe(1);
  expectGolden("round-trip", editorApp.saves[0].payload);
});

