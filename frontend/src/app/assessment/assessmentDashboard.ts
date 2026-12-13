import type {
  AssessmentData,
  AssessmentEvidenceInputItem,
  AssessmentResponse,
  Dimension,
  MaturityModel,
  Module,
  Question,
  QuestionEvaluationResponse,
} from "../../api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import {
  getAssessmentCompletionWarnings,
  getAssessmentPracticeProgress,
  getPracticeCompletionIssues,
  isDependentQuestionDisabled,
  isPracticeRequiredComplete,
  sumAssessmentCompletionIssues,
  type AssessmentCompletionIssues,
} from "./assessmentFlowUtils.ts";
import type { AssessmentTranslator } from "./assessmentMessages";
import { getPracticeReviewCounts, isReviewedItemUpdated } from "./assessmentReviewFeedback.ts";

export type DashboardQuestionStatus =
  | "not-started"
  | "in-progress"
  | "completed";

export type AssessmentDimensionSummary = AssessmentCompletionIssues & {
  key: string;
  dimension: Dimension;
  practiceCount: number;
  warningIssues: AssessmentCompletionIssues;
  answeredCount: number;
  totalCount: number;
  unansweredCount: number;
  optionalUnansweredCount: number;
  requiredComplete: boolean;
  status: DashboardQuestionStatus;
  flaggedCount: number;
  outstandingFlaggedCount: number;
  adjustedCount: number;
};

export type AssessmentDashboardSummary = AssessmentCompletionIssues & {
  warningIssues: AssessmentCompletionIssues;
  answeredCount: number;
  totalCount: number;
  unansweredCount: number;
  progressPercentage: number;
  flaggedCount: number;
  outstandingFlaggedCount: number;
  adjustedCount: number;
  dimensions: AssessmentDimensionSummary[];
};

type EvidenceByField = Map<string, AssessmentEvidenceInputItem[]>;

export function buildAssessmentDashboardSummary(
  model: MaturityModel,
  practiceSteps: AssessmentPracticeStep[],
  formData: AssessmentData,
  evidenceByField: EvidenceByField,
  questionEvaluations: Record<string, QuestionEvaluationResponse> = {},
  respondentUpdatedResponseKeys: ReadonlySet<string> = new Set(),
  warningPracticeKeys: ReadonlySet<string> = new Set()
): AssessmentDashboardSummary {
  const dimensions = model.dimensions.map((dimension, dimensionIndex) => {
    const dimensionSteps = practiceSteps.filter(
      (step) => step.dimension === dimension
    );
    const questions = dimensionSteps.flatMap((step) =>
      step.practice.questions.flatMap((question) => {
        if (
          question.id == null ||
          isDashboardQuestionDisabled(step, question, formData)
        ) {
          return [];
        }

        return [
          {
            required: Boolean(question.required),
            status: getDashboardQuestionStatus(
              step,
              question,
              formData,
              evidenceByField
            ),
          },
        ];
      })
    );
    const answeredCount = questions.filter(
      ({ status }) => status !== "not-started"
    ).length;
    const totalCount = questions.length;
    const unansweredCount = totalCount - answeredCount;
    const optionalUnansweredCount = questions.filter(
      ({ required, status }) => !required && status === "not-started"
    ).length;
    const requiredComplete = totalCount > 0 && dimensionSteps.every((step) =>
      isPracticeRequiredComplete(step, formData, evidenceByField));
    const dimensionQuestionIds = new Set(
      dimensionSteps.flatMap((step) =>
        step.practice.questions.flatMap((question) =>
          question.id == null ? [] : [question.id]
        )
      )
    );
    const dimensionEvaluations = Object.values(questionEvaluations).filter(
      (evaluation) => dimensionQuestionIds.has(evaluation.questionId)
    );

    return {
      ...sumAssessmentCompletionIssues(dimensionSteps.map((step) =>
        getPracticeCompletionIssues(step, formData, evidenceByField))),
      warningIssues: sumAssessmentCompletionIssues(dimensionSteps.map(step =>
        getAssessmentCompletionWarnings(
          getPracticeCompletionIssues(step, formData, evidenceByField),
          warningPracticeKeys.has(step.key)
        ))),
      key: dimension.id || `dimension-${dimensionIndex}`,
      dimension,
      practiceCount: dimensionSteps.length,
      answeredCount,
      totalCount,
      unansweredCount,
      optionalUnansweredCount,
      requiredComplete,
      flaggedCount: dimensionEvaluations.filter(
        (evaluation) => evaluation.validationStatus === "FLAGGED"
      ).length,
      outstandingFlaggedCount: dimensionEvaluations.filter(
        (evaluation) =>
          evaluation.validationStatus === "FLAGGED" &&
          !isReviewedItemUpdated(
            evaluation,
            respondentUpdatedResponseKeys
          )
      ).length,
      adjustedCount: dimensionEvaluations.filter(
        (evaluation) => evaluation.validationStatus === "ADJUSTED"
      ).length,
      status: requiredComplete
        ? "completed"
        : answeredCount > 0
          ? "in-progress"
          : "not-started",
    } satisfies AssessmentDimensionSummary;
  });

  const totals = dimensions.reduce(
    (summary, dimension) => ({
      answeredCount: summary.answeredCount + dimension.answeredCount,
      totalCount: summary.totalCount + dimension.totalCount,
      unansweredCount: summary.unansweredCount + dimension.unansweredCount,
    }),
    {
      answeredCount: 0,
      totalCount: 0,
      unansweredCount: 0,
    }
  );

  return {
    ...totals,
    warningIssues: sumAssessmentCompletionIssues(dimensions.map(dimension => dimension.warningIssues)),
    ...sumAssessmentCompletionIssues(
      dimensions.filter((dimension) => dimension.status !== "not-started")
    ),
    flaggedCount: Object.values(questionEvaluations).filter(
      (evaluation) => evaluation.validationStatus === "FLAGGED"
    ).length,
    outstandingFlaggedCount: Object.values(questionEvaluations).filter(
      (evaluation) =>
        evaluation.validationStatus === "FLAGGED" &&
        !isReviewedItemUpdated(
          evaluation,
          respondentUpdatedResponseKeys
        )
    ).length,
    adjustedCount: Object.values(questionEvaluations).filter(
      (evaluation) => evaluation.validationStatus === "ADJUSTED"
    ).length,
    progressPercentage:
      totals.totalCount === 0
        ? 0
        : Math.round((totals.answeredCount / totals.totalCount) * 100),
    dimensions,
  };
}

/** Where an assessment is, in the words used on Home and in the assessment bar. */
export type AssessmentStage = "answering" | "ready" | "changes" | "review" | "results";

export function getAssessmentStage(
  assessment: Pick<AssessmentResponse, "status" | "isCompleted">,
  requiredComplete: boolean
): AssessmentStage {
  if (assessment.isCompleted || assessment.status === "COMPLETED") return "results";
  if (assessment.status === "PENDING_REVIEW") return "review";
  if (assessment.status === "CHANGES_REQUESTED") return "changes";
  return requiredComplete ? "ready" : "answering";
}

export type DashboardModule = {
  key: string;
  dimension: Dimension;
  module: Module;
  steps: AssessmentPracticeStep[];
  answeredPractices: number;
  totalPractices: number;
  /** Reviewer requests not yet acted on. */
  changesLeft: number;
  /** Reviewer requests already acted on. */
  changesMade: number;
};

export type DashboardDimension = {
  key: string;
  dimension: Dimension;
  modules: DashboardModule[];
  answeredPractices: number;
  totalPractices: number;
  changesLeft: number;
};

/** Use the same practice scope for warning locations and warning totals. */
export function getDashboardWarningModules(
  modules: DashboardModule[],
  formData: AssessmentData,
  evidenceByField: EvidenceByField,
  warningPracticeKeys?: ReadonlySet<string>
): DashboardModule[] {
  return modules.filter(module => module.steps.some(step => {
    if (warningPracticeKeys && !warningPracticeKeys.has(step.key)) return false;
    const issues = getPracticeCompletionIssues(step, formData, evidenceByField);
    return issues.missingRequiredAnswerCount > 0 || issues.invalidAnswerCount > 0 || issues.missingEvidenceCount > 0;
  }));
}

/** A practice counts as answered once its required items are complete and something is answered. */
export function isPracticeAnswered(
  step: AssessmentPracticeStep,
  formData: AssessmentData,
  evidenceByField: EvidenceByField
) {
  const progress = getAssessmentPracticeProgress(step, formData, evidenceByField);
  return progress.isRequiredComplete && progress.answeredCount > 0;
}

/** Dimensions with their visible modules, practice counts and open reviewer requests. */
export function buildDashboardDimensions(
  model: MaturityModel,
  practiceSteps: AssessmentPracticeStep[],
  formData: AssessmentData,
  evidenceByField: EvidenceByField,
  questionEvaluations: Record<string, QuestionEvaluationResponse> = {},
  respondentUpdatedResponseKeys: ReadonlySet<string> = new Set()
): DashboardDimension[] {
  return model.dimensions.map((dimension, dimensionIndex) => {
    const modules = dimension.modules.flatMap((module, moduleIndex) => {
      const steps = practiceSteps.filter((step) => step.module === module);
      if (steps.length === 0) return [];
      const reviews = steps.map((step) =>
        getPracticeReviewCounts(step, questionEvaluations, respondentUpdatedResponseKeys));
      const changesLeft = reviews.reduce((sum, counts) => sum + counts.outstandingFlaggedCount, 0);
      return [{
        key: module.id != null ? `module-${module.id}` : `module-${dimensionIndex}-${moduleIndex}`,
        dimension,
        module,
        steps,
        answeredPractices: steps.filter((step) => isPracticeAnswered(step, formData, evidenceByField)).length,
        totalPractices: steps.length,
        changesLeft,
        changesMade: reviews.reduce((sum, counts) => sum + counts.flaggedCount, 0) - changesLeft,
      } satisfies DashboardModule];
    });
    return {
      key: dimension.id || `dimension-${dimensionIndex}`,
      dimension,
      modules,
      answeredPractices: modules.reduce((sum, module) => sum + module.answeredPractices, 0),
      totalPractices: modules.reduce((sum, module) => sum + module.totalPractices, 0),
      changesLeft: modules.reduce((sum, module) => sum + module.changesLeft, 0),
    };
  }).filter((dimension) => dimension.modules.length > 0);
}

/**
 * Continue prioritizes outstanding reviewer requests, then incomplete required items.
 * Untouched optional practices are offered only while answering the initial draft.
 * `moduleIds` limits it to a team member's modules; `isLocked` skips modules waiting on prerequisites.
 */
export function findContinuePractice(
  practiceSteps: AssessmentPracticeStep[],
  {
    formData,
    evidenceByField,
    questionEvaluations,
    respondentUpdatedResponseKeys = new Set(),
    changesRequested = false,
    moduleIds,
    isLocked = () => false,
  }: {
    formData: AssessmentData;
    evidenceByField: EvidenceByField;
    questionEvaluations?: Record<string, QuestionEvaluationResponse>;
    respondentUpdatedResponseKeys?: ReadonlySet<string>;
    changesRequested?: boolean;
    moduleIds?: ReadonlySet<number> | null;
    isLocked?: (step: AssessmentPracticeStep) => boolean;
  }
): AssessmentPracticeStep | null {
  const candidates = practiceSteps.filter((step) =>
    (!moduleIds || (step.module.id != null && moduleIds.has(step.module.id))) && !isLocked(step));
  if (changesRequested) {
    const requested = candidates.find((step) =>
      getPracticeReviewCounts(step, questionEvaluations, respondentUpdatedResponseKeys).outstandingFlaggedCount > 0);
    if (requested) return requested;
  }
  const incomplete = candidates.find((step) => !isPracticeRequiredComplete(step, formData, evidenceByField));
  if (incomplete || changesRequested) return incomplete ?? null;
  return candidates.find((step) => getAssessmentPracticeProgress(step, formData, evidenceByField).answeredCount === 0) ?? null;
}

export function formatAssessmentTitle(ta: AssessmentTranslator, modelName: string) {
  const name = modelName.trim();
  return /\bassessment$/i.test(name) ? name : ta("assessmentTitle", { name });
}

function getDashboardQuestionStatus(
  step: AssessmentPracticeStep,
  question: Question,
  formData: AssessmentData,
  evidenceByField: EvidenceByField
): DashboardQuestionStatus {
  const fieldName = getDashboardFieldName(step, question);
  const hasAnswer = isPopulated(formData[fieldName]);

  if (!hasAnswer) return "not-started";
  if (!isDashboardResponseValid(question, formData[fieldName])) {
    return "in-progress";
  }

  return "completed";
}

function isDashboardQuestionDisabled(
  step: AssessmentPracticeStep, question: Question, formData: AssessmentData
) {
  return isDependentQuestionDisabled(step, question, formData);
}

function getDashboardFieldName(
  step: AssessmentPracticeStep,
  question: Question
) {
  return `${step.dimension.id}_${step.module.code}_${String(
    step.practice.id || step.practice.name
  )}_${question.id}`;
}

function isDashboardResponseValid(question: Question, value: unknown) {
  if (question.type !== "numeric" && question.type !== "percentage") {
    return true;
  }

  const numericValue = typeof value === "number" ? value : Number(value);
  const minimum = question.rangeMin;
  const maximum = question.rangeMax;

  return (
    Number.isFinite(numericValue) &&
    Number.isInteger(numericValue) &&
    typeof minimum === "number" &&
    typeof maximum === "number" &&
    numericValue >= minimum &&
    numericValue <= maximum
  );
}

function isPopulated(value: unknown) {
  return value !== undefined && value !== null && value !== "";
}
