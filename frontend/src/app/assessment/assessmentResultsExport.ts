import { isNotApplicableAnswer } from "../../lib/notApplicable.ts";
import type {
  AssessmentResponse,
  AssessmentElementResult,
  Evidence,
  MaturityModel,
  Question,
  QuestionEvaluationResponse,
} from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { getFieldName } from "./assessmentFlowUtils.ts";
import { assessmentExportFileName } from "./assessmentExportFileName.ts";
import {
  buildAssessmentResultMetrics,
  getEffectiveQuestionScore,
} from "./assessmentResults.ts";

export type AssessmentExportAnswer = {
  responseKey: string;
  dimension: string;
  module: string;
  practice: string;
  questionCode: string;
  question: string;
  questionType: string;
  answer: string;
  respondentJustification: string;
  evidence: string;
  initialScore: number | null;
  finalScore: number | null;
  reviewStatus: string;
  evaluatorNote: string;
};

export type AssessmentResultsExportData = {
  targetProfileComparison?: AssessmentResponse["targetProfileComparison"];
  profiling?: AssessmentResponse["profiling"];
  profilingAnswers?: Array<{ question: string; answer: string }>;
  assessmentId: number;
  assessmentName?: string;
  modelName: string;
  modelVersion: number | null;
  domainName: string;
  completedAt: string;
  respondent: string; // Organization owner; retained export field name.
  creator?: string;
  overallMaturityLevel: string;
  overallScore: number | null;
  scaleMax: number;
  evaluatorInsight: string;
  dimensions: ReturnType<typeof buildAssessmentResultMetrics>["dimensions"];
  scoreDistribution: ReturnType<
    typeof buildAssessmentResultMetrics
  >["scoreDistribution"];
  answers: AssessmentExportAnswer[];
  elementResults: AssessmentElementResult[];
};

export function buildAssessmentResultsExportData(
  assessment: AssessmentResponse,
  model: MaturityModel,
  practiceSteps: AssessmentPracticeStep[]
): AssessmentResultsExportData {
  const metrics = buildAssessmentResultMetrics(assessment, model, practiceSteps);
  const scaleMax = Math.max(
    1,
    model.levels?.reduce(
      (maximum, level) => Math.max(maximum, level.number),
      0
    ) || model.levels?.length || 5
  );
  const evaluations = Object.values(assessment.questionEvaluations || {});
  const evaluationByQuestionId = new Map(
    evaluations.map((evaluation) => [evaluation.questionId, evaluation])
  );
  const evidenceByPracticeId = groupEvidenceByPracticeId(
    assessment.evidence || []
  );

  const answers = practiceSteps.flatMap((step) =>
    step.practice.questions.map<AssessmentExportAnswer>((question) => {
      const responseKey = getFieldName(step, question);
      const evaluation =
        assessment.questionEvaluations?.[responseKey] ||
        (question.id == null
          ? undefined
          : evaluationByQuestionId.get(question.id));
      const evidence =
        question.id == null ? [] : evidenceByPracticeId.get(step.practice.id!) || [];

      return {
        responseKey,
        dimension: step.dimension.name,
        module: step.module.name,
        practice: step.practice.name,
        questionCode: question.code?.trim() || String(question.id || ""),
        question: question.text,
        questionType: formatQuestionType(question.type),
        answer: formatAssessmentExportAnswer(question, evaluation),
        respondentJustification:
          evaluation?.respondentJustification?.trim() || "",
        evidence: formatEvidenceContext(evidence, question.id),
        initialScore: finiteNumber(evaluation?.initialScore),
        finalScore: evaluation
          ? finiteNumber(getEffectiveQuestionScore(evaluation))
          : null,
        reviewStatus: formatReviewStatus(evaluation),
        evaluatorNote: evaluation?.reviewerNote?.trim() || "",
      };
    })
  );

  return {
    targetProfileComparison: assessment.targetProfileComparison,
    profiling: assessment.profiling,
    profilingAnswers: Object.entries(assessment.profiling?.answers ?? {}).map(([questionId, optionId]) => {
      const question = model.targetProfiles?.questions.find(item => item.id === questionId);
      return { question: question?.text ?? "Unavailable question", answer: question?.options.find(item => item.id === optionId)?.label ?? "Unavailable answer" };
    }),
    assessmentId: assessment.id,
    assessmentName: assessment.name?.trim() || undefined,
    modelName: model.name,
    modelVersion: assessment.maturityModelVersion ?? model.version ?? null,
    domainName: assessment.domainName?.trim() || model.domain?.name?.trim() || "",
    completedAt: assessment.updatedAt || assessment.createdAt,
    respondent: assessment.assessedOrganizationName?.trim() || "",
    creator: assessment.creator?.name?.trim() || "",
    overallMaturityLevel:
      assessment.scoreState === "withheld" ? "Withheld" : assessment.overallMaturityLevel?.trim() || "Not available",
    overallScore: metrics.overallScore,
    scaleMax,
    evaluatorInsight: assessment.evaluatorInsight?.trim() || "",
    dimensions: metrics.dimensions,
    scoreDistribution: metrics.scoreDistribution,
    answers,
    elementResults: assessment.elementResults ?? [],
  };
}

export function getAssessmentExportFileName(
  data: Pick<AssessmentResultsExportData, "modelName" | "assessmentId" | "assessmentName">,
  extension: "pdf" | "xlsx",
  exportedAt = new Date().toISOString()
) {
  return assessmentExportFileName(data.assessmentName?.trim() || data.modelName, "results", extension, exportedAt);
}

function groupEvidenceByPracticeId(evidenceItems: Evidence[]) {
  const grouped = new Map<number, Evidence[]>();
  evidenceItems.forEach((evidence) => {
    const current = grouped.get(evidence.practiceId) || [];
    current.push(evidence);
    grouped.set(evidence.practiceId, current);
  });
  return grouped;
}

export function formatAssessmentExportAnswer(
  question: Question,
  evaluation: QuestionEvaluationResponse | undefined
) {
  const value = evaluation?.response;
  if (value === undefined || value === null || value === "") {
    return "Not answered";
  }

  if (isNotApplicableAnswer(value)) return "N/A (Not applicable)";

  if (question.type === "boolean") {
    if (Number(value) === 1) return "Yes";
    if (Number(value) === 0) return "No";
  }
  if (question.type === "multiple_selection" && Array.isArray(value)) {
    return value.length === 0 ? "None of the above" : value.map((index) => question.choices?.[index]?.label ?? "Unknown option").join("; ");
  }
  if (question.type === "multiple_choice") {
    const numericValue = Number(value);
    const choice = evaluation?.choiceIndex != null
      ? question.choices?.[evaluation.choiceIndex]
      : question.choices?.find((candidate) => Math.abs(candidate.score - numericValue) <= 1e-9);
    return choice ? choice.label : "Configured option";
  }
  if (question.type === "likert") {
    const point = Number(value);
    const pointCount = question.scalePointCount ?? 5;
    const endpointLabel =
      point === 1
        ? question.scaleMinLabel
        : point === pointCount
          ? question.scaleMaxLabel
          : undefined;
    return `Point ${String(value)} of ${pointCount}${endpointLabel?.trim() ? `: ${endpointLabel}` : ""}`;
  }
  if (question.type === "percentage") {
    return `${String(value)}%`;
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function formatEvidence(evidenceItems: Evidence[]) {
  return evidenceItems
    .map((evidence) => {
      const source =
        evidence.evidenceType === "URL"
          ? evidence.url || "URL evidence"
          : evidence.evidenceType === "TEXT" ? "Respondent note" : evidence.fileName || "File evidence";
      const description = evidence.description?.trim();
      return description ? `${source} — ${description}` : source;
    })
    .join("\n");
}

export function formatEvidenceContext(evidenceItems: Evidence[], questionId?: number) {
  const linked = evidenceItems.filter(item => questionId != null && item.referencedQuestionIds?.includes(questionId));
  const general = evidenceItems.filter(item => !item.referencedQuestionIds?.length);
  return [linked.length ? `Linked to this question: ${formatEvidence(linked)}` : "",
    general.length ? `General practice evidence: ${formatEvidence(general)}` : ""].filter(Boolean).join("\n");
}

function formatReviewStatus(evaluation?: QuestionEvaluationResponse) {
  if (!evaluation?.validationStatus) return "Not reviewed";
  return evaluation.validationStatus.toLowerCase().replace(/_/g, " ");
}

function formatQuestionType(type: Question["type"]) {
  return type.replace(/_/g, " ");
}

function finiteNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
