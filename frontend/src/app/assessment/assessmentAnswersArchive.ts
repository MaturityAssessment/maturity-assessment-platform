import JSZip from "jszip";
import { getAssessmentAnswersExportFileName, serializeExportCsv, type AssessmentAnswersExportData, type AssessmentAnswersExportFormat } from "./assessmentAnswersExport.ts";
import { assessmentEvidenceExportRows } from "./assessmentEvidenceExport.ts";

export async function buildAssessmentAnswersArchive(
  data: AssessmentAnswersExportData,
  format: AssessmentAnswersExportFormat,
  report: Uint8Array,
  downloadEvidence: (id: number) => Promise<Uint8Array>
) {
  const zip = new JSZip();
  const options = { date: new Date(data.exportedAt) };
  zip.file(getAssessmentAnswersExportFileName(data, format), report, options);
  zip.file("evidence/index.csv", serializeExportCsv(assessmentEvidenceExportRows(data.evidence)), options);
  for (const item of data.evidence) {
    if (item.type === "TEXT" && item.archivePath) zip.file(item.archivePath, item.description, options);
  }

  const files = data.evidence.filter(item => item.type === "FILE");
  let next = 0;
  let failed = false;
  // Bound requests so exporting a large assessment does not start every file at once.
  const results = await Promise.allSettled(Array.from({ length: Math.min(3, files.length) }, async () => {
    while (!failed && next < files.length) {
      const item = files[next++];
      try {
        const bytes = await downloadEvidence(item.id);
        zip.file(item.archivePath!, bytes, options);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }));
  const failure = results.find(result => result.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 3 } });
}
