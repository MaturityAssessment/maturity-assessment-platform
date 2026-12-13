import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import XLSX from "xlsx";
import { buildAssessmentResultsExportData } from "../../../../src/app/assessment/assessmentResultsExport.ts";
import type { AssessmentResultsExportData } from "../../../../src/app/assessment/assessmentResultsExport.ts";

let rendererModule: any;

// Synthetic independent reference: objective 1/2, manual open-answer 3 on 1..5
// => (3-1)/(5-1)=1/2, N/A 13/20=0.65, default 0, withheld absent.
const data: AssessmentResultsExportData = {
  autoEvaluated: false,
  assessmentId: 7, modelName: "Scoring consumer reference", modelVersion: 1, domainName: "Test",
  completedAt: "2026-12-12", respondent: "", overallMaturityLevel: "Managed", overallScore: 3,
  overallNormalizedScore: 0.5, scoreState: "flagForReview", scaleMax: 5, evaluatorInsight: "",
  dimensions: [{ dimensionId: "D", name: "Computed dimension", score: 3, normalizedScore: 0.5, maturityLevel: "Managed", scoreState: "computed", questionCount: 4, differenceFromOverall: 0 },
    { dimensionId: "W", name: "Withheld dimension", score: null, normalizedScore: null, maturityLevel: "", scoreState: "withheld", questionCount: 1, differenceFromOverall: null }],
  scoreDistribution: [{ lowerBound: 0, upperBound: 0.2, name: "0–<20%", count: 1, percentage: 25 }, { lowerBound: 0.4, upperBound: 0.6, name: "40–<60%", count: 2, percentage: 50 }, { lowerBound: 0.6, upperBound: 0.8, name: "60–<80%", count: 1, percentage: 25 }],
  answers: [
    { responseKey: "objective", dimension: "D", module: "M", practice: "P", questionCode: "Q1", question: "Objective half", questionType: "numeric", answer: "50", respondentJustification: "", evidence: "", initialScore: 0.5, finalScore: 0.5, initialNormalizedScore: 0.5, finalNormalizedScore: 0.5, scoreUnits: "Normalized (0–1)", scoreState: "computed", reviewStatus: "accepted", evaluatorNote: "" },
    { responseKey: "manual", dimension: "D", module: "M", practice: "P", questionCode: "Q2", question: "Manual midpoint", questionType: "open answer", answer: "Text", respondentJustification: "", evidence: "", initialScore: null, finalScore: 3, initialNormalizedScore: null, finalNormalizedScore: 0.5, scoreUnits: "Maturity scale (1–5)", scoreState: "computed", reviewStatus: "accepted", evaluatorNote: "" },
    { responseKey: "na", dimension: "D", module: "M", practice: "P", questionCode: "Q3", question: "Open N/A", questionType: "open answer", answer: "N/A (Not applicable)", respondentJustification: "", evidence: "", initialScore: 0.65, finalScore: 0.65, initialNormalizedScore: 0.65, finalNormalizedScore: 0.65, scoreUnits: "Normalized (0–1)", scoreState: "computed", reviewStatus: "accepted", evaluatorNote: "" },
    { responseKey: "default", dimension: "D", module: "M", practice: "P", questionCode: "Q4", question: "Hidden default zero", questionType: "boolean", answer: "Not answered", respondentJustification: "", evidence: "", initialScore: null, finalScore: null, initialNormalizedScore: null, finalNormalizedScore: 0, scoreUnits: "Normalized (0–1)", scoreState: "computed", reviewStatus: "not reviewed", evaluatorNote: "" },
  ],
  targetProfileComparison: { status: "NOT_MET", profileName: "Target", requirements: [{ name: "Overall target", elementType: "overall", target: 4, actual: 3, status: "NOT_MET" }, { name: "Dimension target", elementType: "dimension", target: 0.6, actual: 0.5, status: "NOT_MET" }] } as any,
  elementResults: [{ elementType: "dimension", dimensionId: "W", moduleCode: null, practiceCode: null, questionCode: null, responseKey: null, name: "Withheld dimension", state: "withheld", normalizedScore: null, includedCount: 50, coverage: 25 }],
};

test("PDF and XLSX include recorded guidance independently of evaluation mode and omit empty placeholders", async () => {
  const root = resolve(import.meta.dirname, "../../../..");
  const cache = join(root, "node_modules/.cache");
  await mkdir(cache, { recursive: true });
  const temporary = await mkdtemp(join(cache, "issue5-exports-"));
  try {
    const bundle = join(temporary, "exports.mjs");
    await build({ entryPoints: [join(root, "src/app/assessment/assessmentResultsExportClient.tsx")], bundle: true,
      packages: "external", platform: "node", format: "esm", jsx: "automatic", outfile: bundle, logLevel: "silent" });
    const { createAssessmentResultsWorkbook, createAssessmentResultsPdf } = rendererModule ??= await import(pathToFileURL(bundle).href);
    for (const autoEvaluated of [true, false]) for (const content of ["empty", "remarks", "notes", "both"]) {
      const remarks = content === "remarks" || content === "both";
      const notes = content === "notes" || content === "both";
      const sample = { ...data, autoEvaluated, evaluatorInsight: remarks ? "Recorded assessor conclusions" : "  ",
        answers: [{ ...data.answers[0], reviewStatus: autoEvaluated ? "" : "accepted",
          evaluatorNote: notes ? "Recorded question note" : "" }],
      };
      const workbook = createAssessmentResultsWorkbook(sample);
      const summary = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets.Results, { header: 1 });
      assert.equal(summary.some(row => row[0] === "Evaluator recommendations"), remarks);
      const rows = XLSX.utils.sheet_to_json<any>(workbook.Sheets["Answer summary"]);
      assert.equal(rows[0][autoEvaluated ? "Calculated score" : "Final review score"], 0.5);
      assert.equal(rows[0]["Evaluator note"], !autoEvaluated || notes ? (notes ? "Recorded question note" : "") : undefined);
      assert.equal(rows[0]["Review status"], autoEvaluated ? notes ? "Not applicable" : undefined : "accepted");
      const pdfPath = join(temporary, `${autoEvaluated}-${content}.pdf`);
      await writeFile(pdfPath, Buffer.from(await (await createAssessmentResultsPdf(sample)).arrayBuffer()));
      const { stdout: text } = await promisify(execFile)("pdftotext", ["-layout", pdfPath, "-"], { encoding: "utf8" });
      assert.equal(text.includes("Evaluator recommendations"), remarks);
      assert.equal(text.includes("Recorded assessor conclusions"), remarks);
      assert.equal(text.includes("Recorded question note"), notes);
      assert.doesNotMatch(text, /No final evaluator|Not reviewed/);
      assert.match(text, autoEvaluated ? /Calculated score:/ : /Final review score:/);
    }
  } finally { await rm(temporary, { recursive: true, force: true }); }
});

test("real PDF and XLSX preserve numeric units, zeros, flags and withheld values", async () => {
  const root = resolve(import.meta.dirname, "../../../..");
  const cache = process.env.SCORING_COVERAGE_DIR ? resolve(process.env.SCORING_COVERAGE_DIR) : join(root, "node_modules/.cache");
  await mkdir(cache, { recursive: true });
  const temporary = await mkdtemp(join(cache, "scoring-artifacts-"));
  const artifactDir = process.env.SCORING_EVIDENCE_DIR ? resolve(process.env.SCORING_EVIDENCE_DIR) : temporary;
  await mkdir(artifactDir, { recursive: true });
  try {
    const bundle = join(temporary, "exports.mjs");
    await build({ entryPoints: [join(root, "src/app/assessment/assessmentResultsExportClient.tsx")], bundle: true, packages: "external", platform: "node", format: "esm", jsx: "automatic", outfile: bundle, logLevel: "silent" });
    const { createAssessmentResultsWorkbook, createAssessmentResultsPdf } = rendererModule ??= await import(pathToFileURL(bundle).href);
    const workbook = createAssessmentResultsWorkbook(data);
    const workbookPath = join(artifactDir, "consumer-reference.xlsx");
    XLSX.writeFile(workbook, workbookPath);
    const read = XLSX.readFile(workbookPath);
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(read.Sheets["Answer summary"]);
    assert.deepEqual(rows.map(row => row["Final normalized score (0–1)"]), [0.5, 0.5, 0.65, 0]);
    assert.deepEqual(rows.map(row => row["Final review score"]), [0.5, 3, 0.65, ""]);
    assert.equal(rows[1]["Review score units"], "Maturity scale (1–5)");
    assert.equal(rows[2]["Review score units"], "Normalized (0–1)");
    const dimensions = XLSX.utils.sheet_to_json<Record<string, unknown>>(read.Sheets.Dimensions);
    assert.equal(dimensions[1]["Score state"], "withheld");
    assert.equal(dimensions[1]["Normalized score (0–1)"], "");
    const distribution = XLSX.utils.sheet_to_json<Record<string, unknown>>(read.Sheets["Score distribution"]);
    assert.equal(distribution.reduce((sum, row) => sum + Number(row["Scored items"]), 0), 4);
    assert.equal(distribution.reduce((sum, row) => sum + Number(row.Percentage), 0), 1);
    assert.equal(distribution[0]["Normalized score range"], "0–<20%");
    const targetRows = XLSX.utils.sheet_to_json<any[]>(read.Sheets["Target profile"], { header: 1 });
    assert.deepEqual(targetRows[5].slice(0, 5), ["Overall target", "overall", 4, 3, "Not met"]);
    assert.deepEqual(targetRows[6].slice(0, 5), ["Dimension target", "dimension", "60%", "50%", "Not met"]);
    const pdfPath = join(artifactDir, "consumer-reference.pdf");
    await writeFile(pdfPath, Buffer.from(await (await createAssessmentResultsPdf(data)).arrayBuffer()));
    const { stdout: text } = await promisify(execFile)("pdftotext", ["-layout", pdfPath, "-"], { encoding: "utf8" });
    await writeFile(join(artifactDir, "consumer-reference-pdf.txt"), text);
    assert.match(text, /Normalized score: 50%/);
    assert.match(text, /Final review score: 0\.50\s*·\s*Normalized \(0–1\)/);
    assert.match(text, /Final review score: 3\s*·\s*Maturity scale \(1–5\)/);
    assert.match(text, /Normalized score: 65%/);
    assert.match(text, /Normalized score: 0%/);
    assert.match(text, /Withheld dimension/);
    assert.match(text, /flagForReview/);
    assert.match(text, /Overall target: minimum level 4; actual level 3/);
    assert.match(text, /Dimension target: minimum 60%; actual 50%/);
    assert.doesNotMatch(text, /0\.50\s*\/\s*5/);
  } finally {
    if (!process.env.SCORING_COVERAGE_DIR) await rm(temporary, { recursive: true, force: true });
  }
});


test("real campaign XLSX keeps canonical dimensions and recorded participation states", async () => {
  const root = resolve(import.meta.dirname, "../../../..");
  const cache = process.env.SCORING_COVERAGE_DIR ? resolve(process.env.SCORING_COVERAGE_DIR) : join(root, "node_modules/.cache");
  await mkdir(cache, { recursive: true });
  const temporary = await mkdtemp(join(cache, "scoring-campaign-"));
  try {
    const bundle = join(temporary, "campaign.mjs");
    await build({ entryPoints: [join(root, "src/app/curator/campaigns/[id]/campaignResultsExportClient.ts")], bundle: true, packages: "external", platform: "node", format: "esm", outfile: bundle, logLevel: "silent" });
    const { createCampaignResultsWorkbook } = await import(pathToFileURL(bundle).href);
    const campaign = { name: "Consumer reference", maturityModelName: "Model", maturityModelVersion: 1, participants: [] };
    const results = { overallAverage: 1, overallNormalizedScore: 0, scoreScaleMaximum: 5, participants: [{ assessmentId: 1, scoreState: "flagForReview", overallScore: 1, overallMaturityLevel: "First", targetStatus: "NOT_EVALUATED" }, { assessmentId: 2, scoreState: "withheld", overallScore: null }], maturityLevels: [{ maturityLevel: "First", participantCount: 1, percentage: 100 }], dimensions: [{ dimensionName: "Zero dimension", averageScore: 1, averageNormalizedScore: 0, minNormalizedScore: 0, maxNormalizedScore: 0, targetNormalizedScore: 0.5, withheldResultCount: 1, unavailableResultCount: 0, responseCount: 1 }] };
    // Recorded result metadata identifies the calculation scale, even if a caller
    // retained an unrelated/current-model fallback value.
    const workbook = createCampaignResultsWorkbook(campaign, results, 9);
    const bytes = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    const read = XLSX.read(bytes);
    const summary = XLSX.utils.sheet_to_json<any[]>(read.Sheets.Summary, { header: 1 });
    assert.equal(summary.find(row => row[0] === "Overall normalized score (0–1)")![1], 0);
    assert.equal(summary.find(row => row[0] === "Overall display score (1–N)")![1], 1);
    assert.equal(summary.find(row => row[0] === "Scale maximum")![1], 5);
    const dimensions = XLSX.utils.sheet_to_json<Record<string, unknown>>(read.Sheets.Dimensions);
    assert.equal(dimensions[0]["Average normalized score (0–1)"], 0);
    assert.equal(dimensions[0]["Target normalized score (0–1)"], 0.5);
    assert.equal(dimensions[0]["Average display score (1–N)"], 1);
    assert.equal(dimensions[0]["Scale maximum"], 5);
    const participants = XLSX.utils.sheet_to_json<Record<string, unknown>>(read.Sheets.Assignments);
    assert.equal(participants[0]["Score state"], "flagForReview");
    assert.equal(participants[0]["Final score"], 1);
    assert.equal(participants[0]["Scale maximum"], 5);
    assert.equal(participants[0]["Target outcome"], "NOT_EVALUATED");
    assert.equal(participants[1]["Score state"], "withheld");
    assert.equal(participants[1]["Final score"], "Withheld");
    if (process.env.SCORING_EVIDENCE_DIR) await writeFile(resolve(process.env.SCORING_EVIDENCE_DIR, "campaign-reference.xlsx"), bytes);
  } finally { if (!process.env.SCORING_COVERAGE_DIR) await rm(temporary, { recursive: true, force: true }); }
});


test("original model 894 consumer files agree with independently worked raw-input references", async () => {
  const root = resolve(import.meta.dirname, "../../../..");
  const input = JSON.parse(await readFile(join(root, "../docs/scoring-correctness/reference/model-894-assessments-560-562.json"), "utf8"));
  const expected = JSON.parse(await readFile(join(root, "../docs/scoring-correctness/reference/model-894-expected.json"), "utf8"));
  const model = { ...input.model, name: "Model 894 v1", description: "Sanitized regression reference", isActive: true, dimensions: input.model.dimensions.map((dimension: any) => ({ ...dimension, id: dimension.code, modules: dimension.modules.map((module: any) => ({ ...module, practices: module.practices.map((practice: any) => ({ ...practice, questions: practice.questions.map((question: any) => ({ ...question, choices: JSON.parse(question.choiceOptions) })) })) })) })) };
  const steps = model.dimensions.flatMap((dimension: any) => dimension.modules.flatMap((module: any) => module.practices.map((practice: any) => ({ key: String(practice.id), dimension, module, practice }))));
  const dimensionQuestionCounts = model.dimensions.map((dimension: any) => dimension.modules.reduce((total: number, module: any) => total + module.practices.reduce((count: number, practice: any) => count + practice.questions.length, 0), 0));
  assert.deepEqual(dimensionQuestionCounts, [5, 6, 4]);
  const cache = process.env.SCORING_COVERAGE_DIR ? resolve(process.env.SCORING_COVERAGE_DIR) : join(root, "node_modules/.cache");
  await mkdir(cache, { recursive: true });
  const temporary = await mkdtemp(join(cache, "scoring-894-"));
  const artifactDir = process.env.SCORING_EVIDENCE_DIR ? resolve(process.env.SCORING_EVIDENCE_DIR) : temporary;
  await mkdir(artifactDir, { recursive: true });
  try {
    const bundle = join(temporary, "exports.mjs");
    await build({ entryPoints: [join(root, "src/app/assessment/assessmentResultsExportClient.tsx")], bundle: true, packages: "external", platform: "node", format: "esm", jsx: "automatic", outfile: bundle, logLevel: "silent" });
    const { createAssessmentResultsWorkbook, createAssessmentResultsPdf } = rendererModule ??= await import(pathToFileURL(bundle).href);
    for (const [index, reference] of expected.assessments.entries()) {
      const original = input.assessments.find((item: any) => item.id === reference.assessmentId);
      // Derive individual expected scores from original authored option identity,
      // independently of fixture result snapshots and consumer transformations.
      const originalQuestionScores = steps.flatMap((step: any) => step.practice.questions.map((question: any) => {
        const response = original.responses.find((item: any) => item.questionId === question.id);
        return { code: question.code, score: question.choices[response.choiceIndex].score };
      }));
      assert.deepEqual(reference.elements.filter((element: any) => element.type === "question").map((element: any) => element.score.value), originalQuestionScores.map((item: any) => item.score));
      const global = reference.elements.find((item: any) => item.type === "global");
      assert.equal(global.score.value, [13/16, 35/144, 37/72][index]);
      const dimensionScores = [[5/6, 19/24, 13/16], [1/3, 5/24, 3/16], [7/16, 2/3, 7/16]][index];
      assert.deepEqual(reference.elements.filter((element: any) => element.type === "dimension").map((element: any) => element.score.value), dimensionScores);
      const elementResults = reference.elements.map((element: any) => ({ elementType: element.type, dimensionId: element.type === "global" ? null : element.code.split(".")[0], moduleCode: null, practiceCode: null, questionCode: null, responseKey: element.type === "question" ? original.responses.find((response: any) => response.questionId === element.questionId).responseKey : null, name: element.code, state: element.state, normalizedScore: element.score.value, exactScore: element.score.exact.includes("/") ? element.score.exact : `${element.score.exact}/1`, includedCount: element.includedCount, coverage: element.coverage }));
      const assessment = { id: original.id, isCompleted: true, createdAt: "2026-12-12", overallAverage: Math.round(global.displayExact.value * 10) / 10, overallNormalizedScore: global.score.value, overallPercentageScore: global.percentage.value, overallMaturityLevel: model.levels.find((level: any) => level.number === global.levelNumber).name, overallMaturityLevelNumber: global.levelNumber, scoreState: global.state,
        questionEvaluations: Object.fromEntries(original.responses.map((response: any) => [response.responseKey, response])), elementResults,
        dimensionResults: reference.elements.filter((element: any) => element.type === "dimension").map((element: any) => ({ dimensionId: element.code, dimensionName: element.code, averageScore: Math.round(element.displayExact.value * 10) / 10, normalizedScore: element.score.value, percentageScore: element.percentage.value, maturityLevel: model.levels.find((level: any) => level.number === element.levelNumber).name, totalQuestions: dimensionQuestionCounts[model.dimensions.findIndex((dimension: any) => dimension.code === element.code)], totalScore: 0, scoreState: element.state })),
      };
      const data = buildAssessmentResultsExportData(assessment, model, steps);
      assert.equal(data.answers.length, 15);
      assert.deepEqual(data.answers.map(answer => answer.finalNormalizedScore), reference.elements.filter((element: any) => element.type === "question").map((element: any) => element.score.value));
      assert.equal(data.scoreDistribution.reduce((total, item) => total + item.count, 0), 15);
      if (original.id === 560) assert.deepEqual(data.scoreDistribution.map(item => item.count), [0, 0, 3, 5, 7]);
      const xlsxPath = join(artifactDir, `model894-assessment${original.id}.xlsx`);
      XLSX.writeFile(createAssessmentResultsWorkbook(data), xlsxPath);
      const read = XLSX.readFile(xlsxPath);
      const summary = XLSX.utils.sheet_to_json<any[]>(read.Sheets.Results, { header: 1 });
      assert.equal(summary.find(row => row[0] === "Overall normalized score (0–1)")![1], global.score.value);
      const completion = XLSX.utils.sheet_to_json<any>(read.Sheets.Completion);
      assert.deepEqual(completion.filter(row => row.Type === "question").map(row => row["Exact normalized score"]), reference.elements.filter((element: any) => element.type === "question").map((element: any) => element.score.exact.includes("/") ? element.score.exact : `${element.score.exact}/1`));
      const rows = XLSX.utils.sheet_to_json<any>(read.Sheets["Answer summary"]);
      assert.deepEqual(rows.map(row => row["Final normalized score (0–1)"]), originalQuestionScores.map((item: any) => item.score));
      assert.deepEqual(rows.map(row => row["Calculated score"]), originalQuestionScores.map((item: any) => item.score));
      assert.ok(rows.every(row => !("Review status" in row) && !("Evaluator note" in row) && !("Final review score" in row)));
      assert.ok(!summary.some(row => row[0] === "Evaluator recommendations"));
      const dimensions = XLSX.utils.sheet_to_json<any>(read.Sheets.Dimensions);
      assert.deepEqual(dimensions.map(row => row["Normalized score (0–1)"]), dimensionScores);
      assert.deepEqual(dimensions.map(row => row["Visible questions"]), dimensionQuestionCounts);
      const pdfPath = join(artifactDir, `model894-assessment${original.id}.pdf`);
      await writeFile(pdfPath, Buffer.from(await (await createAssessmentResultsPdf(data)).arrayBuffer()));
      const { stdout: text } = await promisify(execFile)("pdftotext", ["-layout", pdfPath, "-"], { encoding: "utf8" });
      await writeFile(join(artifactDir, `model894-assessment${original.id}-pdf.txt`), text);
      assert.ok(text.includes(`Normalized score: ${["81.25", "24.3056", "51.3889"][index]}%`));
      for (const [dimensionIndex, dimensionScore] of dimensionScores.entries()) {
        const tableRow = text.match(new RegExp(`DEMO-D${dimensionIndex + 1}\\s+([0-9.]+) / 5 \\(([0-9.]+)%\\)\\s+\\S+\\s+(\\d+)`));
        assert.ok(tableRow, `PDF dimension ${dimensionIndex + 1} has explicit score units`);
        assert.equal(Number(tableRow[1]), Math.round((1 + 4 * dimensionScore) * 10) / 10);
        assert.equal(Number(tableRow[2]), Number((100 * dimensionScore).toFixed(4)));
        assert.equal(Number(tableRow[3]), dimensionQuestionCounts[dimensionIndex]);
      }
      assert.equal((text.match(/Calculated score:/g) ?? []).length, 15);
      assert.doesNotMatch(text, /Not reviewed|Evaluator recommendations|Final review score|No final evaluator/);
      assert.equal((text.match(/Normalized \(0–1\)/g) ?? []).length, 15);
      for (const question of originalQuestionScores) {
        const section = text.split(`[${question.code}]`)[1]?.split("ANSWER")[0];
        assert.ok(section, `PDF includes original question ${question.code}`);
        assert.equal(Number(section.match(/Calculated score:\s*([0-9.]+)/)?.[1]), question.score, `${original.id}/${question.code} PDF calculated score`);
        assert.equal(Number(section.match(/Normalized score:\s*([0-9.]+)%/)?.[1]), question.score * 100, `${original.id}/${question.code} PDF canonical percentage`);
        assert.match(section, /Score state: computed/);
      }
    }
  } finally { if (!process.env.SCORING_COVERAGE_DIR) await rm(temporary, { recursive: true, force: true }); }
});
