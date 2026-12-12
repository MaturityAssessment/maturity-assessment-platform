import ExcelJS from "exceljs";
import { assessmentEvidenceExportRows } from "./assessmentEvidenceExport.ts";
import {
  assessmentAnswersExportRows,
  assessmentExportStatus,
  type AssessmentAnswersExportData,
} from "./assessmentAnswersExport.ts";

const indigo = "FF312E81";
const widths = [20, 24, 24, 60, 42, 42, 48];

/** A readable answer table, with assessment details kept on their own sheet. */
export function buildAssessmentAnswersWorkbook(data: AssessmentAnswersExportData) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Maturity Assessment Platform";
  workbook.created = new Date(data.exportedAt);
  workbook.title = `${data.assessment.name || data.assessment.modelName} — Answers`;

  const sheet = workbook.addWorksheet("Answers", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: false }],
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:1" },
  });
  sheet.columns = widths.map(width => ({ width }));
  const rows = assessmentAnswersExportRows(data);
  sheet.addRows(rows);
  sheet.autoFilter = { from: "A1", to: `G${rows.length}` };
  sheet.getRow(1).height = 30;
  sheet.getRow(1).eachCell(cell => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: indigo } };
    cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
  });
  for (let index = 1; index < rows.length; index += 1) {
    const row = sheet.getRow(index + 1);
    const answer = data.answers[index - 1];
    const lineCount = Math.max(...rows[index].map((value, column) =>
      String(value).split(/\r\n|\r|\n/).reduce((count, line) => count + Math.max(1, Math.ceil(line.length / (widths[column] - 6))), 0)));
    row.height = Math.min(409, Math.max(42, lineCount * 15 + 12));
    row.eachCell({ includeEmpty: true }, (cell, column) => {
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF0F172A" } };
      cell.alignment = { vertical: "top", wrapText: true, indent: 1 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: index % 2 === 0 ? "FFF8FAFC" : "FFFFFFFF" } };
      cell.border = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
      if (column === 5) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF2FF" } };
        cell.font = { name: "Calibri", size: 11, bold: answer.state === "answered", italic: answer.state !== "answered",
          color: { argb: answer.state === "answered" ? indigo : "FF64748B" } };
      }
    });
  }

  const details = workbook.addWorksheet("Assessment", { views: [{ showGridLines: false }] });
  details.columns = [{ width: 25 }, { width: 90 }];
  details.mergeCells("A1:B1");
  details.getCell("A1").value = "Assessment answers";
  details.getCell("A1").font = { name: "Calibri", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
  details.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: indigo } };
  details.getCell("A1").alignment = { vertical: "middle", indent: 1 };
  details.getRow(1).height = 40;
  details.mergeCells("A2:B2");
  details.getCell("A2").value = data.assessment.name.trim() || data.assessment.modelName;
  details.getCell("A2").font = { name: "Calibri", size: 14, bold: true, color: { argb: indigo } };
  details.getCell("A2").alignment = { vertical: "middle", wrapText: true, indent: 1 };
  details.getRow(2).height = 48;
  details.addRow([]);
  for (const [label, value] of [
    ["Organization", data.assessment.organizationName || "Not specified"],
    ["Maturity model", data.assessment.modelName],
    ["Model version", data.assessment.modelVersion ?? "Not specified"],
    ["Status", assessmentExportStatus(data.assessment.status)],
    ["Exported", readableDate(data.exportedAt)],
    ["Created", readableDate(data.assessment.createdAt)],
    ["Last updated", data.assessment.updatedAt ? readableDate(data.assessment.updatedAt) : "Not available"],
    ["Answered questions", `${data.answers.filter(answer => answer.state === "answered").length} of ${data.answers.filter(answer => answer.state !== "inactive").length} applicable questions`],
  ]) {
    const row = details.addRow([label, value]);
    row.height = 32;
    row.eachCell(cell => {
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF0F172A" } };
      cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: row.number % 2 === 0 ? "FFF8FAFC" : "FFFFFFFF" } };
    });
    row.getCell(1).font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF475569" } };
  }
  if (data.evidence.length) {
    const evidence = workbook.addWorksheet("Evidence", {
      views: [{ state: "frozen", ySplit: 1, showGridLines: false }],
      pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:1" },
    });
    const evidenceWidths = [20, 24, 24, 32, 14, 55, 60, 18, 55];
    evidence.columns = evidenceWidths.map(width => ({ width }));
    const evidenceRows = assessmentEvidenceExportRows(data.evidence);
    evidence.addRows(evidenceRows);
    evidence.autoFilter = { from: "A1", to: `I${evidenceRows.length}` };
    evidence.eachRow((row, index) => {
      row.height = index === 1 ? 30 : Math.min(409, Math.max(42, Math.max(...evidenceRows[index - 1].map((value, column) =>
        value.split(/\r\n|\r|\n/).reduce((count, line) => count + Math.max(1, Math.ceil(line.length / (evidenceWidths[column] - 6))), 0))) * 15 + 12));
      row.eachCell({ includeEmpty: true }, cell => {
        cell.font = { name: "Calibri", size: 11, bold: index === 1, color: { argb: index === 1 ? "FFFFFFFF" : "FF0F172A" } };
        cell.alignment = { vertical: index === 1 ? "middle" : "top", wrapText: true, indent: 1 };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: index === 1 ? indigo : index % 2 === 0 ? "FFF8FAFC" : "FFFFFFFF" } };
      });
    });
  }
  return workbook;
}

function readableDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
