"use client";

import { useTranslations } from "next-intl";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SideNavbar } from "@/components";
import GuidedTour from "@/components/guided-tour/GuidedTour";
import TourInvitation from "@/components/guided-tour/TourInvitation";
import { useAuth } from "@/context";
import DraftSelectionModal from "@/components/assessment/DraftSelectionModal";
import AllAssessmentsPanel from "./components/AllAssessmentsPanel";
import ContinueDraftsPanel from "./components/ContinueDraftsPanel";
import DashboardHeader from "./components/DashboardHeader";
import {
  DashboardError,
  DashboardLoading,
} from "@/components/dashboard/DashboardStates";
import DraftDeleteModal from "./components/DraftDeleteModal";
import SubmissionStatusPopup, {
  SubmissionStatus,
} from "./components/SubmissionStatusPopup";
import DashboardAssistant from "./DashboardAssistant";
import useDashboardAssessments from "./hooks/useDashboardAssessments";
import CampaignAssignments from "./components/CampaignAssignments";
import SharedAssessmentActions from "./components/SharedAssessmentActions";
import useDashboardDraftActions from "./hooks/useDashboardDraftActions";
import {
  DASHBOARD_TOUR_KEY,
  dashboardTourSteps,
  DASHBOARD_TOUR_VERSION,
  shouldOfferDashboardTour,
} from "./dashboardTour";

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
  const {
    modelDetails,
    assessmentViews,
    draftViews,
    draftAssessments,
    loading,
    error,
    retry,
    removeAssessment,
    refreshError,
  } = useDashboardAssessments();
  const draftActions = useDashboardDraftActions({
    drafts: draftAssessments,
    modelDetails,
    removeAssessment,
  });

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
  const firstName = user?.name?.trim().split(/\s+/)[0] || undefined;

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
          <DashboardHeader
            firstName={firstName}
            onStartTour={startDashboardTour}
            tourDisabled={!user || loading}
          />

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
            <div className="space-y-6">
              <CampaignAssignments onChanged={retry} />
              <SharedAssessmentActions administrator={user?.organizationAdministrator === true} models={Object.values(modelDetails)} onChanged={retry} />
              <ContinueDraftsPanel
                drafts={draftViews}
                onContinue={draftActions.openDraft}
              />
              <AllAssessmentsPanel
                assessments={assessmentViews}
                onOpen={draftActions.openAssessment}
                onDeleteDraft={draftActions.requestDraftDeletion}
              />
            </div>
          )}
        </div>

        <DashboardAssistant />
      </main>

      <DraftDeleteModal
        draft={draftActions.draftToDelete}
        modelDetails={modelDetails}
        deletingDraftId={draftActions.deletingDraftId}
        error={draftActions.draftDeleteError}
        onClose={draftActions.closeDraftDeletion}
        onConfirm={draftActions.deleteDraft}
      />

      <DraftSelectionModal
        isOpen={draftActions.draftSelection !== null}
        modelName={draftActions.draftSelectionModel?.name || t("models.model")}
        activeVersion={
          draftActions.draftSelectionModel?.isActive
            ? draftActions.draftSelectionModel.version
            : undefined
        }
        selection={draftActions.draftSelection}
        actionInProgress={draftActions.draftSelectionAction}
        error={draftActions.draftSelectionError}
        onClose={draftActions.closeDraftSelection}
        onContinueDraft={draftActions.continueSelectedDraft}
        onStartNew={draftActions.startNewFromSelection}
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
