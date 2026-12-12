"use client";

import apiClient from "@/api/axios";
import {
  assessmentAnswersExportDocument,
  getAssessmentAnswersExportFileName,
  serializeAssessmentAnswersCsv,
  type AssessmentAnswersExportData,
  type AssessmentAnswersExportFormat,
} from "./assessmentAnswersExport";

export async function exportAssessmentAnswers(data: AssessmentAnswersExportData, format: AssessmentAnswersExportFormat) {
  let bytes: Uint8Array;
  let contentType: string;
  if (format === "xlsx") {
    const { buildAssessmentAnswersWorkbook } = await import("./assessmentAnswersWorkbook");
    const workbook = buildAssessmentAnswersWorkbook(data);
    const buffer = await workbook.xlsx.writeBuffer();
    bytes = new Uint8Array(buffer);
    contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  } else {
    bytes = new TextEncoder().encode(format === "json"
      ? JSON.stringify(assessmentAnswersExportDocument(data), null, 2) + "\n" : serializeAssessmentAnswersCsv(data));
    contentType = format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8";
  }
  if (data.evidence.length) {
    const { buildAssessmentAnswersArchive } = await import("./assessmentAnswersArchive");
    const archive = await buildAssessmentAnswersArchive(data, format, bytes, async id => {
      const { data: file } = await apiClient.get<ArrayBuffer>(`/api/v1/evidence/${id}/download`, { responseType: "arraybuffer" });
      return new Uint8Array(file);
    });
    downloadBlob(new Blob([new Uint8Array(archive)], { type: "application/zip" }), getAssessmentAnswersExportFileName(data, "zip"));
  } else {
    downloadBlob(new Blob([new Uint8Array(bytes)], { type: contentType }), getAssessmentAnswersExportFileName(data, format));
  }
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
