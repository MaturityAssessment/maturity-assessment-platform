"use client";

import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { SideNavbar } from "@/components";
import { useAuth } from "@/context";
import { DashboardError, DashboardLoading } from "@/components/dashboard/DashboardStates";
import AllAssessmentsPanel from "@/app/dashboard/components/AllAssessmentsPanel";
import { primaryButtonClass } from "@/app/dashboard/components/HomePrimitives";
import NewAssessmentDialog from "@/app/dashboard/components/NewAssessmentDialog";
import useDashboardAssessments from "@/app/dashboard/hooks/useDashboardAssessments";
import useDashboardDraftActions from "@/app/dashboard/hooks/useDashboardDraftActions";
import { isOwnWork } from "@/app/dashboard/homeWork";
import WorkspacePageTour from "@/components/guided-tour/WorkspacePageTour";

/** Every assessment the person takes part in, ongoing and finished: the table that used to sit on Home. */
export default function MyAssessmentsPage() {
  const t = useTranslations();
  const { user } = useAuth();
  const canStart = user?.organizationAdministrator === true && user.organizationAccess === "ACTIVE";
  const [newAssessmentOpen, setNewAssessmentOpen] = useState(false);
  const { modelDetails, assessmentViews, loading, error, retry, refreshError } = useDashboardAssessments();
  const draftActions = useDashboardDraftActions();
  const mine = useMemo(() => assessmentViews.filter(view => isOwnWork(view.assessment, user?.id)), [assessmentViews, user?.id]);
  const closeNewAssessment = useCallback(() => setNewAssessmentOpen(false), []);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
      <SideNavbar />
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          <WorkspacePageTour page="assessments" empty={mine.length === 0} ready={!loading && !error}
            canStart={canStart} blocked={newAssessmentOpen} />
          {refreshError && <p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{refreshError}</p>}
          {loading || !user ? (
            <DashboardLoading />
          ) : error ? (
            <DashboardError message={error} onRetry={retry} />
          ) : (
            <AllAssessmentsPanel
              assessments={mine}
              onOpen={draftActions.openAssessment}
              action={canStart ? (
                <button data-help-tour="assessments-start" type="button" onClick={() => setNewAssessmentOpen(true)} className={`${primaryButtonClass} shrink-0`}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("dashboard.home.newAssessment")}
                </button>
              ) : undefined}
            />
          )}
        </div>
      </main>

      {canStart && <NewAssessmentDialog
        open={newAssessmentOpen}
        onClose={closeNewAssessment}
        models={Object.values(modelDetails)}
        administrator={canStart}
        organizationName={user?.organizationName}
      />}
    </div>
  );
}
