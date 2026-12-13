import { test, expect, expectGolden, SOURCE_MODEL_ID } from "./modelEditor.fixture";
import { editor } from "./drivers/modelEditorDriver";

for (const viewport of [{ width: 844, height: 390 }, { width: 390, height: 568 }]) {
  test(`Excel import stays reachable at ${viewport.width} × ${viewport.height}`, async ({ page, editorApp }) => {
    await page.setViewportSize(viewport);
    await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
    await page.getByRole("button", { name: "Import a workbook…" }).click();
    const dialog = page.getByRole("dialog", { name: "Import from Excel" });
    await dialog.getByLabel("Choose workbook").setInputFiles({ name: "model.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("xlsx") });
    await dialog.getByRole("button", { name: "Import", exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(editorApp.imports).toBe(1);
    expect(editorApp.dialogs).toEqual([]);
  });
}

for (const width of [1440, 390]) {
  test(`question sheets focus their fields and return focus when closed (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
    await editor.openStep(page, "Structure");
    if (width < 1024) await page.getByRole("button", { name: "Show contents" }).click();
    await editor.select(page, "Practice", "All question types");
    const opener = page.getByRole("button", { name: /^Edit question 2:/ });
    await opener.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByLabel("Question text *")).toBeFocused();
    await sheet.getByRole("button", { name: "Done", exact: true }).click();
    await expect(opener).toBeFocused();

    await editor.elementTab(page, "Dependencies");
    const dependency = page.getByRole("button", { name: /^Edit Q2:/ });
    await dependency.click();
    await expect(sheet.locator('[id$="-dependency"]')).toBeFocused();
    if (width < 640) {
      await sheet.getByRole("button", { name: "Done", exact: true }).focus();
      await page.keyboard.press("Tab");
      await expect.poll(() => sheet.evaluate(element => element.contains(document.activeElement))).toBe(true);
      await page.keyboard.press("Shift+Tab");
      await expect.poll(() => sheet.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(dependency).toBeFocused();
  });
}

test("Preview clears answers when their dependency hides them, while preserving the saved model", async ({ page, editorApp }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
  await editor.openStep(page, "Structure");
  await editor.select(page, "Practice", "All question types");
  await editor.elementTab(page, "Preview");
  const people = page.getByRole("region", { name: "What people see" });
  const answer = (label: string) => people.locator("label").filter({ hasText: new RegExp(`^${label}$`) }).click();
  const status = people.getByRole("status").filter({ hasText: "questions shown" });
  await answer("Yes");
  await people.getByRole("slider").first().focus();
  await page.keyboard.press("End");
  await expect(status).toHaveText("6 of 7 questions shown · 2 answered");
  await answer("No");
  await expect(status).toHaveText("5 of 7 questions shown · 1 answered");
  await answer("Yes");
  await expect(status).toHaveText("6 of 7 questions shown · 1 answered");
  await editor.save(page, true);
  await expect.poll(() => editorApp.saves.length).toBe(1);
  expectGolden("round-trip", editorApp.saves[0].payload);
});

test("Review focuses a question field after opening its full-screen sheet on a phone", async ({ page, editorApp }) => {
  editorApp.source.dimensions[0].modules[0].practices[0].questions[2].choices![0].label = "";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
  await editor.openStep(page, "Review");
  await page.getByRole("region", { name: /issue/i }).getByRole("button").first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toHaveAttribute("aria-modal", "true");
  await expect(page.locator(":focus")).toHaveAttribute("id", /^question-.+-choices$/);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

for (const problem of ["mapping", "choices", "dependency", "question-weight", "module-weight"] as const) {
  test(`Review opens and focuses the ${problem} issue directly`, async ({ page, editorApp }) => {
    const dimension = editorApp.source.dimensions[0];
    const module = dimension.modules[0];
    const practice = module.practices[0];
    if (problem === "mapping") dimension.mappingRules[1].minimumScore = 0;
    if (problem === "choices") practice.questions[2].choices![0].label = "";
    if (problem === "dependency") practice.questions[1].branchingRule!.when = { kind: "parent", code: "missing", predicate: { kind: "answered" } };
    if (problem === "question-weight") practice.questions[0].weight = 0;
    if (problem === "module-weight") module.weight = 0;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
    await editor.openStep(page, "Review");
    await page.getByRole("region", { name: /issue/i }).getByRole("button").first().click();
    if (problem === "mapping") {
      await expect(page.getByRole("tab", { name: "Scoring", exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(":focus")).toHaveAttribute("id", /^dimension-.+-mapping-rules$/);
    } else if (problem === "choices" || problem === "dependency") {
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByRole("tab", { name: problem === "choices" ? "Question" : /^Show only when/ })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(":focus")).toHaveAttribute("id", problem === "choices" ? /^question-.+-choices$/ : /^question-.+-dependency$/);
      await expect(sheet.getByRole("heading", { level: 2 })).toHaveText(problem === "choices" ? "Question 3 of 7" : "Question 2 of 7");
    } else {
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator(":focus")).toHaveAttribute("id", problem === "question-weight" ? /^question-.+-weight$/ : /^module-.+-weight$/);
    }
  });
}

test("canceling sign-out keeps the editor draft and session; accepting leaves without an inherited return", async ({ page, baseURL, editorApp }) => {
  await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
  const notes = page.getByRole("textbox", { name: "Release notes", exact: true });
  await notes.fill("Keep these unsaved release notes");
  editorApp.dismissDialogs = true;
  await page.getByRole("button", { name: "Open user menu", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(notes).toHaveValue("Keep these unsaved release notes");
  expect(await page.evaluate(() => localStorage.getItem("assessment_test_token"))).toBe("test");
  expect(editorApp.dialogs).toHaveLength(1);
  editorApp.dismissDialogs = false; editorApp.leaving = true;
  await page.getByRole("button", { name: "Open user menu", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(baseURL!.replace(/\/$/, ""));
  expect(await page.evaluate(() => localStorage.getItem("assessment_test_token"))).toBeNull();
});
