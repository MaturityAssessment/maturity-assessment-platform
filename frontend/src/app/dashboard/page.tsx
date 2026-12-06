"use client";

import { useTranslations } from "next-intl";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SideNavbar } from "@/components";
import GuidedTour from "@/components/guided-tour/GuidedTour";
import TourInvitation from "@/components/guided-tour/TourInvitation";
import { useAuth } from "@/context";
import { Plus } from "lucide-react";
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
import HomeActivity from "./components/HomeActivity";
import HomeInvitations from "./components/HomeInvitations";
import HomeNoWork from "./components/HomeNoWork";
import HomeSingleWork from "./components/HomeSingleWork";
import HomeWorkCards, { type HomeWorkView } from "./components/HomeWorkCards";
import NewAssessmentDialog from "./components/NewAssessmentDialog";
import { softButtonClass } from "./components/HomePrimitives";
import { getAssessmentName } from "./dashboardAssessments";
import { latestFinished, nextStep, selectOngoingWork, workHref } from "./homeWork";
import {
  DASHBOARD_TOUR_KEY,
  dashboardTourSteps,
  DASHBOARD_TOUR_VERSION,
  shouldOfferDashboardTour,
} from "./dashboardTour";

/** Home shows this many work cards; the rest are one click away in My assessments. */
const HOME_CARD_LIMIT = 6;

type SubmissionNotice = {
  status: SubmissionStatus;
  assessmentId: string | null;
};

export default function Dashboard() {
  const t = useTranslations();
  const router = useRouter();
  const { user, completeHelpTour, dismissHelpTourPrompt } = useAuth();
  const [submissionNotice, setSubmissionNotice] =
    useState<SubmissionNotice | null>(null);
  const [submissionStatusChecked, setSubmissionStatusChecked] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourInvitationOpen, setTourInvitationOpen] = useState(false);
  const tourInvitationOfferedRef = useRef(false);
  const [newAssessmentOpen, setNewAssessmentOpen] = useState(false);
  const {
    assessments,
    modelDetails,
    loading,
    error,
    retry,
    refreshError,
  } = useDashboardAssessments();
  const ongoing = useMemo(() => selectOngoingWork(assessments, user?.id), [assessments, user?.id]);
  const shownWork = useMemo(() => ongoing.slice(0, HOME_CARD_LIMIT), [ongoing]);
  const work = useHomeWork(shownWork, user?.id);
  const views: HomeWorkView[] = shownWork.map(item => {
    const detail = work.details[item.assessment.id];
    return {
      item,
      name: getAssessmentName(item.assessment, modelDetails, t),
      model: item.assessment.maturityModelId != null ? modelDetails[item.assessment.maturityModelId] : undefined,
      detail,
      step: nextStep(item, detail),
    };
  });
  const latest = useMemo(() => ongoing.length ? null : latestFinished(assessments, user?.id), [assessments, ongoing.length, user?.id]);
  const activityNames = views.length > 1 ? Object.fromEntries(views.map(view => [view.item.assessment.id, view.name])) : {};
  const openNewAssessment = useCallback(() => setNewAssessmentOpen(true), []);
  const closeNewAssessment = useCallback(() => setNewAssessmentOpen(false), []);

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

  const dashboardTourCompleted =
    (user?.completedHelpTours?.[DASHBOARD_TOUR_KEY] ?? 0) >=
    DASHBOARD_TOUR_VERSION;
  const dashboardTourPromptDismissed =
    (user?.dismissedHelpTourPrompts?.[DASHBOARD_TOUR_KEY] ?? 0) >=
    DASHBOARD_TOUR_VERSION;

  useEffect(() => {
    if (!submissionStatusChecked || !user) return;

    const shouldOffer = shouldOfferDashboardTour({
      enabled: user.helpBalloonsEnabled !== false,
      completed: dashboardTourCompleted,
      dismissed: dashboardTourPromptDismissed,
      loading,
      error,
      submissionNoticeOpen: submissionNotice !== null,
      alreadyOffered: tourInvitationOfferedRef.current,
    });

    if (shouldOffer) {
      tourInvitationOfferedRef.current = true;
      setTourInvitationOpen(true);
    }
  }, [
    dashboardTourCompleted,
    dashboardTourPromptDismissed,
    error,
    loading,
    submissionNotice,
    submissionStatusChecked,
    user,
  ]);

  const dismissSubmissionNotice = useCallback(
    () => setSubmissionNotice(null),
    []
  );
  const startDashboardTour = useCallback(() => {
    tourInvitationOfferedRef.current = true;
    setTourInvitationOpen(false);
    setTourOpen(true);
  }, []);
  const dismissDashboardTourInvitation = useCallback(() => {
    tourInvitationOfferedRef.current = true;
    setTourInvitationOpen(false);
    void dismissHelpTourPrompt(
      DASHBOARD_TOUR_KEY,
      DASHBOARD_TOUR_VERSION
    ).catch((dismissalError) => {
      console.error(
        "Failed to save dashboard tour invitation preference:",
        dismissalError
      );
    });
  }, [dismissHelpTourPrompt]);
  const exitDashboardTour = useCallback(() => {
    setTourOpen(false);
    void completeHelpTour(
      DASHBOARD_TOUR_KEY,
      DASHBOARD_TOUR_VERSION
    ).catch((completionError) => {
      console.error("Failed to save dashboard tour progress:", completionError);
    });
  }, [completeHelpTour]);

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

        <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          {tourInvitationOpen && (
            <TourInvitation
              title={t("tours.dashboardInvitationTitle")}
              description={t("tours.dashboardInvitationDescription")}
              acceptLabel={t("tours.dashboardAccept")}
              dismissLabel={t("tours.dismiss")}
              onAccept={startDashboardTour}
              onDismiss={dismissDashboardTourInvitation}
              className="mb-6"
            />
          )}

          {refreshError && <p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{refreshError}</p>}
          {loading ? (
            <DashboardLoading />
          ) : error ? (
            <DashboardError message={error} onRetry={retry} />
          ) : (
            <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
              <div className="min-w-0 flex-1">
                {views.length === 0 ? (
                  <HomeNoWork
                    latest={latest ? { name: getAssessmentName(latest, modelDetails, t), evaluatedAt: latest.updatedAt ?? latest.createdAt, href: workHref(latest, "results") } : null}
                    onNewAssessment={openNewAssessment}
                  />
                ) : views.length === 1 ? (
                  <HomeSingleWork view={views[0]} userId={user?.id} detailsLoading={work.loading} />
                ) : (
                  <HomeWorkCards views={views} total={ongoing.length} onNewAssessment={openNewAssessment} detailsLoading={work.loading} />
                )}
              </div>
              <aside className="w-full shrink-0 space-y-4 empty:hidden xl:w-80">
                {views.length === 1 && (
                  <button type="button" data-help-tour="dashboard-start-assessment" onClick={openNewAssessment} className={`${softButtonClass} min-h-11 w-full`}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t("dashboard.home.newAssessment")}
                  </button>
                )}
                <HomeInvitations onChanged={retry} />
                {views.length > 0 && <HomeActivity activity={work.activity} names={activityNames} />}
              </aside>
            </div>
          )}
        </div>

        <DashboardAssistant />
      </main>

      <NewAssessmentDialog
        open={newAssessmentOpen}
        onClose={closeNewAssessment}
        models={Object.values(modelDetails)}
        administrator={user?.organizationAdministrator === true}
        organizationName={user?.organizationName}
      />

      <GuidedTour
        open={tourOpen}
        steps={dashboardTourSteps(t)}
        onExit={exitDashboardTour}
        label={t("tours.dashboardLabel")}
      />
    </div>
  );
}
