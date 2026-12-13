"use client";

import { reportTargetReasonLabel as targetReasonLabel, reportTargetStatusLabel as targetStatusLabel } from "@/lib/targetProfiles";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";
import * as XLSX from "xlsx";
import {
  getAssessmentExportFileName,
  type AssessmentExportAnswer,
  type AssessmentResultsExportData,
} from "./assessmentResultsExport";

export type AssessmentExportFormat = "pdf" | "xlsx";

export async function exportAssessmentResults(
  data: AssessmentResultsExportData,
  format: AssessmentExportFormat
) {
  if (format === "pdf") {
    await exportPdf(data);
    return;
  }
  exportWorkbook(data);
}

async function exportPdf(data: AssessmentResultsExportData) {
  const blob = await createAssessmentResultsPdf(data);
  downloadBlob(blob, getAssessmentExportFileName(data, "pdf"));
}

function exportWorkbook(data: AssessmentResultsExportData) {
  XLSX.writeFile(createAssessmentResultsWorkbook(data), getAssessmentExportFileName(data, "xlsx"), { compression: true });
}

export async function createAssessmentResultsPdf(data: AssessmentResultsExportData) {
  return pdf(<AssessmentResultsDocument data={data} />).toBlob();
}

export function createAssessmentResultsWorkbook(data: AssessmentResultsExportData) {
  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Title: `${data.modelName} assessment results`,
    Subject: `Results and answer summary for assessment ${data.assessmentId}`,
    CreatedDate: new Date(),
  };

  const summaryRows: Array<[string, string | number]> = [
    ["Assessment ID", data.assessmentId],
    ["Maturity model", data.modelName],
    ["Model version", data.modelVersion ?? ""],
    ["Domain", data.domainName],
    ["Organization", data.respondent],
    ["Created by", data.creator || ""],
    ["Completed", formatDate(data.completedAt)],
    ["Overall maturity level", data.overallMaturityLevel],
    ["Overall display score (1–N)", data.overallScore ?? unavailableScore(data.scoreState)],
    ["Overall normalized score (0–1)", data.overallNormalizedScore ?? "Unavailable"],
    ["Score state", data.scoreState],
    ["Scale maximum", data.scaleMax],
  ];
  if (data.evaluatorInsight?.trim()) summaryRows.push(["Evaluator recommendations", data.evaluatorInsight]);
  const summarySheet = XLSX.utils.aoa_to_sheet([
    ["Assessment results"],
    [],
    ...summaryRows,
  ]);
  summarySheet["!cols"] = [{ wch: 30 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Results");

  if (data.targetProfileComparison) {
    const comparison = data.targetProfileComparison;
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Target profile", data.profiling?.profileName || comparison?.profileName || "No profile applies"],
      ["Outcome", comparison ? targetStatusLabel(comparison.status) : "Not evaluated"],
      ["Reason", targetReasonLabel(comparison?.reason)], [],
      ["Requirement", "Type", "Minimum", "Actual", "Outcome", "Reason"],
      ...(comparison?.requirements ?? []).map(item => [item.name, item.elementType, item.elementType === "overall" ? item.target : item.target * 100 + "%", item.actual == null ? "Unavailable" : item.elementType === "overall" ? item.actual : item.actual * 100 + "%", targetStatusLabel(item.status), targetReasonLabel(item.reason)]),
      [], ["Profiling question", "Answer"], ...(data.profilingAnswers ?? []).map(item => [item.question, item.answer]),
    ]);
    sheet["!cols"] = [{ wch: 50 }, ...Array.from({ length: 5 }, () => ({ wch: 24 }))];
    XLSX.utils.book_append_sheet(workbook, sheet, "Target profile");
  }

  const dimensionSheet = XLSX.utils.json_to_sheet(
    data.dimensions.map((dimension) => ({
      Dimension: dimension.name,
      "Display score (1–N)": dimension.score ?? "Unavailable",
      "Normalized score (0–1)": dimension.normalizedScore ?? "",
      "Score state": dimension.scoreState,
      "Scale maximum": data.scaleMax,
      "Maturity level": dimension.maturityLevel,
      "Visible questions": dimension.questionCount,
      "Difference from overall": dimension.differenceFromOverall,
    }))
  );
  dimensionSheet["!cols"] = [
    { wch: 32 },
    { wch: 12 },
    { wch: 16 },
    { wch: 24 },
    { wch: 14 },
    { wch: 24 },
  ];
  addAutoFilter(dimensionSheet);
  XLSX.utils.book_append_sheet(workbook, dimensionSheet, "Dimensions");

  if (data.elementResults.length) {
    const completionSheet = XLSX.utils.json_to_sheet(data.elementResults.map(element => ({
      Type: element.elementType, Dimension: element.dimensionId ?? "", Module: element.moduleCode ?? "",
      Practice: element.practiceCode ?? "", Question: element.questionCode ?? "", Name: element.name,
      State: element.state, "Normalized score": element.normalizedScore ?? "", "Exact normalized score": element.exactScore ?? "",
      "Included count (%)": element.includedCount, "Coverage (%)": element.coverage,
    })));
    completionSheet["!cols"] = Array.from({ length: 10 }, () => ({ wch: 24 }));
    addAutoFilter(completionSheet);
    XLSX.utils.book_append_sheet(workbook, completionSheet, "Completion");
  }

  const showReviewFields = !data.autoEvaluated || data.answers.some(answer => answer.reviewStatus || answer.evaluatorNote);
  const answerSheet = XLSX.utils.json_to_sheet(
    data.answers.map((answer) => ({
      Dimension: answer.dimension,
      Module: answer.module,
      Practice: answer.practice,
      "Question code": answer.questionCode,
      Question: answer.question,
      Type: answer.questionType,
      Answer: answer.answer,
      "Respondent justification": answer.respondentJustification,
      "Evidence context": answer.evidence,
      ...(!data.autoEvaluated ? { "Initial review score": answer.initialScore ?? "" } : {}),
      [data.autoEvaluated ? "Calculated score" : "Final review score"]: answer.finalScore ?? "",
      [data.autoEvaluated ? "Score units" : "Review score units"]: answer.scoreUnits,
      "Initial normalized score (0–1)": answer.initialNormalizedScore ?? "",
      "Final normalized score (0–1)": answer.finalNormalizedScore ?? "",
      "Score state": answer.scoreState,
      ...(showReviewFields ? {
        "Review status": answer.reviewStatus || (data.autoEvaluated ? "Not applicable" : "Not reviewed"),
        "Evaluator note": answer.evaluatorNote,
      } : {}),
    }))
  );
  answerSheet["!cols"] = [
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 15 },
    { wch: 55 },
    { wch: 18 },
    { wch: 42 },
    { wch: 42 },
    { wch: 42 },
    { wch: 14 },
    { wch: 14 },
    { wch: 18 },
    { wch: 42 },
  ];
  addAutoFilter(answerSheet);
  XLSX.utils.book_append_sheet(workbook, answerSheet, "Answer summary");

  const distributionSheet = XLSX.utils.json_to_sheet(
    data.scoreDistribution.map((item) => ({
      "Normalized score range": item.name,
      "Lower bound (inclusive)": item.lowerBound,
      "Upper bound (exclusive except 1)": item.upperBound,
      "Scored items": item.count,
      Percentage: item.percentage / 100,
    }))
  );
  distributionSheet["!cols"] = [
    { wch: 10 },
    { wch: 26 },
    { wch: 16 },
    { wch: 16 },
  ];
  for (let row = 2; row <= data.scoreDistribution.length + 1; row += 1) {
    const cell = distributionSheet[`E${row}`];
    if (cell) cell.z = "0.0%";
  }
  addAutoFilter(distributionSheet);
  XLSX.utils.book_append_sheet(workbook, distributionSheet, "Score distribution");

  return workbook;
}

function AssessmentResultsDocument({
  data,
}: {
  data: AssessmentResultsExportData;
}) {
  return (
    <Document
      title={`${data.modelName} assessment results`}
      subject={`Results and answer summary for assessment ${data.assessmentId}`}
      author="Maturity Assessment Platform"
    >
      <Page size="A4" style={styles.page}>
        <PdfHeader data={data} />

        <View style={styles.hero}>
          <Text style={styles.eyebrow}>FINAL ASSESSMENT RESULT</Text>
          <Text style={styles.resultLevel}>{data.overallMaturityLevel}</Text>
          <View style={styles.resultScoreRow}>
            <Text style={styles.resultScore}>
              {data.overallScore == null ? unavailableScore(data.scoreState) : `${formatScore(data.overallScore)} / ${data.scaleMax} overall score`}
            </Text>
          </View>
          {data.overallNormalizedScore != null && <Text style={styles.resultScore}>Normalized score: {formatPercent(data.overallNormalizedScore)}</Text>}
          <Text style={styles.resultScore}>State: {data.scoreState}</Text>
        </View>

        <SectionTitle>Assessment details</SectionTitle>
        <View style={styles.detailGrid}>
          <Detail label="Assessment ID" value={String(data.assessmentId)} />
          <Detail label="Completed" value={formatDate(data.completedAt)} />
          {data.modelVersion != null && (
            <Detail label="Model version" value={`v${data.modelVersion}`} />
          )}
          {Boolean(data.domainName) && <Detail label="Domain" value={data.domainName} />}
          {Boolean(data.respondent) && (
            <><Detail label="Organization" value={data.respondent} />{Boolean(data.creator) && <Detail label="Created by" value={data.creator || ""} />}</>
          )}
        </View>

        {data.targetProfileComparison && <View>
          <SectionTitle>Target profile comparison</SectionTitle>
          <Text style={styles.tableCell}>{data.profiling?.profileName || data.targetProfileComparison?.profileName || "No profile applies"} — {data.targetProfileComparison ? targetStatusLabel(data.targetProfileComparison.status) : "Not evaluated"}</Text>
          {data.targetProfileComparison?.reason && <Text style={styles.tableCell}>{targetReasonLabel(data.targetProfileComparison.reason)}</Text>}
          {data.targetProfileComparison?.requirements.map((item, index) => <Text key={index} style={styles.tableCell}>{item.name}: minimum {item.elementType === "overall" ? "level " + item.target : Math.round(item.target * 1000) / 10 + "%"}; actual {item.actual == null ? "unavailable" : item.elementType === "overall" ? "level " + item.actual : Math.round(item.actual * 1000) / 10 + "%"} — {targetStatusLabel(item.status)}</Text>)}
          {(data.profilingAnswers ?? []).map((item, index) => <Text key={index} style={styles.tableCell}>{item.question}: {item.answer}</Text>)}
        </View>}

        <SectionTitle>Dimension results</SectionTitle>
        <View style={styles.table}>
          <View style={[styles.tableRow, styles.tableHeader]} fixed>
            <Text style={[styles.tableCell, styles.dimensionColumn]}>
              Dimension
            </Text>
            <Text style={[styles.tableCell, styles.scoreColumn]}>Score</Text>
            <Text style={[styles.tableCell, styles.levelColumn]}>
              Maturity level
            </Text>
            <Text style={[styles.tableCell, styles.itemsColumn]}>Items</Text>
          </View>
          {data.dimensions.map((dimension) => (
            <View style={styles.tableRow} key={dimension.dimensionId} wrap={false}>
              <Text style={[styles.tableCell, styles.dimensionColumn]}>
                {dimension.name}
              </Text>
              <Text style={[styles.tableCell, styles.scoreColumn]}>
                {dimension.score == null ? unavailableScore(dimension.scoreState) : `${formatScore(dimension.score)} / ${data.scaleMax}`}
                {dimension.normalizedScore != null ? ` (${formatPercent(dimension.normalizedScore)})` : ""}
              </Text>
              <Text style={[styles.tableCell, styles.levelColumn]}>
                {dimension.maturityLevel || dimension.scoreState}
              </Text>
              <Text style={[styles.tableCell, styles.itemsColumn]}>
                {dimension.questionCount}
              </Text>
            </View>
          ))}
        </View>

        {data.elementResults.length > 0 && <>
          <SectionTitle>Completion and gating</SectionTitle>
          {data.elementResults.filter(element => element.elementType !== "question").map((element, index) => (
            <Text key={index} style={styles.tableCell}>
              {element.name} ({element.elementType}): {element.state === "withheld" ? "Withheld" : element.state === "flagForReview" ? "Flag for review" : "Computed"}; included count {element.includedCount.toFixed(1)}%; coverage {element.coverage.toFixed(1)}%
            </Text>
          ))}
        </>}

        {Boolean(data.evaluatorInsight?.trim()) && <>
        <SectionTitle>Evaluator recommendations</SectionTitle>
        <View style={styles.noteBox}>
          <Text style={styles.bodyText}>
            {data.evaluatorInsight}
          </Text>
        </View>
        </>}

        <PdfFooter />
      </Page>

      <Page size="A4" style={styles.page}>
        <PdfHeader data={data} compact />
        <Text style={styles.answerTitle}>Answer summary</Text>
        <Text style={styles.answerIntro}>
          Submitted responses, supporting context and scores.
        </Text>
        {data.answers.map((answer, index) => (
          <AnswerBlock
            answer={answer}
            index={index}
            autoEvaluated={data.autoEvaluated}
            key={answer.responseKey}
          />
        ))}
        <PdfFooter />
      </Page>
    </Document>
  );
}

function PdfHeader({
  data,
  compact = false,
}: {
  data: AssessmentResultsExportData;
  compact?: boolean;
}) {
  return (
    <View style={compact ? styles.compactHeader : styles.header} fixed>
      <View>
        <Text style={styles.brand}>MATURITY ASSESSMENT PLATFORM</Text>
        <Text style={styles.documentTitle}>{data.modelName}</Text>
      </View>
      <Text style={styles.headerMeta}>Assessment #{data.assessmentId}</Text>
    </View>
  );
}

function PdfFooter() {
  return (
    <View style={styles.footer} fixed>
      <Text>Assessment results export</Text>
      <Text
        render={({ pageNumber, totalPages }) =>
          `Page ${pageNumber} of ${totalPages}`
        }
      />
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail} wrap={false}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function AnswerBlock({
  answer,
  index,
  autoEvaluated,
}: {
  answer: AssessmentExportAnswer;
  index: number;
  autoEvaluated: boolean;
}) {
  return (
    <View style={styles.answerBlock} wrap={false}>
      <Text style={styles.answerPath}>
        {answer.dimension} / {answer.module} / {answer.practice}
      </Text>
      <Text style={styles.questionText}>
        {index + 1}. {answer.questionCode ? `[${answer.questionCode}] ` : ""}
        {answer.question}
      </Text>
      <View style={styles.answerMetaRow}>
        <Text style={styles.typePill}>{answer.questionType}</Text>
        {Boolean(answer.reviewStatus) && <Text style={styles.reviewText}>{answer.reviewStatus}</Text>}
        {answer.finalScore != null && (
          <Text style={styles.scoreText}>
            {autoEvaluated ? "Calculated score" : "Final review score"}: {formatScore(answer.finalScore)} · {answer.scoreUnits}
          </Text>
        )}
      </View>
      <Text style={styles.secondaryText}>Score state: {answer.scoreState}{answer.finalNormalizedScore == null ? "" : ` · Normalized score: ${formatPercent(answer.finalNormalizedScore)}`}</Text>
      <Text style={styles.fieldLabel}>ANSWER</Text>
      <Text style={styles.answerText}>{answer.answer}</Text>
      {Boolean(answer.respondentJustification) && (
        <LabeledText
          label="RESPONDENT JUSTIFICATION"
          value={answer.respondentJustification}
        />
      )}
      {Boolean(answer.evidence) && <LabeledText label="EVIDENCE CONTEXT" value={answer.evidence} />}
      {Boolean(answer.evaluatorNote) && (
        <View style={styles.evaluatorNote}>
          <Text style={styles.fieldLabel}>EVALUATOR NOTE</Text>
          <Text style={styles.noteText}>{answer.evaluatorNote}</Text>
        </View>
      )}
    </View>
  );
}

function LabeledText({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.labeledText}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.secondaryText}>{value}</Text>
    </View>
  );
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function addAutoFilter(sheet: XLSX.WorkSheet) {
  if (sheet["!ref"]) sheet["!autofilter"] = { ref: sheet["!ref"] };
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(date);
}

function unavailableScore(state: string) {
  return state === "withheld" ? "Withheld" : "Unavailable";
}

function formatPercent(value: number) {
  return `${Number((value * 100).toFixed(4))}%`;
}

function formatScore(value: number | null) {
  if (value == null) return "Unavailable";
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 42,
    paddingRight: 44,
    paddingBottom: 52,
    paddingLeft: 44,
    backgroundColor: "#ffffff",
    color: "#0f172a",
    fontFamily: "Helvetica",
    fontSize: 9,
    lineHeight: 1.45,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 22,
  },
  compactHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingBottom: 10,
    marginBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  brand: {
    color: "#4f46e5",
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.1,
  },
  documentTitle: {
    marginTop: 3,
    fontSize: 15,
    fontWeight: 700,
  },
  headerMeta: {
    color: "#64748b",
    fontSize: 8,
  },
  hero: {
    padding: 24,
    marginBottom: 22,
    borderRadius: 10,
    backgroundColor: "#0f172a",
    color: "#ffffff",
  },
  eyebrow: {
    color: "#a5b4fc",
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.3,
  },
  resultLevel: {
    marginTop: 8,
    fontSize: 28,
    fontWeight: 700,
    lineHeight: 1.15,
  },
  resultScoreRow: {
    marginTop: 12,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#334155",
  },
  resultScore: {
    color: "#cbd5e1",
    fontSize: 10,
    lineHeight: 1.3,
  },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: 700,
  },
  detailGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginRight: -8,
    marginBottom: 12,
  },
  detail: {
    width: "33.333%",
    paddingRight: 8,
    marginBottom: 8,
  },
  detailLabel: {
    color: "#64748b",
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  detailValue: {
    marginTop: 2,
    fontSize: 9,
    fontWeight: 700,
  },
  table: {
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 5,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  tableHeader: {
    backgroundColor: "#f1f5f9",
    color: "#475569",
    fontSize: 7,
    fontWeight: 700,
    textTransform: "uppercase",
  },
  tableCell: {
    paddingTop: 7,
    paddingRight: 7,
    paddingBottom: 7,
    paddingLeft: 7,
  },
  dimensionColumn: { width: "42%" },
  scoreColumn: { width: "18%" },
  levelColumn: { width: "28%" },
  itemsColumn: { width: "12%", textAlign: "right" },
  noteBox: {
    padding: 12,
    borderRadius: 6,
    backgroundColor: "#eef2ff",
    borderWidth: 1,
    borderColor: "#c7d2fe",
  },
  bodyText: { color: "#334155", fontSize: 9 },
  answerTitle: { fontSize: 20, fontWeight: 700 },
  answerIntro: { marginTop: 4, marginBottom: 16, color: "#64748b" },
  answerBlock: {
    paddingTop: 11,
    paddingRight: 12,
    paddingBottom: 11,
    paddingLeft: 12,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    backgroundColor: "#ffffff",
  },
  answerPath: { color: "#6366f1", fontSize: 7, fontWeight: 700 },
  questionText: { marginTop: 4, fontSize: 10, fontWeight: 700 },
  answerMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    marginBottom: 8,
  },
  typePill: {
    paddingTop: 2,
    paddingRight: 5,
    paddingBottom: 2,
    paddingLeft: 5,
    marginRight: 6,
    borderRadius: 4,
    color: "#475569",
    backgroundColor: "#f1f5f9",
    fontSize: 7,
    textTransform: "uppercase",
  },
  reviewText: { color: "#64748b", fontSize: 7, textTransform: "capitalize" },
  scoreText: { marginLeft: "auto", color: "#0f172a", fontSize: 7, fontWeight: 700 },
  fieldLabel: {
    color: "#64748b",
    fontSize: 6.5,
    fontWeight: 700,
    letterSpacing: 0.6,
  },
  answerText: { marginTop: 2, color: "#0f172a", fontSize: 9 },
  labeledText: { marginTop: 7 },
  secondaryText: { marginTop: 2, color: "#475569", fontSize: 8 },
  evaluatorNote: {
    marginTop: 7,
    padding: 7,
    borderRadius: 4,
    backgroundColor: "#f8fafc",
  },
  noteText: { marginTop: 2, color: "#334155", fontSize: 8 },
  footer: {
    position: "absolute",
    right: 44,
    bottom: 22,
    left: 44,
    flexDirection: "row",
    justifyContent: "space-between",
    color: "#94a3b8",
    fontSize: 7,
  },
});
