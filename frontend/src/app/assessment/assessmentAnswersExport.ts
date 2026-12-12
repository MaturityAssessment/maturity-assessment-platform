import type { AssessmentResponse, MaturityModel, QuestionEvaluationResponse } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { getFieldName, isAnswered, isDependentQuestionDisabled } from "./assessmentFlowUtils.ts";
import { hydrateQuestionResponses } from "./assessmentQuestionResponses.ts";
import { assessmentExportFileName } from "./assessmentExportFileName.ts";
import { buildAssessmentEvidenceExportData, formatExportEvidenceContext, readableExportEvidence } from "./assessmentEvidenceExport.ts";
import {
  formatAssessmentExportAnswer,
} from "./assessmentResultsExport.ts";

export type AssessmentAnswersExportFormat = "xlsx" | "csv" | "json";

export function buildAssessmentAnswersExportData(
  assessment: AssessmentResponse,
  model: MaturityModel,
  practiceSteps: AssessmentPracticeStep[],
  exportedAt = new Date().toISOString()
) {
  const evaluations = Object.values(assessment.questionEvaluations ?? {});
  const byQuestionId = new Map(evaluations.map(value => [value.questionId, value]));
  // Normalize response keys before resolving branches, including older saved assessments.
  const responses: Record<string, QuestionEvaluationResponse> = {};
  for (const step of practiceSteps) {
    for (const question of step.practice.questions) {
      const key = getFieldName(step, question);
      const evaluation = assessment.questionEvaluations?.[key] ?? (question.id == null ? undefined : byQuestionId.get(question.id));
      if (evaluation) responses[key] = { ...evaluation, responseKey: key };
    }
  }
  const formData = hydrateQuestionResponses(responses);
  const evidence = buildAssessmentEvidenceExportData(assessment.evidence ?? [], practiceSteps);
  const evidenceByPractice = new Map<number, typeof evidence>();
  for (const item of evidence) {
    const items = evidenceByPractice.get(item.practiceId) ?? [];
    items.push(item);
    evidenceByPractice.set(item.practiceId, items);
  }

  return {
    schemaVersion: 1,
    exportedAt,
    evidence,
    assessment: {
      id: assessment.id,
      name: assessment.name ?? "",
      status: assessment.status ?? (assessment.isCompleted ? "COMPLETED" : "DRAFT"),
      organizationId: assessment.assessedOrganizationId ?? null,
      organizationName: assessment.assessedOrganizationName ?? "",
      modelId: assessment.maturityModelId ?? model.id ?? null,
      modelName: model.name,
      modelVersion: assessment.maturityModelVersion ?? model.version ?? null,
      createdAt: assessment.createdAt,
      updatedAt: assessment.updatedAt ?? null,
    },
    answers: practiceSteps.flatMap(step => step.practice.questions.map(question => {
      const responseKey = getFieldName(step, question);
      const evaluation = responses[responseKey];
      const inactive = isDependentQuestionDisabled(step, question, formData);
      const answered = !inactive && isAnswered(evaluation?.response);
      return {
        responseKey,
        dimensionId: step.dimension.id ?? "",
        dimension: step.dimension.name,
        moduleCode: step.module.code ?? "",
        module: step.module.name,
        practiceId: step.practice.id ?? null,
        practiceCode: step.practice.code ?? "",
        practice: step.practice.name,
        questionId: question.id ?? null,
        questionCode: question.code ?? "",
        question: question.text,
        questionType: question.type,
        required: Boolean(question.required),
        state: inactive ? "inactive" : answered ? "answered" : "not_answered",
        answer: inactive ? "" : answered ? formatAssessmentExportAnswer(question, evaluation) : "Not answered",
        response: answered ? evaluation!.response : null,
        choiceIndex: answered ? evaluation?.choiceIndex ?? null : null,
        respondentJustification: answered ? evaluation?.respondentJustification ?? "" : "",
        evidence: formatExportEvidenceContext(evidenceByPractice.get(step.practice.id!) ?? [], question.id),
      };
    })),
  };
}

export type AssessmentAnswersExportData = ReturnType<typeof buildAssessmentAnswersExportData>;
export type ExportCell = string | number | boolean;

export function getAssessmentAnswersExportFileName(data: AssessmentAnswersExportData, format: AssessmentAnswersExportFormat | "zip") {
  return assessmentExportFileName(data.assessment.name.trim() || data.assessment.modelName, "answers", format, data.exportedAt);
}

function readableAnswer(answer: AssessmentAnswersExportData["answers"][number]) {
  return answer.state === "inactive" ? "Not asked (conditional question)" : answer.answer;
}

export function assessmentExportStatus(status: AssessmentResponse["status"]) {
  switch (status) {
    case "DRAFT": return "In progress";
    case "PENDING_REVIEW": return "Awaiting review";
    case "CHANGES_REQUESTED": return "Changes requested";
    case "COMPLETED": return "Completed";
    default: return "In progress";
  }
}

/** Keep the answer table focused on the questionnaire; metadata belongs in the summary. */
export function assessmentAnswersExportRows(data: AssessmentAnswersExportData): ExportCell[][] {
  return [
    ["Dimension", "Module", "Practice", "Question", "Answer", "Justification", "Evidence"],
    ...data.answers.map(answer => [
      answer.dimension, answer.module, answer.practice, answer.question, readableAnswer(answer), answer.respondentJustification, answer.evidence,
    ]),
  ];
}

type ReadablePractice = {
  name: string;
  questions: Array<{ question: string; answer: string; justification?: string; evidence?: string }>;
  evidence?: ReturnType<typeof readableExportEvidence>[];
};
type ReadableModule = { name: string; practices: ReadablePractice[] };
type ReadableDimension = { name: string; modules: ReadableModule[] };

export function assessmentAnswersExportDocument(data: AssessmentAnswersExportData) {
  const dimensions = new Map<string, ReadableDimension>();
  const modules = new Map<string, ReadableModule>();
  const practices = new Map<string, ReadablePractice>();
  const practiceFor = (context: Pick<AssessmentAnswersExportData["answers"][number], "dimensionId" | "dimension" | "moduleCode" | "module" | "practiceId" | "practiceCode" | "practice">) => {
    const dimensionKey = context.dimensionId || context.dimension;
    const moduleKey = JSON.stringify([dimensionKey, context.moduleCode || context.module]);
    const practiceKey = JSON.stringify([moduleKey, context.practiceId ?? (context.practiceCode || context.practice)]);
    let dimension = dimensions.get(dimensionKey);
    if (!dimension) {
      dimension = { name: context.dimension, modules: [] };
      dimensions.set(dimensionKey, dimension);
    }
    let moduleGroup = modules.get(moduleKey);
    if (!moduleGroup) {
      moduleGroup = { name: context.module, practices: [] };
      modules.set(moduleKey, moduleGroup);
      dimension.modules.push(moduleGroup);
    }
    let practice = practices.get(practiceKey);
    if (!practice) {
      practice = { name: context.practice, questions: [] };
      practices.set(practiceKey, practice);
      moduleGroup.practices.push(practice);
    }
    return practice;
  };
  for (const answer of data.answers) {
    practiceFor(answer).questions.push({
      question: answer.question,
      answer: readableAnswer(answer),
      ...(answer.respondentJustification ? { justification: answer.respondentJustification } : {}),
      ...(answer.evidence ? { evidence: answer.evidence } : {}),
    });
  }
  for (const item of data.evidence) {
    const practice = practiceFor(item);
    (practice.evidence ??= []).push(readableExportEvidence(item));
  }
  return {
    assessment: {
      name: data.assessment.name.trim() || data.assessment.modelName,
      organization: data.assessment.organizationName,
      model: data.assessment.modelName,
      ...(data.assessment.modelVersion == null ? {} : { modelVersion: data.assessment.modelVersion }),
      status: assessmentExportStatus(data.assessment.status),
    },
    exportedAt: data.exportedAt,
    dimensions: [...dimensions.values()],
  };
}

export function serializeAssessmentAnswersCsv(data: AssessmentAnswersExportData) {
  return serializeExportCsv(assessmentAnswersExportRows(data));
}

export function serializeExportCsv(rows: ExportCell[][]) {
  // BOM helps Excel recognize UTF-8. Quote every cell and neutralize formula-like text.
  return "\uFEFF" + rows.map(row => row.map(value => {
    const text = typeof value === "string" && (/^[\s\u0000-\u001f]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value))
      ? `'${value}` : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n") + "\r\n";
}
