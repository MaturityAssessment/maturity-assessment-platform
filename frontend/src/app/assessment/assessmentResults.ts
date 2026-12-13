import type {
  AssessmentResponse,
  DimensionResultResponse,
  MaturityModel,
  QuestionEvaluationResponse,
  Question,
} from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { getFieldName } from "./assessmentFlowUtils.ts";
import { getLevelNumber } from "../../lib/maturityFormat.ts";
import { isNotApplicableAnswer } from "../../lib/notApplicable.ts";
import type { AssessmentTranslator } from "./assessmentMessages";

export type AssessmentDimensionResultMetric = {
  dimensionId: string;
  name: string;
  score: number;
  normalizedScore: number | null;
  exactScore: string | null;
  maturityLevel: string;
  questionCount: number;
  differenceFromOverall: number | null;
};

export type AssessmentScoreDistributionItem = {
  lowerBound: number;
  upperBound: number;
  name: string;
  count: number;
  percentage: number;
};

export type AssessmentAdjustmentMetric = {
  dimensionId: string;
  name: string;
  initialAverage: number;
  finalAverage: number;
  delta: number;
  itemCount: number;
  raisedCount: number;
  loweredCount: number;
};

export type AssessmentEvaluatorNote = {
  responseKey: string;
  dimensionName: string;
  moduleName: string;
  practiceName: string;
  questionText: string;
  status: QuestionEvaluationResponse["validationStatus"];
  note: string;
};

export type AssessmentResultMetrics = {
  overallScore: number | null;
  finalLevelNumber: number | null;
  dimensions: AssessmentDimensionResultMetric[];
  lowestDimensions: AssessmentDimensionResultMetric[];
  scoreDistribution: AssessmentScoreDistributionItem[];
  scoredQuestionCount: number;
  dominantBucket: AssessmentScoreDistributionItem | null;
  adjustments: AssessmentAdjustmentMetric[];
  adjustedItemCount: number;
  raisedItemCount: number;
  loweredItemCount: number;
  unchangedAdjustedItemCount: number;
  totalAdjustmentDelta: number;
  evaluatorNotes: AssessmentEvaluatorNote[];
};

type QuestionLocation = {
  dimensionId: string;
  dimensionName: string;
  moduleName: string;
  practiceName: string;
  questionText: string;
  question: Question;
  order: number;
};

export function buildAssessmentResultMetrics(
  assessment: AssessmentResponse,
  model: MaturityModel,
  practiceSteps: AssessmentPracticeStep[],
  ta?: AssessmentTranslator
): AssessmentResultMetrics {
  const scaleLevels = [...(model.levels || [])].sort(
    (left, right) => left.number - right.number
  );
  const scaleMax = Math.max(
    1,
    scaleLevels.at(-1)?.number ?? model.levels?.length ?? 5
  );
  const overallScore = assessment.scoreState === "withheld" ? null : finiteNumber(assessment.overallAverage);
  const finalLevelNumber = overallScore == null ? null :
    finiteNumber(assessment.overallMaturityLevelNumber) ?? getLevelNumber(assessment.overallMaturityLevel, scaleLevels);
  const locations = buildQuestionLocations(practiceSteps);
  const evaluations = Object.values(assessment.questionEvaluations || {});

  const dimensions = orderDimensionResults(
    assessment.dimensionResults || [],
    model
  ).flatMap((result) => {
    const snapshot = assessment.elementResults?.find(element =>
      element.elementType === "dimension" && element.dimensionId === result.dimensionId);
    const score = finiteNumber(result.averageScore);
    if (score == null || (result.scoreState && !["computed", "flagForReview"].includes(result.scoreState))
      || (snapshot && !["computed", "flagForReview"].includes(snapshot.state))) return [];
    const normalizedScore = validNormalizedScore(snapshot?.normalizedScore)
      ?? validNormalizedScore(result.normalizedScore)
      ?? validNormalizedScore(result.percentageScore == null ? null : result.percentageScore / 100);
    return [
      {
        dimensionId: result.dimensionId,
        name: result.dimensionName,
        score,
        normalizedScore,
        exactScore: parseExactNormalizedScore(snapshot?.exactScore) ? snapshot?.exactScore ?? null : null,
        maturityLevel: result.maturityLevel ?? "",
        questionCount: result.totalQuestions,
        differenceFromOverall: overallScore == null ? null : score - overallScore,
      },
    ];
  });
  const lowestDimensions = dimensions.reduce<AssessmentDimensionResultMetric[]>((lowest, dimension) => {
    if (!lowest.length) return [dimension];
    const comparison = compareDimensionScores(dimension, lowest[0]);
    return comparison < 0 ? [dimension] : comparison === 0 ? [...lowest, dimension] : lowest;
  }, []);

  // Snapshots define participation, including hidden defaults and legitimate zeros.
  // Legacy assessments without snapshots use type-aware review-score units.
  const questionSnapshots = assessment.elementResults?.filter(item => item.elementType === "question");
  const scoreBucketIndices = questionSnapshots != null
    ? questionSnapshots.flatMap(item => item.state === "computed" || item.state === "flagForReview"
      ? (() => { const bucket = normalizedScoreBucket(item.normalizedScore, item.exactScore); return bucket == null ? [] : [bucket]; })() : [])
    : evaluations.flatMap(evaluation => {
      const score = getNormalizedQuestionScore(evaluation, locations.get(evaluation.responseKey)?.question, scaleMax);
      const bucket = normalizedScoreBucket(score);
      return bucket == null ? [] : [bucket];
    });
  const scoredQuestionCount = scoreBucketIndices.length;
  const scoreDistribution = Array.from({ length: 5 }, (_, index) => {
    const lowerBound = index / 5;
    const upperBound = (index + 1) / 5;
    const count = scoreBucketIndices.filter(bucket => bucket === index).length;
    return {
      lowerBound, upperBound,
      name: `${index * 20}–${index < 4 ? "<" : ""}${(index + 1) * 20}%`,
      count,
      percentage: scoredQuestionCount > 0 ? (count / scoredQuestionCount) * 100 : 0,
    };
  });
  const dominantBucket = scoredQuestionCount > 0
    ? scoreDistribution.reduce((current, candidate) => candidate.count > current.count ? candidate : current)
    : null;

  const adjustmentGroups = new Map<
    string,
    {
      name: string;
      initialTotal: number;
      finalTotal: number;
      itemCount: number;
      raisedCount: number;
      loweredCount: number;
    }
  >();
  let adjustedItemCount = 0;
  let raisedItemCount = 0;
  let loweredItemCount = 0;
  let unchangedAdjustedItemCount = 0;
  let totalAdjustmentDelta = 0;

  evaluations.forEach((evaluation) => {
    if (evaluation.validationStatus !== "ADJUSTED") return;
    const question = locations.get(evaluation.responseKey)?.question;
    const initialScore = normalizeQuestionScore(evaluation.initialScore, question, evaluation.response, scaleMax);
    const finalScore = normalizeQuestionScore(evaluation.manualScore, question, evaluation.response, scaleMax);
    if (initialScore == null || finalScore == null) return;

    const location = locations.get(evaluation.responseKey);
    if (!location) return;
    const delta = finalScore - initialScore;
    const group = adjustmentGroups.get(location.dimensionId) || {
      name: location.dimensionName,
      initialTotal: 0,
      finalTotal: 0,
      itemCount: 0,
      raisedCount: 0,
      loweredCount: 0,
    };
    group.initialTotal += initialScore;
    group.finalTotal += finalScore;
    group.itemCount += 1;
    if (delta > 0) {
      group.raisedCount += 1;
      raisedItemCount += 1;
    } else if (delta < 0) {
      group.loweredCount += 1;
      loweredItemCount += 1;
    } else {
      unchangedAdjustedItemCount += 1;
    }
    adjustmentGroups.set(location.dimensionId, group);
    adjustedItemCount += 1;
    totalAdjustmentDelta += delta;
  });

  const dimensionOrder = new Map(
    model.dimensions.map((dimension, index) => [dimension.id || "", index])
  );
  const adjustments = Array.from(adjustmentGroups.entries())
    .map<AssessmentAdjustmentMetric>(([dimensionId, group]) => ({
      dimensionId,
      name: group.name,
      initialAverage: group.initialTotal / group.itemCount,
      finalAverage: group.finalTotal / group.itemCount,
      delta: (group.finalTotal - group.initialTotal) / group.itemCount,
      itemCount: group.itemCount,
      raisedCount: group.raisedCount,
      loweredCount: group.loweredCount,
    }))
    .sort(
      (left, right) =>
        (dimensionOrder.get(left.dimensionId) ?? Number.MAX_SAFE_INTEGER) -
        (dimensionOrder.get(right.dimensionId) ?? Number.MAX_SAFE_INTEGER)
    );

  const evaluatorNotes = evaluations
    .flatMap((evaluation) => {
      const note = evaluation.reviewerNote?.trim();
      const location = locations.get(evaluation.responseKey);
      if (!note || !location) return [];
      return [
        {
          responseKey: evaluation.responseKey,
          dimensionName: location.dimensionName,
          moduleName: location.moduleName,
          practiceName: location.practiceName,
          questionText: location.questionText,
          status: evaluation.validationStatus,
          note,
          order: location.order,
        },
      ];
    })
    .sort((left, right) => left.order - right.order)
    .map((item) => ({
      responseKey: item.responseKey,
      dimensionName: item.dimensionName,
      moduleName: item.moduleName,
      practiceName: item.practiceName,
      questionText: item.questionText,
      status: item.status,
      note: item.note,
    }));

  return {
    overallScore,
    finalLevelNumber,
    dimensions,
    lowestDimensions,
    scoreDistribution,
    scoredQuestionCount,
    dominantBucket,
    adjustments,
    adjustedItemCount,
    raisedItemCount,
    loweredItemCount,
    unchangedAdjustedItemCount,
    totalAdjustmentDelta,
    evaluatorNotes,
  };
}

export function getEffectiveQuestionScore(
  evaluation: QuestionEvaluationResponse,
  question?: Question
) {
  const manualApplies = evaluation.validationStatus === "ADJUSTED" ||
    (evaluation.validationStatus === "ACCEPTED" && question?.type === "open_answer" && !isNotApplicableAnswer(evaluation.response));
  return (manualApplies ? finiteNumber(evaluation.manualScore) : null) ?? finiteNumber(evaluation.initialScore);
}

function buildQuestionLocations(practiceSteps: AssessmentPracticeStep[]) {
  const locations = new Map<string, QuestionLocation>();
  let order = 0;
  practiceSteps.forEach((step) => {
    step.practice.questions.forEach((question) => {
      if (question.id == null) return;
      locations.set(getFieldName(step, question), {
        dimensionId: step.dimension.id || "",
        dimensionName: step.dimension.name,
        moduleName: step.module.name,
        practiceName: step.practice.name,
        questionText: question.text,
        question,
        order,
      });
      order += 1;
    });
  });
  return locations;
}

function orderDimensionResults(
  results: DimensionResultResponse[],
  model: MaturityModel
) {
  const resultById = new Map(
    results.map((result) => [result.dimensionId, result])
  );
  const ordered = model.dimensions.flatMap((dimension) => {
    const result = resultById.get(dimension.id || "");
    return result ? [result] : [];
  });
  const included = new Set(ordered.map((result) => result.dimensionId));
  return [
    ...ordered,
    ...results.filter((result) => !included.has(result.dimensionId)),
  ];
}

/** Review scores are normalized except manually scored open answers (1..N).
 * N/A always uses the authored normalized score, including on open answers. */
export function normalizeQuestionScore(value: number | null | undefined, question: Question | undefined, response: unknown, scaleMax: number) {
  const score = finiteNumber(value);
  if (score == null) return null;
  const notApplicable = typeof response === "object" && response !== null && "notApplicable" in response && response.notApplicable === true;
  if (question?.type === "open_answer" && !notApplicable) {
    return validNormalizedScore(scaleMax <= 1 ? score === 1 ? 0 : null : (score - 1) / (scaleMax - 1));
  }
  return validNormalizedScore(score);
}

export function getNormalizedQuestionScore(evaluation: QuestionEvaluationResponse, question: Question | undefined, scaleMax: number) {
  return normalizeQuestionScore(getEffectiveQuestionScore(evaluation, question), question, evaluation.response, scaleMax);
}

/** Exact snapshot ratios decide chart boundaries before binary64 projection. */
function normalizedScoreBucket(value: number | null | undefined, exactScore?: string | null) {
  const score = validNormalizedScore(value);
  if (score == null) return null;
  if (exactScore != null) {
    const parts = exactScore.match(/^([0-9]+)\/([1-9][0-9]*)$/);
    if (!parts) return null;
    const numerator = BigInt(parts[1]);
    const denominator = BigInt(parts[2]);
    if (numerator > denominator) return null;
    return Math.min(4, Number((BigInt(5) * numerator) / denominator));
  }
  return Math.min(4, Math.floor(score * 5));
}

function validNormalizedScore(value: number | null | undefined) {
  const score = finiteNumber(value);
  return score != null && score >= 0 && score <= 1 ? score : null;
}

/** Use exact snapshots before floating-point projections or legacy display scores. */
export function compareDimensionScores(left: AssessmentDimensionResultMetric, right: AssessmentDimensionResultMetric) {
  const a = parseExactNormalizedScore(left.exactScore);
  const b = parseExactNormalizedScore(right.exactScore);
  if (a && b) {
    const difference = a[0] * b[1] - b[0] * a[1];
    return difference < BigInt(0) ? -1 : difference > BigInt(0) ? 1 : 0;
  }
  return left.normalizedScore != null && right.normalizedScore != null
    ? left.normalizedScore - right.normalizedScore
    : left.score - right.score;
}

function parseExactNormalizedScore(value?: string | null): [bigint, bigint] | null {
  const parts = value?.match(/^([0-9]+)\/([1-9][0-9]*)$/);
  if (!parts) return null;
  const numerator = BigInt(parts[1]);
  const denominator = BigInt(parts[2]);
  return numerator <= denominator ? [numerator, denominator] : null;
}

function finiteNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
