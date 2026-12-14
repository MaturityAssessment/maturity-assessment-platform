"use client";

import { useTranslations } from "next-intl";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SideNavbar } from "@/components";
import PageTour from "@/components/guided-tour/PageTour";
import { useAuth } from "@/context";
import {
  DashboardError,
  DashboardLoading,
} from "@/components/dashboard/DashboardStates";
import SubmissionStatusPopup, {
  SubmissionStatus,
} from "./components/SubmissionStatusPopup";
import DashboardAssistant from "./DashboardAssistant";
import useDashboardAssessments from "./hooks/useDashboardAssessments";
import useHomeWork from "./hooks/useHomeWork";
import HomeInvitations from "./components/HomeInvitations";
import HomeQuiet from "./components/HomeQuiet";
import HomeUpdates from "./components/HomeUpdates";
import HomeWorkCard from "./components/HomeWorkCard";
import HomeWorkList from "./components/HomeWorkList";
import type { HomeWorkView } from "./components/homeView";
import { getAssessmentName } from "./dashboardAssessments";
import { homeSource, nextStep, selectOngoingWork } from "./homeWork";
import {
  DASHBOARD_TOUR_KEY,
  DASHBOARD_ACTIVITY_TOUR_KEY,
  dashboardTourSteps,
  DASHBOARD_TOUR_VERSION,
} from "./dashboardTour";

/** Home lists this much ongoing work; the rest is one click away in My assessments. */
const HOME_WORK_LIMIT = 6;

type SubmissionNotice = {
  status: SubmissionStatus;
  assessmentId: string | null;
};

export default function Dashboard() {
  const t = useTranslations();
  const router = useRouter();
  const { user } = useAuth();
  const [submissionNotice, setSubmissionNotice] =
    useState<SubmissionNotice | null>(null);
  const [submissionStatusChecked, setSubmissionStatusChecked] = useState(false);
  const [invitationsReady, setInvitationsReady] = useState(false);
  const [invitationCount, setInvitationCount] = useState(0);
  const [campaignPanelOpen, setCampaignPanelOpen] = useState(false);
  const {
    assessments,
    modelDetails,
    loading,
    error,
    retry,
    refresh,
    refreshError,
  } = useDashboardAssessments();
  const ongoing = useMemo(() => selectOngoingWork(assessments, user?.id), [assessments, user?.id]);
  const shownWork = useMemo(() => ongoing.slice(0, HOME_WORK_LIMIT), [ongoing]);
  const work = useHomeWork(shownWork, user?.id);
  const views: HomeWorkView[] = shownWork.map(item => {
    const detail = work.details[item.assessment.id];
    return {
      item,
      name: getAssessmentName(item.assessment, modelDetails, t),
      model: item.assessment.maturityModelId != null ? modelDetails[item.assessment.maturityModelId] : undefined,
      detail,
      step: nextStep(item, detail),
      source: homeSource(item.assessment, user?.organizationId),
    };
  });
  const updateNames = views.length > 1 ? Object.fromEntries(views.map(view => [view.item.assessment.id, view.name])) : undefined;
  const onInvitationsReady = useCallback(() => setInvitationsReady(true), []);
  const introductionSeen = (user?.completedHelpTours?.[DASHBOARD_TOUR_KEY] ?? 0) >= DASHBOARD_TOUR_VERSION
    || (user?.dismissedHelpTourPrompts?.[DASHBOARD_TOUR_KEY] ?? 0) >= DASHBOARD_TOUR_VERSION;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const submitted = params.get("submitted");
    if (submitted === "completed" || submitted === "pending") {
      setSubmissionNotice({
        status: submitted,
        assessmentId: params.get("assessmentId"),
      });
      const url = new URL(window.location.href);
      url.searchParams.delete("submitted");
      url.searchParams.delete("assessmentId");
      router.replace(`/dashboard${url.search}${url.hash}`, { scroll: false });
    }
    setSubmissionStatusChecked(true);
  }, [router]);

  const dismissSubmissionNotice = useCallback(
    () => setSubmissionNotice(null),
    []
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
      <SideNavbar />

      <main className="relative min-w-0 flex-1">
        {submissionNotice && (
          <SubmissionStatusPopup
            status={submissionNotice.status}
            onDismiss={dismissSubmissionNotice}
            onViewResults={
              submissionNotice.status === "completed" &&
              submissionNotice.assessmentId
                ? () =>
                    router.push(
                      `/assessment?draftId=${submissionNotice.assessmentId}`
                    )
                : undefined
            }
          />
        )}

        <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <PageTour
            tourKey={views.length > 0 ? DASHBOARD_ACTIVITY_TOUR_KEY : DASHBOARD_TOUR_KEY}
            relatedTourKeys={views.length > 0 && !introductionSeen ? [DASHBOARD_TOUR_KEY] : []}
            version={DASHBOARD_TOUR_VERSION}
            steps={dashboardTourSteps(t, {
              ongoingCount: ongoing.length,
              includeNavigation: views.length === 0 || !introductionSeen,
            })}
            ready={submissionStatusChecked && !loading && !error && !work.loading && invitationsReady}
            blocked={submissionNotice !== null || campaignPanelOpen}
            title={t(views.length > 0 ? "tours.dashboardActivityInvitationTitle" : "tours.dashboardInvitationTitle")}
            description={t(views.length > 0 ? "tours.dashboardActivityInvitationDescription" : "tours.dashboardInvitationDescription")}
            acceptLabel={t("tours.dashboardAccept")}
            note={t("tours.disableRecommendationsNote")}
          />

          <header>
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-indigo-600">{t("navigation.home")}</p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{t("dashboard.home.title")}</h1>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">{t("dashboard.home.subtitle")}</p>
          </header>

          {/* Sized by the space beside the menu, which differs by role, rather than by the window. */}
          <div className="@container mt-7 space-y-4">
            {refreshError && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{refreshError}</p>}
            {/* Mounted while the list reloads, so an open campaign panel stays open after a decision. */}
            <HomeInvitations onChanged={refresh} onReady={onInvitationsReady} onCount={setInvitationCount} onPanel={setCampaignPanelOpen} />
            {loading ? (
              <DashboardLoading label={t("dashboard.home.loading")} />
            ) : error ? (
              <DashboardError message={error} onRetry={retry} />
            ) : views.length === 0 ? (
              <HomeQuiet invitations={invitationCount} />
            ) : (
              <div className="flex flex-col gap-6 @[60rem]:flex-row @[60rem]:items-start">
                <div className="min-w-0 flex-1">
                  {views.length === 1
                    ? <HomeWorkCard view={views[0]} loading={work.loading} />
                    : <HomeWorkList views={views} total={ongoing.length} loading={work.loading} />}
                </div>
                <aside className="w-full shrink-0 empty:hidden @[60rem]:w-80">
                  <HomeUpdates updates={work.updates} names={updateNames} userId={user?.id} />
                </aside>
              </div>
            )}
          </div>
        </div>

        <DashboardAssistant />
      </main>
    </div>
  );
}
