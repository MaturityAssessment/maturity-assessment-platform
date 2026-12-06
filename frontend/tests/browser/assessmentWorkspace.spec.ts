import type { Page } from "@playwright/test";
import { test, expect } from "./assessment.fixture";

const nextStep = (page: Page) => page.getByRole("region", { name: "Next step", exact: true });
const practice = (page: Page, id = 10) => page.locator(`[data-practice-key="practice-${id}"]`);

async function answerYes(page: Page, id = 10) {
  const section = practice(page, id);
  await expect(section.getByRole("radio", { name: "Yes", exact: true })).toBeEnabled();
  await section.getByText("Yes", { exact: true }).click();
}

test("contents and the closed rail distinguish repeated module codes across dimensions", async ({ page, assessmentApp }) => {
  assessmentApp.model.dimensions[1].modules.push({ code: "HIDDEN", name: "Hidden module", visible: false, practices: [] });
  await page.goto("assessment/D1/M1?draftId=41");
  await page.getByRole("button", { name: "Show contents", exact: true }).click();
  await expect(page.getByRole("button", { name: /Hidden module/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show practices of Operations module", exact: true }).click();
  await expect(page.getByRole("button", { name: "Hide practices of Governance module", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide practices of Operations module", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Module 1, Operations module,/ }).click();
  await expect(page).toHaveURL(/\/assessment\/D2\/M1\?draftId=41$/);
  await expect(page.getByRole("heading", { name: "Operations module", exact: true })).toBeVisible();
  const rail = page.getByRole("navigation", { name: "Contents, closed", exact: true });
  await expect(rail.getByRole("button", { name: /^Practice 20,/ })).toBeVisible();
  await expect(rail.getByRole("button", { name: /^Practice 10,/ })).toHaveCount(0);
  await rail.getByRole("button", { name: /^Practice 20,/ }).click();
  await expect(page).toHaveURL(/\/assessment\/D2\/M1\/P1\?draftId=41$/);
  await expect(rail.getByRole("button", { name: /^Practice 20,/ })).toHaveAttribute("aria-current", "step");
});

for (const width of [1440, 375]) {
  test(`shared save errors retain Retry after navigation and recover editing (${width}px)`, async ({ page, assessmentApp }) => {
    await page.setViewportSize({ width, height: 900 });
    assessmentApp.assessment.shared = true;
    assessmentApp.failSaves = true;
    await page.goto("assessment/D1/M1/P1?draftId=41");
    await answerYes(page);
    await expect(page.getByText("Changes not saved", { exact: true })).toBeVisible();
    await nextStep(page).getByRole("button", { name: "Next practice", exact: true }).click();
    await expect(page).toHaveURL(/\/P2\?draftId=41$/);
    await expect(practice(page, 11).getByRole("radio").first()).toBeDisabled();
    const retry = page.getByRole("button", { name: "Retry", exact: true });
    await expect(retry).toBeVisible();
    const failedCount = assessmentApp.saves.length;
    await retry.click();
    await expect.poll(() => assessmentApp.saves.length).toBeGreaterThan(failedCount);
    await expect(page.getByText("Changes not saved", { exact: true })).toBeVisible();
    expect(assessmentApp.releases).toEqual([]);
    expect(assessmentApp.lease?.practiceId).toBe(10);
    assessmentApp.failSaves = false;
    await retry.click();
    await expect(practice(page, 11).getByRole("radio").first()).toBeEnabled();
    expect(assessmentApp.releases).toContain(10);
    expect(assessmentApp.lease?.practiceId).toBe(11);
    expect(assessmentApp.assessment.questionEvaluations?.D1_M1_10_100.response).toBe(1);
    await expect(page.getByText("Changes not saved", { exact: true })).toHaveCount(0);
  });
}

test("contents pinning, keyboard and pointer resizing persist and can be reset", async ({ page }) => {
  await page.goto("assessment/D1/M1?draftId=41");
  await page.getByRole("button", { name: "Show contents", exact: true }).click();
  const close = page.getByRole("button", { name: "Close contents", exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Show contents", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Show contents", exact: true }).click();
  await page.getByRole("button", { name: "Keep beside the page", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Contents", exact: true });
  const resize = page.getByRole("separator", { name: "Resize contents", exact: true });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(panel).toBeVisible();
  await resize.focus();
  await page.keyboard.press("ArrowRight");
  await expect(panel).toHaveCSS("width", "336px");
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expect(resize).toHaveAttribute("aria-valuenow", "480");
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowLeft");
  await expect(resize).toHaveAttribute("aria-valuenow", "240");
  const handle = (await resize.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 100);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 96, handle.y + 100, { steps: 4 });
  await page.mouse.up();
  await expect(resize).toHaveAttribute("aria-valuenow", "336");
  await page.reload();
  await expect(panel).toHaveCSS("width", "336px");
  await resize.dblclick({ position: { x: 4, y: 100 } });
  await expect(panel).toHaveCSS("width", "320px");
  await panel.getByRole("button", { name: /^Practice 10,/ }).click();
  await expect(page).toHaveURL(/\/P1\?draftId=41$/);
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "Stop keeping beside the page", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Show contents", exact: true })).toBeVisible();
});

test("contents remain usable when browser storage is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    const write = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key.startsWith("assessment.contents.")) throw new DOMException("Storage blocked", "SecurityError");
      return read.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("assessment.contents.")) throw new DOMException("Storage blocked", "SecurityError");
      write.call(this, key, value);
    };
  });
  await page.goto("assessment/D1/M1?draftId=41");
  await page.getByRole("button", { name: "Show contents", exact: true }).click();
  await page.getByRole("button", { name: "Keep beside the page", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const resize = page.getByRole("separator", { name: "Resize contents", exact: true });
  await expect(resize).toHaveAttribute("aria-valuenow", "320");
  await resize.focus();
  await page.keyboard.press("ArrowRight");
  await expect(resize).toHaveAttribute("aria-valuenow", "336");
  await page.getByRole("button", { name: "Hide contents", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show contents", exact: true })).toBeVisible();
});

test("the mobile drawer contains focus, closes with Escape, and closes after navigation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("assessment/D1/M1/P1?draftId=41");
  const launcher = page.getByRole("button", { name: "All practices", exact: true });
  await launcher.click();
  const dialog = page.getByRole("dialog");
  const close = page.getByRole("button", { name: "Close contents", exact: true });
  await expect(close).toBeFocused();
  await expect(page.getByRole("button", { name: "Keep beside the page", exact: true })).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();
  await launcher.click();
  await page.getByRole("button", { name: /Module 1, Operations module,/ }).click();
  await expect(page).toHaveURL(/\/assessment\/D2\/M1\?draftId=41$/);
  await expect(dialog).toHaveCount(0);
});

test("guidance toggles in the card and clearing an answer survives saving and reloading", async ({ page, assessmentApp }) => {
  await page.goto("assessment/D1/M1/P1?draftId=41");
  const section = practice(page);
  const guidance = section.getByRole("button", { name: "How to answer", exact: true });
  await expect(section.getByText("Read the policy for practice 10.", { exact: true })).toHaveCount(0);
  await guidance.click();
  await expect(guidance).toHaveAttribute("aria-expanded", "true");
  const contentId = await guidance.getAttribute("aria-controls");
  await expect(page.locator(`[id="${contentId}"]`)).toContainText("Read the policy for practice 10.");
  await guidance.click();
  await expect(guidance).toHaveAttribute("aria-expanded", "false");
  await expect(section.getByText("Read the policy for practice 10.", { exact: true })).toHaveCount(0);
  await answerYes(page);
  await expect(section.getByRole("img", { name: "Answered", exact: true })).toBeVisible();
  await expect.poll(() => assessmentApp.assessment.questionEvaluations?.D1_M1_10_100?.response).toBe(1);
  await section.getByRole("button", { name: "Clear answer", exact: true }).click();
  await expect(section.getByRole("radio").first()).not.toBeChecked();
  await expect(section.getByRole("img", { name: "Question 1", exact: true })).toBeVisible();
  await expect(nextStep(page)).toContainText("0 of 1 answered");
  await expect.poll(() => assessmentApp.assessment.questionEvaluations?.D1_M1_10_100).toBeUndefined();
  await page.reload();
  await expect(section.getByRole("radio").first()).not.toBeChecked();
  await expect(section.getByRole("img", { name: "Question 1", exact: true })).toBeVisible();
});

test("split evidence actions add, inspect, unlink, and reuse one practice attachment", async ({ page, assessmentApp }) => {
  await page.goto("assessment/D1/M1/P1?draftId=41");
  const card = practice(page).getByRole("article");
  const add = card.getByRole("button", { name: "Add evidence", exact: true });
  const url = "https://example.test/policy";
  await add.click();
  let dialog = page.getByRole("dialog", { name: "Evidence for this question", exact: true });
  await dialog.getByRole("combobox", { name: "Evidence type", exact: true }).selectOption("link");
  await dialog.getByLabel("HTTPS link", { exact: true }).fill(url);
  await dialog.getByLabel(/^Evidence date/).fill("2026-01-01");
  await dialog.getByRole("button", { name: "Add evidence", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const link = card.getByRole("button", { name: url, exact: true });
  await expect(link).toBeVisible();
  await expect(add).toBeFocused();
  await expect.poll(() => assessmentApp.assessment.evidence?.length).toBe(1);
  await link.click();
  dialog = page.getByRole("dialog", { name: "Linked practice evidence", exact: true });
  await expect(dialog.getByRole("link", { name: "Open link", exact: true })).toHaveAttribute("href", url);
  await dialog.getByRole("button", { name: "Remove reference", exact: true }).click();
  await expect(link).toHaveCount(0);
  await expect.poll(() => assessmentApp.assessment.evidence?.[0].referencedQuestionIds).toEqual([]);
  expect(assessmentApp.assessment.evidence).toHaveLength(1);
  await add.click();
  dialog = page.getByRole("dialog", { name: "Evidence for this question", exact: true });
  await dialog.getByRole("button", { name: "Use existing", exact: true }).click();
  await dialog.getByRole("checkbox", { name: url, exact: true }).check();
  await dialog.getByRole("button", { name: "Save references", exact: true }).click();
  await expect(link).toBeVisible();
  await expect.poll(() => assessmentApp.assessment.evidence?.[0].referencedQuestionIds).toEqual([100]);
  expect(assessmentApp.assessment.evidence).toHaveLength(1);
});

test("read-only evidence can be inspected without offering upload or reference changes", async ({ page, assessmentApp }) => {
  assessmentApp.assessment.status = "PENDING_REVIEW";
  assessmentApp.assessment.permissions!.canEditResponses = false;
  assessmentApp.assessment.evidence = [{ id: 1, assessmentId: 41, practiceId: 10,
    referencedQuestionIds: [100], evidenceType: "URL", url: "https://example.test/policy",
    description: "Policy", collectedAt: "2026-01-01", createdAt: "2026-01-01T10:00:00Z" }];
  await page.goto("assessment/D1/M1/P1?draftId=41");
  const card = practice(page).getByRole("article");
  await expect(card.getByRole("button", { name: "Add evidence", exact: true })).toHaveCount(0);
  await card.getByRole("button", { name: "https://example.test/policy", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Linked practice evidence", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove reference", exact: true })).toHaveCount(0);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test("the next bar starts a module, advances practices and modules, then returns to overview", async ({ page }) => {
  await page.goto("assessment/D1/M1?draftId=41");
  await expect(nextStep(page)).toContainText("Start with");
  await expect(nextStep(page)).toContainText("Practice 10");
  await nextStep(page).getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/M1\/P1\?draftId=41$/);
  await nextStep(page).getByRole("button", { name: "Next practice", exact: true }).click();
  await expect(page).toHaveURL(/\/M1\/P2\?draftId=41$/);
  await nextStep(page).getByRole("button", { name: "Next module", exact: true }).click();
  await expect(page).toHaveURL(/\/M2\?draftId=41$/);
  await nextStep(page).getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/M2\/P1\?draftId=41$/);
  await nextStep(page).getByRole("button", { name: "Back to overview", exact: true }).click();
  await expect(page).toHaveURL(/\/assessment\?draftId=41&tab=overview$/);
});

test("module continuation prioritizes flagged answers over an earlier unanswered practice", async ({ page, assessmentApp }) => {
  assessmentApp.assessment.status = "CHANGES_REQUESTED";
  assessmentApp.assessment.questionEvaluations = {
    D1_M1_11_110: { responseKey: "D1_M1_11_110", questionId: 110, response: 1,
      validationStatus: "FLAGGED", reviewerNote: "Explain this answer" },
  };
  await page.goto("assessment/D1/M1?draftId=41");
  await expect(nextStep(page)).toContainText("Practice 11");
  await nextStep(page).getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/M1\/P2\?draftId=41$/);
});

test("a completed module offers the next module", async ({ page, assessmentApp }) => {
  assessmentApp.assessment.questionEvaluations = Object.fromEntries([10, 11].map(id => {
    const responseKey = `D1_M1_${id}_${id * 10}`;
    return [responseKey, { responseKey, questionId: id * 10, response: 1 }];
  }));
  await page.goto("assessment/D1/M1?draftId=41");
  await expect(nextStep(page)).toContainText("Module complete");
  await nextStep(page).getByRole("button", { name: "Next module", exact: true }).click();
  await expect(page).toHaveURL(/\/M2\?draftId=41$/);
});

test("a locked module offers an available practice and keeps locked practice links disabled", async ({ page, assessmentApp }) => {
  assessmentApp.model.dimensions[0].modules[1].prerequisiteModuleCodes = ["M1"];
  await page.goto("assessment/D1/M2?draftId=41");
  await expect(page.getByText("Module locked", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Practice 12/ })).toBeDisabled();
  await expect(nextStep(page)).toContainText("Your next practice");
  await expect(nextStep(page)).toContainText("Practice 10");
  await nextStep(page).getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/M1\/P1\?draftId=41$/);
});

test("reading another shared module offers the viewer's assigned practice", async ({ page, assessmentApp }) => {
  assessmentApp.assessment.shared = true;
  assessmentApp.assessment.permissions!.assignedModuleIds = [102];
  await page.goto("assessment/D1/M1?draftId=41");
  await expect(nextStep(page)).toContainText("Your next practice");
  await expect(nextStep(page)).toContainText("Practice 12");
  await nextStep(page).getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/M2\/P1\?draftId=41$/);
  await expect(practice(page, 12).getByRole("radio").first()).toBeEnabled();
});

test("teammate presence appears in the header and contents while excluding the viewer", async ({ page, assessmentApp }) => {
  assessmentApp.assessment.shared = true;
  assessmentApp.practices = [
    { practiceId: 20, editorId: 8, editorName: "Maria Silva", revision: 0, expiresAt: "2099-01-01T00:00:00Z" },
    { practiceId: 10, editorId: 7, editorName: "Workspace Tester", revision: 0, expiresAt: "2099-01-01T00:00:00Z" },
  ];
  await page.goto("assessment/D1/M1?draftId=41");
  const presence = page.locator("header").getByRole("img", { name: /Maria Silva/ });
  await expect(presence).toHaveAttribute("aria-label", /Operations module/);
  await expect(presence).not.toHaveAttribute("aria-label", /Workspace Tester/);
  await page.getByRole("button", { name: "Show contents", exact: true }).click();
  await page.getByRole("button", { name: "Show practices of Operations module", exact: true }).click();
  await expect(page.getByRole("button", { name: /Practice 20,.*Maria Silva is answering now/ })).toBeVisible();
});
