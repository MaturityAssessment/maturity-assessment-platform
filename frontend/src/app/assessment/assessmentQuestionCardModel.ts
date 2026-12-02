import type {
  Question,
  QuestionEvaluationResponse,
} from "@/api/types";
import type { AssessmentTranslator } from "@/app/assessment/assessmentMessages";
import type {
  QuestionCardFeedbackModel,
  QuestionCardStatus,
} from "@/components/assessment/question-card";
import { isNotApplicableAnswer } from "../../lib/notApplicable.ts";

export function getQuestionInstruction(ta: AssessmentTranslator, question: Question) {
  switch (question.type) {
    case "boolean":
      return ta("instructionBoolean");
    case "likert":
      return ta("instructionScale");
    case "multiple_selection":
      return ta("instructionSelection");
    case "multiple_choice":
      return ta("instructionChoice");
    case "numeric":
      return ta("instructionNumber");
    case "percentage":
      return ta("instructionPercentage");
    case "open_answer":
      return ta("instructionText");
  }
}

export function getQuestionCardStatus({
  disabled,
  complete,
  evaluation,
  respondentUpdated,
}: {
  disabled: boolean;
  complete: boolean;
  evaluation?: QuestionEvaluationResponse;
  respondentUpdated: boolean;
}): QuestionCardStatus {
  if (disabled) return "disabled";
  switch (evaluation?.validationStatus) {
    case "ACCEPTED":
      return "accepted";
    case "FLAGGED":
      return respondentUpdated ? "flagged-updated" : "flagged";
    case "ADJUSTED":
      return "adjusted";
    default:
      return complete ? "complete" : "unanswered";
  }
}

export function buildQuestionCardFeedback(ta: AssessmentTranslator,
  question: Question,
  evaluation: QuestionEvaluationResponse | undefined,
  respondentUpdated: boolean
): QuestionCardFeedbackModel | undefined {
  const status = evaluation?.validationStatus;
  if (!status) return undefined;

  if (status === "ACCEPTED") {
    return {
      tone: "accepted",
      title: ta("acceptedByEvaluator"),
      note: evaluation.reviewerNote?.trim() ? evaluation.reviewerNote : undefined,
      readOnly: true,
    };
  }

  if (status === "FLAGGED") {
    return {
      tone: respondentUpdated ? "updated" : "flagged",
      title: respondentUpdated
        ? ta("requestedUpdated")
        : ta("changesRequested"),
      note: evaluation.reviewerNote?.trim() ? evaluation.reviewerNote : undefined,
      prompt: respondentUpdated
        ? undefined
        : ta("updateAnswerHelp"),
    };
  }

  return {
    tone: "adjusted",
    title: ta("adjustedByEvaluator"),
    note: evaluation.reviewerNote?.trim() ? evaluation.reviewerNote : undefined,
    result:
      evaluation.manualScore == null
        ? undefined
        : isNotApplicableAnswer(evaluation.response)
          ? ta("evaluatorScore", { score: evaluation.manualScore })
          : formatEvaluatorResult(ta, question, evaluation.manualScore),
  };
}

export function formatEvaluatorResult(ta: AssessmentTranslator, question: Question, score: number) {
  if (question.type === "boolean") {
    return ta("evaluatorResult", { result: score === 1 ? ta("correct") : ta("incorrect") });
  }
  if (question.type === "likert") {
    const pointCount = question.scalePointCount ?? 5;
    const ascendingScore =
      question.scaleHighPointIsMaximum ?? true ? score : 1 - score;
    const point = Math.round(1 + ascendingScore * (pointCount - 1));
    const endpointLabel =
      point === 1
        ? question.scaleMinLabel
        : point === pointCount
          ? question.scaleMaxLabel
          : undefined;
    return ta("evaluatorPoint", { point, endpoint: endpointLabel?.trim() ? `: ${endpointLabel}` : "" });
  }
  if (question.type === "multiple_choice") {
    const choice = question.choices?.find(
      (candidate) => Math.abs(candidate.score - score) <= 1e-9
    );
    return choice
      ? ta("evaluatorResult", { result: choice.label })
      : ta("evaluatorChoiceResult");
  }
  if (question.type === "multiple_selection") {
    return ta("evaluatorSelectionResult");
  }
  if (question.type === "numeric" || question.type === "percentage") {
    return ta("evaluatorNumberResult");
  }
  return ta("evaluatorScore", { score: score });
}
