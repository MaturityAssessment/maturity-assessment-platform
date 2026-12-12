import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import type { AssessmentResponse, Evidence } from "../../../../src/api/types.ts";
import type { AssessmentPracticeStep } from "../../../../src/app/assessment/AssessmentStep.tsx";
import { buildAssessmentAnswersArchive } from "../../../../src/app/assessment/assessmentAnswersArchive.ts";
import { assessmentAnswersExportDocument, buildAssessmentAnswersExportData } from "../../../../src/app/assessment/assessmentAnswersExport.ts";
import { buildAssessmentAnswersWorkbook } from "../../../../src/app/assessment/assessmentAnswersWorkbook.ts";
import { assessmentEvidenceExportRows } from "../../../../src/app/assessment/assessmentEvidenceExport.ts";

const step: AssessmentPracticeStep = {
  key: "practice-10", dimension: { id: "D1", name: "Governance", modules: [] },
  module: { code: "M1", name: "Policy", practices: [] },
  practice: { id: 10, code: "P1", name: "Documentation", questions: [
    { id: 1, code: "Q1", text: "Is the policy approved?", type: "boolean", weight: 1, help: "" },
    { id: 2, code: "Q2", text: "Where is it published?", type: "open_answer", weight: 1, help: "" },
  ], evidenceRequirements: [
    { code: "policy", name: "Approved policy", instructions: "", required: true, format: "FILE" },
    { code: "website", name: "Publication", instructions: "", required: false, format: "URL" },
    { code: "note", name: "Board note", instructions: "", required: false, format: "ANY" },
  ] },
};
const item = (id: number, extra: Partial<Evidence> = {}): Evidence => ({
  id, assessmentId: 41, practiceId: 10, evidenceType: "FILE", fileName: "policy.pdf", description: "Policy document",
  createdAt: "2026-01-01", collectedAt: "2026-01-01", requirementCode: "policy", ...extra,
});
const evidence = [
  item(71, { fileName: "../../policy.pdf", referencedQuestionIds: [1] }),
  item(72),
  item(73, { evidenceType: "URL", url: "https://example.test/policy", fileName: null, requirementCode: "website", referencedQuestionIds: [2] }),
  item(74, { evidenceType: "TEXT", fileName: null, requirementCode: "note", description: "Board approved.\nReviewed annually." }),
];
const assessment: AssessmentResponse = { id: 41, name: "Annual review", status: "DRAFT", isCompleted: false,
  overallAverage: null, overallMaturityLevel: null, createdAt: "2026-01-01", evidence };
const build = (items = evidence, steps = [step]) => buildAssessmentAnswersExportData({ ...assessment, evidence: items },
  { id: 3, name: "Controls", description: "", isActive: true, dimensions: [] }, steps, "2026-12-12T10:00:00Z");

test("evidence exports identify indicators and map each question to safe relative paths or literal links", () => {
  const data = build();
  assert.equal(data.evidence.length, 4);
  assert.deepEqual(data.evidence.map(item => item.source), ["evidence/policy.pdf", "evidence/policy (2).pdf", "https://example.test/policy", "evidence/Board note.txt"]);
  assert.match(data.answers[0].evidence, /Linked to this question: Approved policy: evidence\/policy.pdf/);
  assert.match(data.answers[0].evidence, /General practice evidence: Approved policy: evidence\/policy \(2\).pdf/);
  assert.doesNotMatch(data.answers[0].evidence, /example.test/);
  assert.match(data.answers[1].evidence, /Linked to this question: Publication: https:\/\/example.test\/policy/);
  const practice = assessmentAnswersExportDocument(data).dimensions[0].modules[0].practices[0];
  assert.deepEqual(practice.evidence![0], { indicator: "Approved policy", type: "File", source: "evidence/policy.pdf",
    description: "Policy document", collectedOn: "2026-01-01", linkedQuestions: ["Is the policy approved?"] });
  assert.equal(assessmentEvidenceExportRows(data.evidence)[1][5], "evidence/policy.pdf");
});

for (const format of ["xlsx", "csv", "json"] as const) {
  test(`ZIP includes the selected ${format}, original attachment bytes, notes and an evidence index`, async () => {
    const data = build();
    const requests: number[] = [];
    const report = new TextEncoder().encode("The requested report");
    const archive = await buildAssessmentAnswersArchive(data, format, report, async id => {
      requests.push(id);
      return new Uint8Array([37, 80, 68, 70, id]);
    });
    const zip = await JSZip.loadAsync(archive);
    assert.deepEqual(Object.values(zip.files).filter(file => !file.dir).map(file => file.name).sort(), [
      `annual-review-answers-2026-12-12.${format}`, "evidence/index.csv", "evidence/policy.pdf", "evidence/policy (2).pdf", "evidence/Board note.txt",
    ].sort());
    assert.deepEqual(await zip.file(`annual-review-answers-2026-12-12.${format}`)!.async("uint8array"), report);
    assert.deepEqual(await zip.file("evidence/policy.pdf")!.async("uint8array"), new Uint8Array([37, 80, 68, 70, 71]));
    assert.deepEqual(await zip.file("evidence/policy (2).pdf")!.async("uint8array"), new Uint8Array([37, 80, 68, 70, 72]));
    assert.equal(await zip.file("evidence/Board note.txt")!.async("string"), "Board approved.\nReviewed annually.");
    const index = await zip.file("evidence/index.csv")!.async("string");
    assert.match(index, /Approved policy/);
    assert.match(index, /https:\/\/example.test\/policy/);
    assert.match(index, /evidence\/policy \(2\).pdf/);
    assert.deepEqual(requests.sort(), [71, 72]);
  });
}

test("URL-only evidence is packaged without fetching external links", async () => {
  const data = build([evidence[2]]);
  const archive = await buildAssessmentAnswersArchive(data, "json", new TextEncoder().encode("{}"), async () => {
    assert.fail("URL evidence must remain text");
  });
  const zip = await JSZip.loadAsync(archive);
  assert.equal(Object.values(zip.files).filter(file => !file.dir).length, 2);
  assert.match(await zip.file("evidence/index.csv")!.async("string"), /https:\/\/example.test\/policy/);
});

test("download failures reject the entire archive instead of returning incomplete evidence", async () => {
  await assert.rejects(() => buildAssessmentAnswersArchive(build(), "csv", new Uint8Array(), async () => {
    throw new Error("Access denied");
  }), /Access denied/);
});

test("deduplication and safe names handle index collisions, path traversal and case-insensitive extraction", () => {
  const data = build([evidence[0], evidence[0], item(75, { fileName: "INDEX.csv" }), item(76, { fileName: "PoLiCy.pdf" }),
    item(77, { fileName: "CON.txt" }), item(78, { fileName: "..\\..\\outside.pdf" }), item(79, { fileName: "../.." })]);
  assert.deepEqual(data.evidence.map(item => item.source), [
    "evidence/policy.pdf", "evidence/INDEX (2).csv", "evidence/PoLiCy (2).pdf", "evidence/_CON.txt", "evidence/outside.pdf", "evidence/evidence-file",
  ]);
  assert.equal(build([item(80, { practiceId: 999 })]).evidence.length, 0);
  assert.equal(build([item(80)], [{ ...step, module: { ...step.module, visible: false } }]).evidence.length, 0);
});

test("practice evidence with no questions appears in JSON, the evidence index and Excel", async () => {
  const data = build([item(71)], [{ ...step, practice: { ...step.practice, questions: [] } }]);
  assert.equal(data.answers.length, 0);
  assert.equal(data.evidence.length, 1);
  const practice = assessmentAnswersExportDocument(data).dimensions[0].modules[0].practices[0];
  assert.equal(practice.questions.length, 0);
  assert.equal(practice.evidence![0].source, "evidence/policy.pdf");
  const buffer = await buildAssessmentAnswersWorkbook(data).xlsx.writeBuffer();
  const workbook = await new ExcelJS.Workbook().xlsx.load(buffer);
  assert.equal(workbook.getWorksheet("Evidence")!.getCell("D2").value, "Approved policy");
  assert.equal(workbook.getWorksheet("Evidence")!.getCell("F2").value, "evidence/policy.pdf");
});
