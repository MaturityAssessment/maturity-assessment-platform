import type { useTranslations } from "next-intl";

import type { TourPlacement } from "@/components/guided-tour/guidedTourGeometry";

export const DASHBOARD_TOUR_KEY = "dashboard";
// First real work gets its own invitation, without repeating the introductory menu step.
export const DASHBOARD_ACTIVITY_TOUR_KEY = "dashboard-activity";
export const DASHBOARD_TOUR_VERSION = 1;

export interface DashboardTourStep {
  id: string;
  target: string;
  title: string;
  description: string;
  placement: TourPlacement;
}

export interface DashboardTourContext {
  ongoingCount?: number;
  hasResults?: boolean;
  includeNavigation?: boolean;
}

export function dashboardTourSteps(t: ReturnType<typeof useTranslations<never>>, {
  ongoingCount = 0, hasResults = false, includeNavigation = true,
}: DashboardTourContext = {}): DashboardTourStep[] {
  return [
    ...(includeNavigation ? [{
      id: "side-navigation",
      target: "dashboard-side-nav",
      title: t("tours.dashboardNavigationTitle"),
      description:
        t("tours.dashboardNavigationDescription"),
      placement: "right" as const,
    }] : []),
    ...(ongoingCount > 0 ? [{
      id: "ongoing-work",
      target: "dashboard-ongoing-work",
      title: t(ongoingCount === 1 ? "tours.dashboardNextTitle" : "tours.dashboardAssessmentsTitle"),
      description: t(ongoingCount === 1 ? "tours.dashboardNextDescription" : "tours.dashboardAssessmentsDescription"),
      placement: "bottom" as const,
    }] : []),
    {
      id: "start-assessment",
      target: "dashboard-start-assessment",
      title: t("tours.dashboardStartTitle"),
      description:
        t("tours.dashboardStartDescription"),
      placement: "bottom",
    },
    ...(hasResults && ongoingCount === 0 ? [{
      id: "latest-results", target: "dashboard-latest-results",
      title: t("tours.dashboardResultsTitle"), description: t("tours.dashboardResultsDescription"),
      placement: "bottom" as const,
    }] : []),
    {
      id: "invitations", target: "dashboard-invitations",
      title: t("tours.dashboardInvitationsTitle"), description: t("tours.dashboardInvitationsDescription"),
      placement: "left",
    },
    ...(ongoingCount > 0 ? [{
      id: "activity", target: "dashboard-activity",
      title: t("tours.dashboardActivityTitle"), description: t("tours.dashboardActivityDescription"),
      placement: "left" as const,
    }] : []),
    {
      id: "assistant",
      target: "dashboard-assistant",
      title: t("tours.dashboardAssistantTitle"),
      description:
        t("tours.dashboardAssistantDescription"),
      placement: "left",
    },
    {
      id: "more-tours",
      target: "guided-tour-launcher",
      title: t("tours.dashboardMoreToursTitle"),
      description: t("tours.dashboardMoreToursDescription"),
      placement: "right",
    },
  ] satisfies DashboardTourStep[];
}
