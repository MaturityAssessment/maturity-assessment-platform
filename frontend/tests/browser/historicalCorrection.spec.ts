import { test, expect } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import * as XLSX from "xlsx";
// Opt-in local execution check. Result/model requests use the real read-only
// controllers/repositories. Identity/navigation scaffolding is synthetic.
// Original responses and downloads remain private, outside git.
const cases = JSON.parse(readFileSync(resolve("../docs/scoring-correctness/artifacts/historical-apply-2026-12-13/browser-expectations.json"), "utf8"));
const privateDirectory = process.env.SCORING_HISTORICAL_PRIVATE_DIR || "/tmp/scoring-local-apply-2026-12-13";
const publicDirectory = resolve("../docs/scoring-correctness/artifacts/historical-apply-2026-12-13");
test.describe("authorized local historical correction", () => {
  test.skip(process.env.SCORING_HISTORICAL_VERIFY !== "1", "Requires corrected local database and read-only verification bridge");
  for (const reference of cases) test(`assessment ${reference.id}: actual database result, visible page and downloads`, async ({ page, context, request, baseURL }) => {
    test.setTimeout(90_000);
    const errors: string[] = [], unexpected: string[] = [], actualRequests: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const response = await request.get(`http://127.0.0.1:3191/api/v1/assessments/${reference.id}`);
    expect(response.status()).toBe(200);
    const actual = await response.json();
    expect(actual.overallNormalizedScore).toBe(reference.apiNormalized);
    expect(actual.overallPercentageScore).toBe(reference.apiPercentage);
    const actor = { id: actual.userId, name: "Historical verification", email: "verification@example.test", role: "CURATOR", approvalStatus: "APPROVED", organizationId: actual.assessedOrganizationId, organizationName: "Local verification", organizationAccess: "ACTIVE", organizationAdministrator: true, helpBalloonsEnabled: false, completedHelpTours: {}, dismissedHelpTourPrompts: {} };
    await context.addCookies([{ name: "maturity_locale", value: "en", url: baseURL! }]);
    await context.addInitScript(() => { localStorage.setItem("assessment_test_token", "test"); localStorage.setItem("assessment_test_refresh_token", "test"); });
    await context.route("**/api/**", async route => {
      const req = route.request(), path = new URL(req.url()).pathname.replace(/^.*\/api\/v1/, "");
      if (req.method() !== "GET") { unexpected.push(`${req.method()} ${path}`); await route.fulfill({ status: 500, body: "GET only" }); return; }
      if (path === `/assessments/${reference.id}` || path === `/maturity-model/${reference.modelId}`) {
        const live = await request.get(`http://127.0.0.1:3191/api/v1${path}`);
        expect(live.status()).toBe(200); actualRequests.push(path); await route.fulfill({ response: live }); return;
      }
      let body: unknown;
      if (path === "/user/me") body = actor;
      else if (path.endsWith("/collaboration")) body = { assignments: [], eligiblePeople: [], invitations: [], practices: [] };
      else if (path.endsWith("/logs")) body = { entries: [] };
      else if (path === "/assessments/visible") body = [actual];
      else if (path === "/campaign-assignments") body = [];
      else { unexpected.push(path); await route.fulfill({ status: 500, body: "Unexpected route" }); return; }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    });
    await page.goto(`assessment?draftId=${reference.id}&tab=results`);
    await expect(page.getByRole("heading", { level: 1, name: reference.awardName, exact: true })).toBeVisible();
    await expect(page.getByText(`${reference.display.toFixed(1)} / ${reference.scaleMaximum}`, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Item score distribution", exact: true })).toBeVisible();
    await expect(page.getByText(`${reference.scoredQuestions} scored`, { exact: true })).toBeVisible();
    await expect(page.locator(".recharts-cartesian-axis-tick-value").filter({ hasText: "0–<20%" })).toBeVisible();
    await expect(page.locator(".recharts-cartesian-axis-tick-value").filter({ hasText: "80–100%" })).toBeVisible();
    await mkdir(join(privateDirectory, "browser"), { recursive: true });
    await page.screenshot({ path: join(privateDirectory, "browser", `assessment-${reference.id}.png`), fullPage: true });
    if (reference.id === 560) await page.getByLabel("Question score distribution bar chart").screenshot({ path: join(publicDirectory, "assessment-560-corrected-chart.png") });
    const files: Record<string, string> = {};
    for (const format of ["xlsx", "pdf"]) {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: format === "xlsx" ? "Export XLSX" : /PDF/i, exact: format === "xlsx" }).click();
      const path = join(privateDirectory, "browser", `assessment-${reference.id}.${format}`);
      await (await download).saveAs(path);
      const bytes = await readFile(path); files[format] = createHash("sha256").update(bytes).digest("hex");
      if (format === "pdf") { expect(bytes.subarray(0, 4).toString()).toBe("%PDF"); continue; }
      const workbook = XLSX.read(bytes, { type: "buffer" });
      const summary = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets.Results, { header: 1 });
      expect(summary.find(row => row[0] === "Overall normalized score (0–1)")![1]).toBe(reference.apiNormalized);
      const dimensions = XLSX.utils.sheet_to_json<any>(workbook.Sheets.Dimensions);
      expect(dimensions.map(row => row["Visible questions"])).toEqual(reference.dimensionQuestionCounts);
      const distribution = XLSX.utils.sheet_to_json<any>(workbook.Sheets["Score distribution"]);
      expect(distribution.map(row => row["Scored items"])).toEqual(reference.histogram);
      const completion = XLSX.utils.sheet_to_json<any>(workbook.Sheets.Completion);
      expect(completion).toHaveLength(reference.elementCount);
      expect(completion.find(row => row.Type === "global")["Exact normalized score"]).toBe(actual.elementResults.find((e: any) => e.elementType === "global").exactScore);
    }
    expect(actualRequests).toContain(`/assessments/${reference.id}`); expect(actualRequests).toContain(`/maturity-model/${reference.modelId}`);
    expect(errors).toEqual([]); expect(unexpected).toEqual([]);
    await writeFile(join(publicDirectory, `browser-${reference.id}.json`), JSON.stringify({ status: "PASS", assessmentId: reference.id, actualDatabaseRequests: actualRequests, displayedScore: `${reference.display.toFixed(1)} / ${reference.scaleMaximum}`, award: reference.award, scoredQuestions: reference.scoredQuestions, histogram: reference.histogram, elementCount: reference.elementCount, downloadSha256: files, noBrowserErrors: true, noMutationRequests: true }, null, 2) + "\n");
  });
});
