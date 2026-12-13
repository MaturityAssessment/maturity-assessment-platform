"use client";

import { useTranslations } from "next-intl";
import { adminErrorKey } from "@/i18n/adminErrors";
import type { RequestErrorKey } from "@/i18n/requestError";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import apiClient from "@/api/axios";
import { Modal, PageLoading, SideNavbar } from "@/components";
import { useAuth } from "@/context";
import type { ModelDetails } from "../../dashboard/dashboardAssessments";
import AdminBreadcrumb from "@/components/admin/AdminBreadcrumb";
import AssessmentsPanel from "./AssessmentsPanel";

export default function AssessmentManagementPage() {
  const t = useTranslations();
  const router = useRouter();
  const { isAuthenticated, user, isSigningOut } = useAuth();
  const [assessments, setAssessments] = useState<AssessmentResponse[]>([]);
  const [models, setModels] = useState<ModelDetails>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [assessmentToDelete, setAssessmentToDelete] =
    useState<AssessmentResponse | null>(null);
  const [deletingAssessmentId, setDeletingAssessmentId] = useState<
    number | null
  >(null);

  const fetchAssessments = useCallback(async () => {
    try {
      setLoading(true);
      const [assessmentResponse, modelResponse] = await Promise.all([
        apiClient.get<AssessmentResponse[]>("/api/v1/assessments/all"),
        apiClient.get<MaturityModelSummary[]>("/api/v1/maturity-model"),
      ]);
      setAssessments(assessmentResponse.data);
      setModels(
        Object.fromEntries(modelResponse.data.map((model) => [model.id, model]))
      );
      setError(null);
    } catch (loadError: any) {
      console.error("Error fetching assessments:", loadError);
      setError(adminErrorKey(loadError, "loadAssessments"));
      if (loadError.response?.status === 403) router.replace("/dashboard");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (isSigningOut || isAuthenticated === null || (isAuthenticated && !user)) return;
    if (!isAuthenticated) {
      router.replace("/");
      return;
    }
    if (user?.role !== "ADMIN") {
      router.replace("/dashboard");
      return;
    }
    void fetchAssessments();
  }, [fetchAssessments, isAuthenticated, isSigningOut, router, user]);

  const handleDeleteAssessment = async () => {
    if (!assessmentToDelete || deletingAssessmentId !== null) return;

    try {
      setDeletingAssessmentId(assessmentToDelete.id);
      setError(null);
      await apiClient.delete(`/api/v1/assessments/${assessmentToDelete.id}`);
      setAssessments((current) =>
        current.filter((assessment) => assessment.id !== assessmentToDelete.id)
      );
      setAssessmentToDelete(null);
    } catch (deleteError: any) {
      console.error("Error deleting assessment:", deleteError);
      setError(adminErrorKey(deleteError, "deleteAssessment"));
    } finally {
      setDeletingAssessmentId(null);
    }
  };

  const closeDeleteModal = () => {
    if (deletingAssessmentId !== null) return;
    setAssessmentToDelete(null);
  };

  if (
    isAuthenticated === null ||
    (isAuthenticated && !user) ||
    loading
  ) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1">
          <PageLoading message={t("admin.loadingAssessments")} />
        </main>
      </div>
    );
  }

  if (!isAuthenticated || user?.role !== "ADMIN") {
    return <PageLoading message={t("auth.home.redirecting")} />;
  }

  return (
    <>
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            <header className="mb-8">
              <AdminBreadcrumb current={t("admin.assessmentsTitle")} />
              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                {t("admin.assessmentsTitle")}
              </h1>
              <p className="mt-2 text-sm text-slate-600 sm:text-base">
                {t("admin.assessmentsPageDescription")}
              </p>
            </header>

            {error && !assessmentToDelete && (
              <div
                role="alert"
                className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {t(`errors.${error}`)}
              </div>
            )}

            <AssessmentsPanel
              assessments={assessments}
              models={models}
              deletingAssessmentId={deletingAssessmentId}
              onOpen={(assessmentId) =>
                router.push(`/assessment?draftId=${assessmentId}`)
              }
              onReview={(assessmentId) =>
                router.push(`/assessment?draftId=${assessmentId}&tab=evaluation`)
              }
              onDelete={(assessment) => { setError(null); setAssessmentToDelete(assessment); }}
            />
          </div>
        </main>
      </div>

      <Modal
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        isOpen={assessmentToDelete !== null}
        onClose={closeDeleteModal}
        title={t("admin.deleteAssessment")}
        maxWidth="md"
        closeButtonDisabled={deletingAssessmentId !== null}
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={closeDeleteModal}
              disabled={deletingAssessmentId !== null}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 disabled:opacity-50"
            >
              {t("common.actions.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteAssessment()}
              disabled={deletingAssessmentId !== null}
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:cursor-wait disabled:opacity-60"
            >
              {deletingAssessmentId !== null
                ? t("common.actions.deleting")
                : t("admin.deleteAssessment")}
            </button>
          </div>
        }
      >
        {error && <p role="alert" className="mb-4 text-sm text-red-700">{t(`errors.${error}`)}</p>}
        <p className="text-sm leading-6 text-slate-600">
          {t("admin.deleteAssessmentConfirm", { id: assessmentToDelete?.id ?? "" })}
        </p>
        {assessmentToDelete?.campaignId != null && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {t("admin.campaignDeleteWarning")}
          </p>
        )}
      </Modal>
    </>
  );
}
