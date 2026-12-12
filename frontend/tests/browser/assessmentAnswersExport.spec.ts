import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import type { Evidence } from "../../src/api/types";
import { test, expect } from "./assessment.fixture";

const exportEvidence = (): Evidence[] => [
  { id: 11, assessmentId: 41, practiceId: 10, evidenceType: "FILE", fileName: "policy.pdf", requirementCode: "policy",
    description: "Approved policy", referencedQuestionIds: [100], createdAt: "2026-01-01", collectedAt: "2026-01-01" },
  { id: 12, assessmentId: 41, practiceId: 11, evidenceType: "FILE", fileName: "policy.pdf",
    description: "Second policy", createdAt: "2026-01-01" },
  { id: 13, assessmentId: 41, practiceId: 10, evidenceType: "URL", url: "https://example.test/policy",
    description: "Published policy", createdAt: "2026-01-01" },
  { id: 14, assessmentId: 41, practiceId: 10, evidenceType: "TEXT", description: "Board approved.\nReviewed annually.", createdAt: "2026-01-01" },
];

for (const format of ["xlsx", "csv", "json"] as const) {
  test(`saved evidence produces a ZIP with ${format}, matching file paths, links and original uploads`, async ({ page, assessmentApp }) => {
    await page.clock.setFixedTime(new Date("2026-12-12T10:00:00Z"));
    assessmentApp.assessment.evidence = exportEvidence();
    assessmentApp.model.dimensions[0].modules[0].practices[0].evidenceRequirements = [
      { code: "policy", name: "Policy document", instructions: "", required: true, format: "FILE" },
    ];
    const requests: number[] = [];
    await page.route("**/api/v1/evidence/*/download", route => {
      expect(route.request().headers()["authorization"]).toBe("Bearer test");
      const id = Number(route.request().url().match(/evidence\/(\d+)/)![1]);
      requests.push(id);
      return route.fulfill({ contentType: "application/octet-stream", body: Buffer.from([37, 80, 68, 70, id]) });
    });
    await page.goto("assessment?draftId=41");
    await page.getByRole("button", { name: "Export answers", exact: true }).click();
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: format === "xlsx" ? "Excel (.xlsx)" : `${format.toUpperCase()} (.${format})` }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe("assessment-review-answers-2026-12-12.zip");
    const zip = await JSZip.loadAsync(await readFile((await download.path())!));
    const reportName = `assessment-review-answers-2026-12-12.${format}`;
    expect(Object.values(zip.files).filter(file => !file.dir).map(file => file.name).sort()).toEqual([
      reportName, "evidence/index.csv", "evidence/policy.pdf", "evidence/policy (2).pdf", "evidence/Additional evidence.txt",
    ].sort());
    expect(await zip.file("evidence/policy.pdf")!.async("uint8array")).toEqual(new Uint8Array([37, 80, 68, 70, 11]));
    expect(await zip.file("evidence/policy (2).pdf")!.async("uint8array")).toEqual(new Uint8Array([37, 80, 68, 70, 12]));
    expect(await zip.file("evidence/Additional evidence.txt")!.async("string")).toBe("Board approved.\nReviewed annually.");
    expect(await zip.file("evidence/index.csv")!.async("string")).toContain("https://example.test/policy");
    if (format === "json") {
      const document = JSON.parse(await zip.file(reportName)!.async("string"));
      const practice = document.dimensions[0].modules[0].practices[0];
      expect(practice.questions[0].evidence).toContain("Policy document: evidence/policy.pdf");
      expect(practice.evidence[0]).toMatchObject({ indicator: "Policy document", source: "evidence/policy.pdf" });
      expect(practice.evidence[1].source).toBe("https://example.test/policy");
    } else {
      const bytes = await zip.file(reportName)!.async("uint8array");
      const workbook = XLSX.read(bytes, { type: "array" });
      const rows = XLSX.utils.sheet_to_json<Record<string, string>>(workbook.Sheets.Answers || workbook.Sheets[workbook.SheetNames[0]]);
      expect(rows[0].Evidence).toContain("Policy document: evidence/policy.pdf");
      expect(rows[1].Evidence).toContain("evidence/policy (2).pdf");
      if (format === "xlsx") {
        expect(workbook.SheetNames).toEqual(["Answers", "Assessment", "Evidence"]);
        expect(XLSX.utils.sheet_to_json(workbook.Sheets.Evidence)).toHaveLength(4);
      }
    }
    expect(requests.sort()).toEqual([11, 12]);
  });
}

test("an evidence download failure returns no partial archive and can be retried", async ({ page, assessmentApp }) => {
  assessmentApp.assessment.evidence = [exportEvidence()[0]];
  let fails = true;
  await page.route("**/api/v1/evidence/11/download", route => route.fulfill({
    status: fails ? 403 : 200, contentType: "application/octet-stream", body: fails ? "" : Buffer.from([37, 80, 68, 70]),
  }));
  await page.goto("assessment?draftId=41");
  const trigger = page.getByRole("button", { name: "Export answers", exact: true });
  let downloads = 0;
  page.on("download", () => { downloads += 1; });
  await trigger.click();
  await page.getByRole("menuitem", { name: "CSV (.csv)" }).click();
  const error = page.getByRole("alert").filter({ hasText: "Answers could not be exported. Please try again." });
  await expect(error).toBeVisible();
  await expect(trigger).toBeEnabled();
  expect(downloads).toBe(0);
  fails = false;
  await trigger.click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "CSV (.csv)" }).click();
  expect((await downloaded).suggestedFilename()).toMatch(/\.zip$/);
  await expect(error).toHaveCount(0);
});

test("empty evidence indicators leave the selected export as a single file", async ({ page, assessmentApp }) => {
  assessmentApp.model.dimensions[0].modules[0].practices[0].evidenceRequirements = [
    { code: "policy", name: "Policy document", instructions: "", required: true, format: "FILE" },
  ];
  await page.goto("assessment?draftId=41");
  await page.getByRole("button", { name: "Export answers", exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "JSON (.json)" }).click();
  expect((await downloaded).suggestedFilename()).toMatch(/\.json$/);
});

for (const format of ["xlsx", "csv", "json"] as const) {
  test(`organization member downloads latest shared answers as ${format}`, async ({ page, assessmentApp }, testInfo) => {
    await page.clock.setFixedTime(new Date("2026-12-12T10:00:00Z"));
    assessmentApp.assessment.shared = true;
    assessmentApp.assessment.assessedOrganizationId = 1;
    assessmentApp.assessment.assessedOrganizationName = "Test organization";
    assessmentApp.user.organizationAdministrator = false;
    assessmentApp.assessment.permissions = { canManage: false, canSubmit: false, canEditResponses: true,
      canRead: true, canDelete: false, assignedModuleIds: [101] };
    await page.goto("assessment?draftId=41");
    const trigger = page.getByRole("button", { name: "Export answers", exact: true });
    await expect(trigger).toBeEnabled();
    // Another teammate saves after the dashboard was opened.
    assessmentApp.assessment.questionEvaluations = {
      D2_M1_20_200: { responseKey: "D2_M1_20_200", questionId: 200, response: 0, respondentJustification: 'Política, "aprovada"\nAnualmente' },
    };
    await trigger.click();
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: format === "xlsx" ? "Excel (.xlsx)" : `${format.toUpperCase()} (.${format})` }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe(`assessment-review-answers-2026-12-12.${format}`);
    await download.saveAs(testInfo.outputPath(download.suggestedFilename()));
    const bytes = await readFile((await download.path())!);
    if (format === "json") {
      const data = JSON.parse(bytes.toString("utf8"));
      expect(data.assessment.organization).toBe("Test organization");
      expect(data.dimensions).toHaveLength(2);
      expect(data.dimensions[1].modules[0].practices[0].questions[0]).toMatchObject({
        question: "Question 20?", answer: "No", justification: 'Política, "aprovada"\nAnualmente',
      });
      expect(JSON.stringify(data)).not.toMatch(/responseKey|questionId|choiceIndex|organizationId/);
    } else {
      const workbook = XLSX.read(bytes, { type: "buffer" });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]]);
      expect(rows).toHaveLength(4);
      expect(rows[3]).toMatchObject({ Question: "Question 20?", Answer: "No", Justification: 'Política, "aprovada"\nAnualmente' });
      expect(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 })[0])
        .toEqual(["Dimension", "Module", "Practice", "Question", "Answer", "Justification", "Evidence"]);
      if (format === "xlsx") {
        expect(workbook.SheetNames).toEqual(["Answers", "Assessment"]);
        expect(workbook.Sheets.Answers["!autofilter"]).toBeDefined();
        const styled = await new ExcelJS.Workbook().xlsx.load(new Uint8Array(bytes).buffer);
        const answers = styled.getWorksheet("Answers")!;
        expect(answers.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
        expect(answers.getCell("D2").alignment.wrapText).toBe(true);
        expect(answers.getCell("D1").font.bold).toBe(true);
        expect(answers.getCell("E5").value).toBe("No");
      }
    }
    await expect(trigger).toBeEnabled();
    await expect(page.getByRole("menu")).toHaveCount(0);
  });
}

test("the small export menu fits mobile, supports the keyboard and works for completed assessments", async ({ page, assessmentApp }, testInfo) => {
  assessmentApp.assessment.status = "COMPLETED";
  assessmentApp.assessment.isCompleted = true;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("assessment?draftId=41");
  const trigger = page.getByRole("button", { name: "Export answers", exact: true });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const menuElement = page.getByRole("menu");
  await expect(menuElement).toBeFocused();
  await expect(menuElement).toHaveAttribute("aria-activedescendant", await page.getByRole("menuitem", { name: "Excel (.xlsx)" }).getAttribute("id") as string);
  await page.keyboard.press("ArrowDown");
  await expect(menuElement).toHaveAttribute("aria-activedescendant", await page.getByRole("menuitem", { name: "CSV (.csv)" }).getAttribute("id") as string);
  const menu = await page.getByRole("menu").boundingBox();
  expect(menu!.x).toBeGreaterThanOrEqual(0);
  expect(menu!.x + menu!.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: testInfo.outputPath("export-mobile.png") });
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await trigger.click();
  await page.screenshot({ path: testInfo.outputPath("export-desktop.png") });
});

test("an access failure produces no download and allows retry", async ({ page }) => {
  await page.goto("assessment?draftId=41");
  const trigger = page.getByRole("button", { name: "Export answers", exact: true });
  await expect(trigger).toBeEnabled();
  let downloads = 0;
  page.on("download", () => { downloads += 1; });
  await page.route("**/api/v1/assessments/41", route => route.fulfill({ status: 403, contentType: "application/json", body: "{}" }));
  await trigger.click();
  await page.getByRole("menuitem", { name: "JSON (.json)" }).click();
  const error = page.getByRole("alert").filter({ hasText: "Answers could not be exported. Please try again." });
  await expect(error).toBeVisible();
  await expect(trigger).toBeEnabled();
  expect(downloads).toBe(0);
  await page.unroute("**/api/v1/assessments/41");
  await trigger.click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "JSON (.json)" }).click();
  await downloaded;
  await expect(error).toHaveCount(0);
});
