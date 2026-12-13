import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { test, expect } from "./assessment.fixture";

// Browser API fixture is intentional: it verifies page/export consumers, not persistence.
test("results page and real downloads retain normalized scores, zero and explicit units", async ({ page, assessmentApp }, testInfo) => {
  const scores = [0, 0.5, 0.75, 1];
  assessmentApp.model.levels = Array.from({ length: 5 }, (_, i) => ({ number: i + 1, name: `Level ${i + 1}` }));
  const entries = assessmentApp.model.dimensions.flatMap(d => d.modules.flatMap(m => m.practices.flatMap(p => p.questions.map(q => ({ d, m, p, q })))));
  assessmentApp.assessment = { ...assessmentApp.assessment, status: "COMPLETED", isCompleted: true, overallAverage: 3.25, overallNormalizedScore: 0.5625, overallPercentageScore: 56.25, overallMaturityLevel: "Level 3", overallMaturityLevelNumber: 3,
    questionEvaluations: Object.fromEntries(entries.map(({ d, m, p, q }, i) => { const responseKey = `${d.id}_${m.code}_${p.id}_${q.id}`; return [responseKey, { responseKey, questionId: q.id!, initialScore: scores[i], response: true }]; })),
    elementResults: entries.map(({ d, m, p, q }, i) => ({ elementType: "question", dimensionId: d.id!, moduleCode: m.code ?? null, practiceCode: p.code ?? null, questionCode: q.code ?? null, responseKey: `${d.id}_${m.code}_${p.id}_${q.id}`, name: q.text, state: "computed", normalizedScore: scores[i], exactScore: ["0/1", "1/2", "3/4", "1/1"][i], includedCount: 100, coverage: 100 })),
  };
  await page.goto("assessment?draftId=41&tab=results");
  await expect(page.getByRole("heading", { name: "Item score distribution" })).toBeVisible();
  await expect(page.getByText("4 scored", { exact: true })).toBeVisible();
  await expect(page.locator(".recharts-cartesian-axis-tick-value").filter({ hasText: "0–<20%" })).toBeVisible();
  await expect(page.locator(".recharts-cartesian-axis-tick-value").filter({ hasText: "80–100%" })).toBeVisible();
  await expect(page.getByText("Item scores are normalized; maturity levels are awarded to aggregate results.").first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("normalized-score-distribution.png"), fullPage: true });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export XLSX", exact: true }).click();
  const xlsx = await download;
  await xlsx.saveAs(testInfo.outputPath("results.xlsx"));
  const workbook = XLSX.read(await readFile((await xlsx.path())!), { type: "buffer" });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Answer summary"]);
  expect(rows.map(row => row["Final normalized score (0–1)"])).toEqual(scores);
  expect(rows.map(row => row["Review score units"])).toEqual(Array(4).fill("Normalized (0–1)"));
  const distribution = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets["Score distribution"]);
  expect(distribution.map(row => row["Scored items"])).toEqual([1, 0, 1, 1, 1]);
  const pdfDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /PDF/i }).click();
  const pdf = await pdfDownload;
  await pdf.saveAs(testInfo.outputPath("results.pdf"));
  expect((await readFile((await pdf.path())!)).subarray(0, 4).toString()).toBe("%PDF");
});
