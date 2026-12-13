import type { useTranslations, useFormatter } from "next-intl";
export type DashboardTranslator = ReturnType<typeof useTranslations<never>>;
export type DashboardFormatter = ReturnType<typeof useFormatter>;

import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import type {
  DashboardAssessmentStatus,
  DashboardAssessmentView,
} from "./types";

export type ModelDetails = Record<number, MaturityModelSummary>;

export function getAssessmentTime(assessment: AssessmentResponse) {
  return new Date(assessment.updatedAt || assessment.createdAt).getTime();
}

export function sortAssessments(assessments: AssessmentResponse[]) {
  return [...assessments].sort(
    (a, b) => getAssessmentTime(b) - getAssessmentTime(a)
  );
}

/** Refresh draft permissions at campaign deadlines as well as evidence transitions. */
export function nextDashboardRefreshAt(assessments: AssessmentResponse[], now = Date.now()) {
  return assessments.flatMap(assessment => [
    assessment.currentEvidenceFreshness?.nextRefreshAt,
    assessment.status === "DRAFT" ? assessment.campaignEndsAt : undefined,
  ]).filter((value): value is string => typeof value === "string" && Date.parse(value) > now)
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
}

export function getAssessmentModel(
  assessment: AssessmentResponse,
  models: ModelDetails
) {
  return assessment.maturityModelId
    ? models[assessment.maturityModelId]
    : undefined;
}

export function getAssessmentName(
  assessment: AssessmentResponse,
  models: ModelDetails,
  t: DashboardTranslator
) {
  if (assessment.name?.trim()) return assessment.name;
  const model = getAssessmentModel(assessment, models);
  if (model) return model.name;
  if (assessment.domainName) return t("dashboard.domainAssessment", { domain: assessment.domainName });
  if (assessment.maturityModelId) {
    return t("dashboard.modelId", { id: assessment.maturityModelId });
  }
  return t("dashboard.assessmentFallback");
}

export function getAssessmentVersion(
  assessment: AssessmentResponse,
  models: ModelDetails
) {
  return (
    assessment.maturityModelVersion ??
    getAssessmentModel(assessment, models)?.version
  );
}

export function getAssessmentDomain(
  assessment: AssessmentResponse,
  models: ModelDetails,
  t: DashboardTranslator
) {
  return (
    assessment.domainName ??
    getAssessmentModel(assessment, models)?.domainName ??
    t("dashboard.generalDomain")
  );
}

export function getAssessmentProgress(
  assessment: AssessmentResponse,
  models: ModelDetails
) {
  if (assessment.status !== "DRAFT") return 100;

  const totalQuestions =
    getAssessmentModel(assessment, models)?.totalQuestions ?? 0;
  if (totalQuestions === 0) return 0;

  const responseFields = Object.values(
    assessment.questionEvaluations ?? {}
  ).filter((evaluation) => evaluation.response !== null && evaluation.response !== undefined);
  return Math.min(
    100,
    Math.round((responseFields.length / totalQuestions) * 100)
  );
}

export function getAssessmentScorePercentage(
  assessment: AssessmentResponse,
  models: ModelDetails
) {
  if (assessment.scoreState === "withheld") return null;
  if (assessment.overallNormalizedScore != null && Number.isFinite(assessment.overallNormalizedScore)) return Math.round(assessment.overallNormalizedScore * 100);
  if (assessment.overallPercentageScore != null && Number.isFinite(assessment.overallPercentageScore)) {
    return Math.round(assessment.overallPercentageScore);
  }

  const global = assessment.elementResults?.find(element => element.elementType === "global");
  return global?.normalizedScore != null && Number.isFinite(global.normalizedScore) ? Math.round(global.normalizedScore * 100) : null;
}

export function getAssessmentStatus(
  assessment: AssessmentResponse
): DashboardAssessmentStatus {
  if (assessment.status === "DRAFT") return "draft";
  if (assessment.status === "CHANGES_REQUESTED") return "changes-requested";
  if (assessment.status === "COMPLETED" || assessment.isCompleted) {
    return "completed";
  }
  return "pending-review";
}

export function canOpenAssessment(assessment: AssessmentResponse) {
  if (assessment.permissions) return true;
  const status = getAssessmentStatus(assessment);
  return (
    status === "draft" ||
    status === "changes-requested" ||
    status === "completed"
  );
}

export function formatRelativeDate(value: string, t: DashboardTranslator, format: DashboardFormatter, now = Date.now()) {
  const date = new Date(value);
  const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) return t("dashboard.recently");
  const elapsed = Math.max(0, now - timestamp);
  const minute = 60 * 1000, hour = 60 * minute, day = 24 * hour;
  if (elapsed < minute) return t("dashboard.justNow");
  if (elapsed < hour) return t("dashboard.minutesAgo", { count: Math.floor(elapsed / minute) });
  if (elapsed < day) return t("dashboard.hoursAgo", { count: Math.floor(elapsed / hour) });
  if (elapsed < 7 * day) return t("dashboard.daysAgo", { count: Math.floor(elapsed / day) });
  return format.dateTime(date, { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, month: "short", day: "numeric", year: date.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
}

export function buildAssessmentView(
  assessment: AssessmentResponse,
  models: ModelDetails,
  t: DashboardTranslator,
  format: DashboardFormatter,
  now = Date.now()
): DashboardAssessmentView {
  const status = getAssessmentStatus(assessment);
  return {
    assessment,
    id: assessment.id,
    name: getAssessmentName(assessment, models, t),
    domain: getAssessmentDomain(assessment, models, t),
    domainKey: `domain:${assessment.domainName ?? getAssessmentModel(assessment, models)?.domainName ?? ""}`,
    domainIconKey: getAssessmentModel(assessment, models)?.domainIconKey,
    domainColorKey: getAssessmentModel(assessment, models)?.domainColorKey,
    version: getAssessmentVersion(assessment, models),
    progress: getAssessmentProgress(assessment, models),
    scorePercentage: getAssessmentScorePercentage(assessment, models),
    maturityLevel: assessment.scoreState === "withheld" ? t("dashboard.withheld") : assessment.overallMaturityLevel ?? "",
    updatedAtTime: getAssessmentTime(assessment),
    updatedLabel: formatRelativeDate(
      assessment.updatedAt || assessment.createdAt,
      t, format, now
    ),
    status,
    isDraft: status === "draft",
    hasChangesRequested: status === "changes-requested",
    isCompleted: status === "completed",
    canOpen: canOpenAssessment(assessment),
  };
}

export function invitationStatusLabel(status: string | undefined, t: DashboardTranslator) {
  switch (status) {
    case "PENDING": return t("dashboard.invitationStatuses.PENDING");
    case "ACCEPTED": return t("dashboard.invitationStatuses.ACCEPTED");
    case "DECLINED": return t("dashboard.invitationStatuses.DECLINED");
    case "REVOKED": return t("dashboard.invitationStatuses.REVOKED");
    case "EXPIRED": return t("dashboard.invitationStatuses.EXPIRED");
    default: return t("dashboard.invitationUnknown");
  }
}
