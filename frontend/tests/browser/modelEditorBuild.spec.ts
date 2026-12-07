import { test, expect, expectGolden } from "./modelEditor.fixture";
import { editor } from "./drivers/modelEditorDriver";

test.describe.configure({ timeout: 180_000 });

/**
 * Builds a model through the editor's controls. The payload must match the golden one recorded
 * on the original design, so both designs can create the same models.
 */
test("building a model through every kind of control saves the same payload", async ({ page, editorApp }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await editor.startNewModel(page);

  await test.step("overview", async () => {
    await page.getByLabel("Model name *").fill("Scenario model");
    await page.getByLabel("Domain *").selectOption({ label: "Public administration" });
    await page.getByLabel("Description *").fill("Built through the editor.");
    await page.getByLabel("Release notes").fill("## First release");
    await page.getByRole("checkbox", { name: /^Automatically evaluate scored answers/ }).uncheck();
  });

  await test.step("dimension", async () => {
    await editor.openStep(page, "Structure");
    await editor.select(page, "Dimension", "");
    await editor.elementTab(page, "Details");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Governance");
    await page.getByRole("textbox", { name: /^Description/ }).fill("Direction and control.");
    await editor.elementTab(page, "Scoring");
    await page.getByRole("radio", { name: /^Minimum/ }).check();
    await page.getByLabel("Level 2 minimum normalized score").fill("30");
    await editor.elementTab(page, "Gating rules");
    await page.getByLabel(/^Minimum included count/).fill("20");
  });

  await test.step("module", async () => {
    await editor.select(page, "Module", "");
    await editor.elementTab(page, "Details");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Policy");
    await editor.elementTab(page, "Practices");
    await page.getByRole("button", { name: "Add practice", exact: true }).click();
  });

  await test.step("practice and questions", async () => {
    await editor.select(page, "Practice", "", 0);
    await editor.elementTab(page, "Details");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Policy document");
    await page.getByRole("textbox", { name: /^Description/ }).fill("A signed policy exists.");
    await editor.elementTab(page, "Questions");

    let question = await editor.openQuestion(page, 1);
    await question.getByLabel("Question text *").fill("Is there a policy?");
    await question.getByRole("checkbox", { name: "Required answer" }).check();
    await editor.closeQuestion(page);
    await page.getByRole("spinbutton", { name: "Weight for Is there a policy?" }).fill("2");

    await page.getByRole("button", { name: "Add question", exact: true }).click();
    if (!(await page.getByRole("dialog").count())) await editor.openQuestion(page, 2);
    question = page.getByRole("dialog");
    await question.getByLabel("Question text *").fill("Which option fits best?");
    await question.getByLabel("Answer type").selectOption({ label: "Multiple choice" });
    await question.getByRole("textbox", { name: "Option 1", exact: true }).fill("Not started");
    await question.getByRole("spinbutton", { name: "Option 1 normalized score" }).fill("0");
    await question.getByRole("textbox", { name: "Option 2", exact: true }).fill("Done");
    await question.getByRole("spinbutton", { name: "Option 2 normalized score" }).fill("1");
    await question.getByRole("checkbox", { name: /^Allow N\/A/ }).check();
    await question.getByLabel(/^N\/A score/).fill("0.5");
    await question.getByRole("tab", { name: "Show only when" }).click();
    await question.getByLabel("Show question").selectOption("conditional");
    await editor.closeQuestion(page);

    await page.getByRole("button", { name: "Add question", exact: true }).click();
    if (!(await page.getByRole("dialog").count())) await editor.openQuestion(page, 3);
    question = page.getByRole("dialog");
    await question.getByLabel("Question text *").fill("How mature is it?");
    await question.getByLabel("Answer type").selectOption({ label: "Scale" });
    await editor.closeQuestion(page);
    await page.getByRole("button", { name: "Move question 3 up" }).click();

    await editor.elementTab(page, "Evidence");
    await page.getByRole("button", { name: "Add evidence requirement" }).click();
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Signed policy");
    await page.getByRole("checkbox", { name: "Required for submission" }).check();
  });

  await test.step("delete a practice, add a dimension", async () => {
    await editor.select(page, "Module", "Policy");
    await editor.elementTab(page, "Practices");
    await page.getByRole("button", { name: /^Delete / }).nth(1).click();
    await editor.addDimension(page);
    await editor.select(page, "Dimension", "", 1);
    await editor.elementTab(page, "Details");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Operations");
    await editor.select(page, "Module", "", 1);
    await editor.elementTab(page, "Details");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Daily work");
    await editor.select(page, "Practice", "", 1);
    await editor.elementTab(page, "Details");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Routine checks");
    await editor.elementTab(page, "Questions");
    await (await editor.openQuestion(page, 1)).getByLabel("Question text *").fill("Are checks done?");
    await editor.closeQuestion(page);
  });

  await test.step("scale", async () => {
    await editor.openStep(page, "Scale and scoring");
    await page.getByLabel("Level 1 description").fill("Nothing in place.");
    await page.getByRole("button", { name: "Remove level 5" }).click();
    await page.getByRole("spinbutton", { name: "Weight for Governance" }).fill("2");
  });

  await test.step("target profiles", async () => {
    await editor.openStep(page, "Target profiles");
    await page.getByRole("button", { name: "Add target profiles" }).click();
    await page.getByRole("textbox", { name: "Profile name" }).fill("Small");
    await page.getByLabel("Expected overall maturity level").selectOption({ index: 2 });
    await page.getByRole("button", { name: "Add minimum score" }).click();
    await page.getByLabel("Minimum (%)").fill("40");
    await page.getByLabel("Question 1 text").fill("How large is the organisation?");
    await page.getByRole("textbox", { name: "Question 1, answer 1", exact: true }).fill("Small");
    await page.getByRole("textbox", { name: "Question 1, answer 2", exact: true }).fill("Large");
    await page.getByLabel("Question 1, answer 1 leads to").selectOption({ index: 1 });
  });

  await editor.save(page, false);
  await expect.poll(() => editorApp.saves.length).toBe(1);
  expect(editorApp.saves[0].endpoint).toBe("model");
  expectGolden("build", editorApp.saves[0].payload);
});
