import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import type { AssessmentResponse, MaturityModel, Question, QuestionEvaluationResponse } from "../../../../src/api/types.ts";
import type { AssessmentPracticeStep } from "../../../../src/app/assessment/AssessmentStep.tsx";
import {
  assessmentAnswersExportRows,
  assessmentAnswersExportDocument,
  buildAssessmentAnswersExportData,
  getAssessmentAnswersExportFileName,
  serializeAssessmentAnswersCsv,
} from "../../../../src/app/assessment/assessmentAnswersExport.ts";
import { buildAssessmentAnswersWorkbook } from "../../../../src/app/assessment/assessmentAnswersWorkbook.ts";

const questions: Question[] = [
  { id: 1, code: "BOOL", text: "Policy approved?", type: "boolean", weight: 1, help: "", required: true },
  { id: 2, code: "TEXT", text: "Describe it", type: "open_answer", weight: 1, help: "" },
  { id: 3, code: "CHOICE", text: "Option", type: "multiple_choice", weight: 1, help: "",
    choices: [{ id: "yes", label: "In place", score: 1 }, { id: "na", label: "Exempt", score: 1 }] },
  { id: 4, code: "MANY", text: "Options", type: "multiple_selection", weight: 1, help: "",
    choices: [{ label: "People", score: 1 }, { label: "Processes", score: 2 }] },
  { id: 5, code: "POINT", text: "Maturity", type: "likert", weight: 1, help: "", scalePointCount: 7, scaleMaxLabel: "Always" },
  { id: 6, code: "PERCENT", text: "Coverage", type: "percentage", weight: 1, help: "" },
  { id: 7, code: "NUMBER", text: "Count", type: "numeric", weight: 1, help: "" },
  { id: 8, code: "NA", text: "Applicable?", type: "boolean", weight: 1, help: "", allowNotApplicable: true },
  { id: 9, code: "EMPTY", text: "Unanswered", type: "open_answer", weight: 1, help: "" },
  { id: 10, code: "HIDDEN", text: "Conditional", type: "open_answer", weight: 1, help: "",
    dependsOnQuestionId: 1, dependencyCondition: { type: "boolean", answers: [true] } },
];
const step: AssessmentPracticeStep = {
  key: "practice-10", dimension: { id: "D1", name: "Governance", modules: [] },
  module: { code: "M1", name: "Policy", practices: [] },
  practice: { id: 10, code: "P1", name: "Documentation", questions },
};
const model: MaturityModel = { id: 3, name: "Resiliência & Controls", version: 2, description: "", isActive: true, dimensions: [] };
const key = (id: number) => `D1_M1_10_${id}`;
const row = (id: number, response: unknown, extra: Partial<QuestionEvaluationResponse> = {}): QuestionEvaluationResponse => ({
  responseKey: key(id), questionId: id, response, ...extra,
});
const assessment: AssessmentResponse = {
  id: 41, name: "Annual review", assessedOrganizationId: 8, assessedOrganizationName: "Org",
  maturityModelId: 3, maturityModelVersion: 1, status: "DRAFT", isCompleted: false,
  overallAverage: null, overallMaturityLevel: null, createdAt: "2026-01-01T10:00:00Z",
  questionEvaluations: Object.fromEntries([
    row(1, 0), row(2, 'Política, "aprovada"\nTodos os anos', { respondentJustification: "Board minutes", reviewerNote: "Private review", manualScore: 5 }),
    row(3, 1, { choiceIndex: 1 }), row(4, []), row(5, 7), row(6, 0), row(7, -3),
    row(8, { notApplicable: true }), row(9, "   "), row(10, "Old conditional answer"),
  ].map(value => [value.responseKey, value])),
  evidence: [
    { id: 1, assessmentId: 41, practiceId: 10, evidenceType: "FILE", fileName: "policy.pdf", description: "Approved policy", createdAt: "2026-01-01" },
    { id: 2, assessmentId: 41, practiceId: 10, evidenceType: "URL", description: "", url: "https://example.test/", referencedQuestionIds: [2], createdAt: "2026-01-01" },
    { id: 3, assessmentId: 41, practiceId: 20, evidenceType: "FILE", description: "", fileName: "other-practice.pdf", createdAt: "2026-01-01" },
  ],
};
const timestamp = "2026-12-12T10:00:00Z";
const build = (snapshot = assessment) => buildAssessmentAnswersExportData(snapshot, model, [step], timestamp);

test("answer exports preserve typed values, readable choice identity, context and unanswered states in draft or submitted work", () => {
  for (const status of ["DRAFT", "PENDING_REVIEW", "CHANGES_REQUESTED", "COMPLETED"] as const) {
    const data = build({ ...assessment, status, isCompleted: status === "COMPLETED" });
    assert.equal(data.assessment.status, status);
    assert.equal(data.assessment.modelVersion, 1);
    assert.equal(data.assessment.organizationName, "Org");
    assert.equal(data.exportedAt, timestamp);
    assert.equal(data.answers.length, 10);
    assert.deepEqual(data.answers.map(answer => answer.answer), [
      "No", 'Política, "aprovada"\nTodos os anos', "Exempt", "None of the above", "Point 7 of 7: Always", "0%", "-3", "N/A (Not applicable)", "Not answered", "",
    ]);
    assert.deepEqual(data.answers.map(answer => answer.state), [...Array(8).fill("answered"), "not_answered", "inactive"]);
    assert.deepEqual(data.answers.map(answer => answer.response), [0, 'Política, "aprovada"\nTodos os anos', 1, [], 7, 0, -3, { notApplicable: true }, null, null]);
    assert.equal(data.answers[2].choiceIndex, 1);
    assert.equal(data.answers[1].respondentJustification, "Board minutes");
    assert.match(data.answers[0].evidence, /General practice evidence: evidence\/policy.pdf/);
    assert.doesNotMatch(data.answers[0].evidence, /example.test|other-practice/);
    assert.match(data.answers[1].evidence, /Linked to this question: https:\/\/example.test\//);
    const json = JSON.parse(JSON.stringify(data));
    assert.deepEqual(json.answers[7].response, { notApplicable: true });
    assert.doesNotMatch(JSON.stringify(data), /Private review|manualScore|Old conditional answer/);
  }
});

test("branches resolve using legacy question IDs and the selected option, including duplicate scores", () => {
  const conditional = { ...step, practice: { ...step.practice, questions: [questions[2], {
    ...questions[9], dependsOnQuestionId: 3, dependencyCondition: { type: "multiple_choice" as const, optionIds: ["na"] },
  }] } };
  const data = buildAssessmentAnswersExportData({ ...assessment, questionEvaluations: {
    oldChoice: row(3, 1, { responseKey: "oldChoice", choiceIndex: 1 }),
    oldChild: row(10, "Exemption reason", { responseKey: "oldChild" }),
  } }, model, [conditional], timestamp);
  assert.equal(data.answers[0].answer, "Exempt");
  assert.equal(data.answers[1].state, "answered");
  assert.equal(data.answers[1].response, "Exemption reason");
});

test("CSV and workbook rows share context; CSV handles UTF-8, quotes, multiline text and formula injection", () => {
  const data = build();
  const rows = assessmentAnswersExportRows(data);
  assert.equal(rows.length, 11);
  assert.ok(rows.every(row => row.length === rows[0].length));
  assert.deepEqual(rows[0], ["Dimension", "Module", "Practice", "Question", "Answer", "Justification", "Evidence"]);
  assert.deepEqual(rows[1].slice(0, 5), ["Governance", "Policy", "Documentation", "Policy approved?", "No"]);
  assert.equal(rows[10][4], "Not asked (conditional question)");
  const csv = serializeAssessmentAnswersCsv(data);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.endsWith("\r\n"));
  assert.ok(csv.includes('"Política, ""aprovada""\nTodos os anos"'));
  for (const value of ['=HYPERLINK("https://example.test")', "+SUM(1,2)", "-1+2", "@SUM(1)", "  =1", "\tformula", "\rformula"]) {
    const dangerous = build({ ...assessment, name: value, questionEvaluations: { [key(2)]: row(2, value) } });
    assert.ok(serializeAssessmentAnswersCsv(dangerous).includes(`"'${value.replace(/"/g, '""')}"`));
    // Sanitization is specific to CSV; source data and typed JSON remain unchanged.
    assert.equal(dangerous.answers[1].response, value);
  }
});

test("empty assessments export headers and safe filenames in all formats", () => {
  const data = buildAssessmentAnswersExportData(assessment, model, [], timestamp);
  assert.equal(assessmentAnswersExportRows(data).length, 1);
  assert.deepEqual(data.answers, []);
  for (const format of ["xlsx", "csv", "json"] as const) {
    assert.equal(getAssessmentAnswersExportFileName(data, format), `annual-review-answers-2026-12-12.${format}`);
  }
  data.assessment.name = "  Revisão anual / controls?  ";
  assert.equal(getAssessmentAnswersExportFileName(data, "xlsx"), "revisao-anual-controls-answers-2026-12-12.xlsx");
  data.assessment.name = "   ";
  assert.equal(getAssessmentAnswersExportFileName(data, "csv"), "resiliencia-controls-answers-2026-12-12.csv");
});

test("JSON groups readable questions and answers in questionnaire order without technical fields", () => {
  const document = assessmentAnswersExportDocument(build());
  assert.deepEqual(document.assessment, {
    name: "Annual review", organization: "Org", model: "Resiliência & Controls", modelVersion: 1, status: "In progress",
  });
  assert.equal(document.dimensions[0].name, "Governance");
  assert.equal(document.dimensions[0].modules[0].name, "Policy");
  const practice = document.dimensions[0].modules[0].practices[0];
  assert.equal(practice.name, "Documentation");
  assert.equal(practice.questions.length, 10);
  assert.equal(practice.questions[0].answer, "No");
  assert.equal(practice.questions[1].justification, "Board minutes");
  assert.equal(practice.questions[2].answer, "Exempt");
  assert.equal(practice.questions[8].answer, "Not answered");
  assert.equal(practice.questions[9].answer, "Not asked (conditional question)");
  assert.doesNotMatch(JSON.stringify(document), /responseKey|questionId|choiceIndex|practiceId|organizationId|Raw response|not_answered|DRAFT/);
});

test("JSON keeps similarly named dimensions, modules and practices separate", () => {
  const data = build();
  const answer = data.answers[0];
  data.answers = [answer, { ...answer, practiceId: 20 }, { ...answer, moduleCode: "M2" }, { ...answer, dimensionId: "D2" }];
  const document = assessmentAnswersExportDocument(data);
  assert.equal(document.dimensions.length, 2);
  assert.equal(document.dimensions[0].modules.length, 2);
  assert.equal(document.dimensions[0].modules[0].practices.length, 2);
  assert.equal(document.dimensions[1].modules[0].practices[0].questions.length, 1);
});

test("Excel preserves readable content, wrapping, frozen headers, styles and literal formula-like text after serialization", async () => {
  const data = build({ ...assessment, questionEvaluations: { ...assessment.questionEvaluations,
    [key(2)]: row(2, '=HYPERLINK("https://example.test")', { respondentJustification: "Line one\nLine two\nLine three\nLine four" }),
  } });
  const buffer = await buildAssessmentAnswersWorkbook(data).xlsx.writeBuffer();
  const workbook = await new ExcelJS.Workbook().xlsx.load(buffer);
  const sheet = workbook.getWorksheet("Answers")!;
  assert.equal(sheet.columnCount, 7);
  assert.equal(sheet.rowCount, 11);
  assert.equal(sheet.autoFilter, "A1:G11");
  assert.equal(sheet.views[0].state, "frozen");
  assert.equal((sheet.views[0] as ExcelJS.WorksheetViewFrozen).ySplit, 1);
  assert.equal(sheet.getCell("D1").value, "Question");
  assert.equal(sheet.getCell("D1").font.bold, true);
  assert.deepEqual(sheet.getCell("D1").fill, { type: "pattern", pattern: "solid", fgColor: { argb: "FF312E81" } });
  assert.equal(sheet.getCell("D2").alignment.wrapText, true);
  assert.equal(sheet.getCell("E2").value, "No");
  assert.equal(sheet.getCell("E2").font.bold, true);
  assert.equal(sheet.getCell("E3").value, '=HYPERLINK("https://example.test")');
  assert.equal(sheet.getCell("E3").type, ExcelJS.ValueType.String);
  assert.equal(sheet.getCell("F3").value, "Line one\nLine two\nLine three\nLine four");
  assert.ok(sheet.getRow(3).height! >= 72);
  assert.equal(sheet.getCell("E11").value, "Not asked (conditional question)");
  const summary = workbook.getWorksheet("Assessment")!;
  assert.equal(summary.getCell("A2").value, "Annual review");
  assert.equal(summary.getCell("B4").value, "Org");
  assert.equal(summary.getCell("B7").value, "In progress");
});
