import type { useTranslations } from "next-intl";

import type { TourPlacement } from "@/components/guided-tour/guidedTourGeometry";

export const DASHBOARD_TOUR_KEY = "dashboard";
export const DASHBOARD_TOUR_VERSION = 1;

export interface DashboardTourStep {
  id: string;
  target: string;
  title: string;
  description: string;
  placement: TourPlacement;
}

export function dashboardTourSteps(t: ReturnType<typeof useTranslations<never>>) {
return [
  {
    id: "side-navigation",
    target: "dashboard-side-nav",
    title: t("tours.dashboardNavigationTitle"),
    description:
      t("tours.dashboardNavigationDescription"),
    placement: "right",
  },
  {
    id: "start-assessment",
    target: "dashboard-start-assessment",
    title: t("tours.dashboardStartTitle"),
    description:
      t("tours.dashboardStartDescription"),
    placement: "bottom",
  },
  {
    id: "all-assessments",
    target: "dashboard-all-assessments",
    title: t("tours.dashboardAssessmentsTitle"),
    description:
      t("tours.dashboardAssessmentsDescription"),
    placement: "top",
  },
  {
    id: "assistant",
    target: "dashboard-assistant",
    title: t("tours.dashboardAssistantTitle"),
    description:
      t("tours.dashboardAssistantDescription"),
    placement: "left",
  },
] as const satisfies readonly DashboardTourStep[];
}

export const DASHBOARD_TOUR_STEP_COUNT = 4;

export interface DashboardTourInvitationInput {
  enabled: boolean;
  completed: boolean;
  dismissed: boolean;
  loading: boolean;
  error?: string | null;
  submissionNoticeOpen: boolean;
  alreadyOffered: boolean;
}

export function shouldOfferDashboardTour({
  enabled,
  completed,
  dismissed,
  loading,
  error,
  submissionNoticeOpen,
  alreadyOffered,
}: DashboardTourInvitationInput) {
  return (
    enabled &&
    !completed &&
    !dismissed &&
    !loading &&
    !error &&
    !submissionNoticeOpen &&
    !alreadyOffered
  );
}

export interface DashboardTourProgress {
  current: number;
  total: number;
  isFirst: boolean;
  isLast: boolean;
}

export function getDashboardTourProgress(
  stepIndex: number
): DashboardTourProgress {
  const normalizedIndex = Number.isFinite(stepIndex)
    ? Math.trunc(stepIndex)
    : 0;
  const boundedIndex = Math.min(
    Math.max(normalizedIndex, 0),
    DASHBOARD_TOUR_STEP_COUNT - 1
  );

  return {
    current: boundedIndex + 1,
    total: DASHBOARD_TOUR_STEP_COUNT,
    isFirst: boundedIndex === 0,
    isLast: boundedIndex === DASHBOARD_TOUR_STEP_COUNT - 1,
  };
}
