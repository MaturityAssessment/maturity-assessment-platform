// Opt-in local read-only verification; exports remain private outside git.
import { readFile, mkdir, writeFile, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import * as XLSX from "xlsx";
import assert from "node:assert/strict";
async function main() {
if (process.env.SCORING_HISTORICAL_VERIFY !== "1") throw new Error("Explicit local historical verification required");
const privateDirectory = process.env.SCORING_HISTORICAL_PRIVATE_DIR || "/tmp/scoring-local-apply-2026-12-13";
const api = JSON.parse(await readFile(join(privateDirectory, "api-results.json"), "utf8"));
await mkdir("node_modules/.cache", { recursive: true });
const cache = await mkdtemp(resolve("node_modules/.cache/historical-campaign-"));
try {
  const bundle = join(cache, "campaign.mjs");
  await build({ entryPoints: [resolve("src/app/curator/campaigns/[id]/campaignResultsExportClient.ts")], bundle: true, packages: "external", platform: "node", format: "esm", outfile: bundle, logLevel: "silent" });
  const { createCampaignResultsWorkbook } = await import(pathToFileURL(bundle).href);
  for (const result of api.campaigns) {
    const response = await fetch(`http://127.0.0.1:3191/api/v1/campaigns/${result.campaignId}`);
    assert.equal(response.status, 200);
    const detail = await response.json();
    const bytes = XLSX.write(createCampaignResultsWorkbook(detail, result, result.scoreScaleMaximum), { type: "buffer", bookType: "xlsx" });
    await writeFile(join(privateDirectory, "browser", `campaign-${result.campaignId}.xlsx`), bytes);
    const workbook = XLSX.read(bytes, { type: "buffer" });
    const summary = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets.Summary, { header: 1 });
    assert.equal(summary.find(row => row[0] === "Overall normalized score (0–1)")![1], result.overallNormalizedScore);
    assert.equal(summary.find(row => row[0] === "Overall display score (1–N)")![1], result.overallAverage);
    assert.equal(summary.find(row => row[0] === "Scale maximum")![1], 5);
    console.log(`Campaign ${result.campaignId}: actual dynamic API -> real XLSX -> canonical/display mean and scale readback passed`);
  }
} finally { await rm(cache, { recursive: true, force: true }); }

}
main().catch(error => { console.error(error); process.exitCode = 1; });
