import { test, expect, expectGolden, SOURCE_MODEL_ID } from "./modelEditor.fixture";
import { editor } from "./drivers/modelEditorDriver";

test.describe.configure({ timeout: 180_000 });

test("opening every screen of a feature-complete model and saving changes nothing", async ({ page, editorApp }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`curator/maturity-models/${SOURCE_MODEL_ID}/edit`);
  await editor.visitEverything(page);
  await editor.save(page, true);
  await expect.poll(() => editorApp.saves.length).toBe(1);
  expect(editorApp.saves[0].endpoint).toBe("version");
  expectGolden("round-trip", editorApp.saves[0].payload);
});
