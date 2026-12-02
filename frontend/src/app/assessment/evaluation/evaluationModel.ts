import type { useTranslations } from "next-intl";
import { isNotApplicableAnswer } from "../../../lib/notApplicable.ts";
import { getSingleChoiceIndex, singleChoiceValue } from "../singleChoiceResponse.ts";
import type {
  AssessmentDetail,
  EvaluationDimension,
  EvaluationModel,
  EvaluationProgress,
  EvaluationQuestion,
  QuestionReviewDraft,
} from "./types";
import type {
  Evidence,
  MaturityModel,
  Question,
} from "@/api/types";

export function buildResponseKey(
  dimensionId: string | undefined,
  moduleCode: string | undefined,
  practiceId: number | string | undefined,
  questionId: number | undefined
) {
  if (questionId == null) return null;
  return `${dimensionId ?? ""}_${moduleCode ?? ""}_${practiceId ?? ""}_${questionId}`;
}

type EvaluationTranslator = ReturnType<typeof useTranslations<"evaluation">>;
type EvaluationFormatter = { number: (value: number, options?: Intl.NumberFormatOptions) => string };

export function formatResponseValue(value: unknown, t: EvaluationTranslator, format: EvaluationFormatter) {
  if (isNotApplicableAnswer(value)) return t("notApplicable");
  if (value === null || value === undefined) return t("noResponse");
  if (typeof value === "string") return value.trim() || t("noResponse");
  if (typeof value === "number") return format.number(value, { maximumFractionDigits: 20 });
  if (typeof value === "boolean") {
    return t(value ? "yes" : "no");
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function formatQuestionResponseValue(
  question: Question,
  value: unknown,
  t: EvaluationTranslator,
  format: EvaluationFormatter
) {
  if (!isAnswered(value)) {
    return t("noResponse");
  }

  if (isNotApplicableAnswer(value)) return t("notApplicable");

  if (question.type === "boolean") {
    if (value === true || value === 1 || value === "1") return t("yes");
    if (value === false || value === 0 || value === "0") return t("no");
    return formatResponseValue(value, t, format);
  }

  if (question.type === "multiple_selection" && Array.isArray(value)) {
    return value.length === 0 ? t("noneSelected") : value.map((index) => question.choices?.[index]?.label ?? t("unknownOption")).join("; ");
  }
  if (question.type === "multiple_choice") {
    const choice = question.choices?.[getSingleChoiceIndex(question, value) ?? -1];
    if (choice) return choice.label;
    return t("configuredOption");
  }

  if (question.type === "likert") {
    const selectedPoint = Number(value);
    const pointCount = question.scalePointCount ?? 5;
    const endpointLabel =
      selectedPoint === 1
        ? question.scaleMinLabel
        : selectedPoint === pointCount
          ? question.scaleMaxLabel
          : undefined;
    return endpointLabel?.trim()
      ? t("scaleResponseWithLabel", { point: selectedPoint, total: pointCount, label: endpointLabel })
      : t("scaleResponse", { point: selectedPoint, total: pointCount });
  }

  if (question.type === "numeric" || question.type === "percentage") {
    const numericValue = Number(value);
    const suffix = question.type === "percentage" ? "%" : "";
    return Number.isFinite(numericValue)
      ? `${format.number(numericValue, { maximumFractionDigits: 20 })}${suffix}`
      : `${formatResponseValue(value, t, format)}${suffix}`;
  }

  return formatResponseValue(value, t, format);
}

export function isAnswered(value: unknown) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
}

export function buildEvaluationModel(
  assessment: AssessmentDetail,
  maturityModel: MaturityModel | null,
  evidence: Evidence[]
): EvaluationModel {
  const evidenceByPractice = evidence.reduce<Map<number, Evidence[]>>(
    (acc, item) => {
      const list = acc.get(item.practiceId) || [];
      list.push(item);
      acc.set(item.practiceId, list);
      return acc;
    },
    new Map<number, Evidence[]>()
  );
  const dimensions: EvaluationDimension[] = [];
  const questions: EvaluationQuestion[] = [];
  const evaluations = assessment.questionEvaluations || {};

  for (const dimension of maturityModel?.dimensions || []) {
    const dimensionId = dimension.id ?? "";
    const groups: EvaluationDimension["groups"] = [];

    for (const maturityModule of dimension.modules || []) {
      const moduleCode = maturityModule.code ?? "";
      for (const practice of maturityModule.practices || []) {
        const practiceId =
          practice.id !== undefined && practice.id !== null
            ? practice.id
            : practice.name;
        const groupQuestions: EvaluationQuestion[] = [];

        for (const question of practice.questions || []) {
          const responseKey = buildResponseKey(
            dimensionId,
            moduleCode,
            practiceId,
            question.id
          );
          if (!responseKey || !question.id) continue;

          const savedEvaluation = evaluations[responseKey];
          const responseValue = savedEvaluation?.choiceIndex != null
            ? singleChoiceValue(savedEvaluation.choiceIndex) : savedEvaluation?.response;
          const reviewable =
            isAnswered(responseValue);

          if (!reviewable) continue;

          const row: EvaluationQuestion = {
            responseKey,
            questionId: question.id,
            question,
            dimensionId,
            dimensionName: dimension.name || dimensionId,
            moduleName: maturityModule.name || moduleCode || "",
            practiceName: practice.name || "",
            responseValue,
            initialScore: savedEvaluation?.initialScore ?? null,
            requiresManualScore:
              isAnswered(responseValue) && question.type === "open_answer" && !isNotApplicableAnswer(responseValue),
          };
          groupQuestions.push(row);
          questions.push(row);
        }

        if (groupQuestions.length > 0 || (evidenceByPractice.get(practice.id!)?.length ?? 0) > 0) {
          groups.push({
            practiceId: practice.id,
            evidence: evidenceByPractice.get(practice.id!) || [],
            moduleName: maturityModule.name || moduleCode || "",
            practiceName: practice.name || "",
            questions: groupQuestions,
          });
        }
      }
    }

    if (groups.length > 0) {
      dimensions.push({
        id: dimensionId,
        name: dimension.name || dimensionId,
        description: dimension.description,
        groups,
      });
    }
  }

  return { assessment, maturityModel, evidence, dimensions, questions };
}

export function initialReviewDrafts(
  questions: EvaluationQuestion[],
  assessment: AssessmentDetail
) {
  const drafts: Record<string, QuestionReviewDraft> = {};
  for (const question of questions) {
    const saved = assessment.questionEvaluations?.[question.responseKey];
    drafts[question.responseKey] = {
      validationStatus: saved?.validationStatus ?? undefined,
      manualScore: saved?.manualScore ?? undefined,
      reviewerNote: saved?.reviewerNote || "",
    };
  }
  return drafts;
}

export function calculateProgress(
  questions: EvaluationQuestion[],
  reviews: Record<string, QuestionReviewDraft>
): EvaluationProgress {
  return questions.reduce<EvaluationProgress>(
    (acc, question) => {
      const review = reviews[question.responseKey];
      const status = review?.validationStatus;
      const note = review?.reviewerNote?.trim();
      const needsScore =
        question.requiresManualScore || status === "ADJUSTED";
      const needsNote = status === "ADJUSTED" || status === "FLAGGED";

      acc.total += 1;
      if (status) acc.reviewed += 1;
      else acc.missingStatus += 1;
      if (needsScore && typeof review?.manualScore !== "number") {
        acc.missingManualScores += 1;
      }
      if (needsNote && !note) acc.missingNotes += 1;
      if (status === "FLAGGED") acc.flagged += 1;
      if (status === "ADJUSTED") acc.adjusted += 1;
      return acc;
    },
    {
      total: 0,
      reviewed: 0,
      missingStatus: 0,
      missingManualScores: 0,
      missingNotes: 0,
      flagged: 0,
      adjusted: 0,
    }
  );
}
