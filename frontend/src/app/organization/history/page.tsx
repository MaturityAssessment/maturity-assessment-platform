"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { assessmentHref } from "@/app/assessment/sharedAssessments";
import AllAssessmentsPanel from "@/app/dashboard/components/AllAssessmentsPanel";
import useDashboardAssessments from "@/app/dashboard/hooks/useDashboardAssessments";
import { DashboardError } from "@/components/dashboard/DashboardStates";
import OrganizationShell from "../components/OrganizationShell";
import { organizationAssessmentHistory } from "../organizationView";

export default function OrganizationAssessmentHistoryPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { assessments, assessmentViews, loading, error, retry, refreshError } = useDashboardAssessments();
  const history = useMemo(() => {
    const ids = new Set(organizationAssessmentHistory(assessments, user?.organizationId).map(assessment => assessment.id));
    return assessmentViews.filter(view => ids.has(view.id));
  }, [assessments, assessmentViews, user?.organizationId]);

  return (
    <OrganizationShell tab="history" subtitle="Browse all assessments for your organization, including previous results and work in progress.">
      {refreshError && <p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{refreshError}</p>}
      {loading || !user ? (
        <div aria-busy="true" aria-label="Loading assessment history" className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : error ? (
        <DashboardError message={error} onRetry={retry} />
      ) : (
        <AllAssessmentsPanel scope="organization" assessments={history} onOpen={assessment => router.push(assessmentHref(assessment))} />
      )}
    </OrganizationShell>
  );
}
