"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import { Modal, SideNavbar } from "@/components";
import apiClient from "@/api/axios";
import type { ModelDetails } from "../dashboard/dashboardAssessments";
import {
  DashboardError,
  DashboardLoading,
} from "@/components/dashboard/DashboardStates";
import EvaluationQueuePanel from "./EvaluationQueuePanel";

export default function Evaluate() {
  const t = useTranslations("evaluation");
  const actions = useTranslations("common.actions");
  const errors = useTranslations("errors");
  const router = useRouter();
  const [assessments, setAssessments] = useState<AssessmentResponse[]>([]);
  const [models, setModels] = useState<ModelDetails>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [deleteError, setDeleteError] = useState<RequestErrorKey | null>(null);
  const [deletingAssessmentId, setDeletingAssessmentId] = useState<
    number | null
  >(null);
  const [assessmentToDelete, setAssessmentToDelete] = useState<number | null>(
    null
  );

  const fetchPendingAssessments = useCallback(async () => {
    try {
      setLoading(true);
      const [assessmentResponse, modelResponse] = await Promise.all([
        apiClient.get<AssessmentResponse[]>("/api/v1/assessments/pending"),
        apiClient.get<MaturityModelSummary[]>("/api/v1/maturity-model"),
      ]);
      setAssessments(assessmentResponse.data);
      setModels(
        Object.fromEntries(modelResponse.data.map((model) => [model.id, model]))
      );
      setError(null);
    } catch (loadError) {
      console.error("Error fetching pending assessments:", loadError);
      setError(requestErrorKey(loadError, "evaluationQueueLoad"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPendingAssessments();
  }, [fetchPendingAssessments]);

  const handleDeleteAssessment = async () => {
    if (!assessmentToDelete || deletingAssessmentId !== null) return;

    try {
      setDeletingAssessmentId(assessmentToDelete);
      setDeleteError(null);
      await apiClient.delete(`/api/v1/assessments/${assessmentToDelete}`);
      setAssessments((current) =>
        current.filter((assessment) => assessment.id !== assessmentToDelete)
      );
      setAssessmentToDelete(null);
    } catch (deleteFailure) {
      console.error("Error deleting assessment:", deleteFailure);
      setDeleteError(requestErrorKey(deleteFailure, "evaluationQueueDelete"));
    } finally {
      setDeletingAssessmentId(null);
    }
  };

  const closeDeleteModal = () => {
    if (deletingAssessmentId !== null) return;
    setAssessmentToDelete(null);
    setDeleteError(null);
  };

  return (
    <>
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />

        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            <header className="mb-8">
              <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-portal-action">
                {t("workspace")}
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                {t("title")}
              </h1>
              <p className="mt-2 text-sm text-slate-600 sm:text-base">
                {t("description")}
              </p>
            </header>

            {loading ? (
              <DashboardLoading label={t("loading")} />
            ) : error ? (
              <DashboardError
                message={errors(error)}
                onRetry={fetchPendingAssessments}
              />
            ) : (
              <EvaluationQueuePanel
                assessments={assessments}
                models={models}
                deletingAssessmentId={deletingAssessmentId}
                onReview={(assessmentId) =>
                  router.push(`/curator/assessment?draftId=${assessmentId}&mode=evaluation&tab=evaluation`)
                }
                onDelete={(assessmentId) => {
                  setDeleteError(null);
                  setAssessmentToDelete(assessmentId);
                }}
              />
            )}
          </div>
        </main>
      </div>

      <Modal
        isOpen={assessmentToDelete !== null}
        onClose={closeDeleteModal}
        title={t("deleteTitle")}
        maxWidth="md"
        closeButtonDisabled={deletingAssessmentId !== null}
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={closeDeleteModal}
              disabled={deletingAssessmentId !== null}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 disabled:opacity-50"
            >
              {actions("cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteAssessment()}
              disabled={deletingAssessmentId !== null}
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:opacity-50"
            >
              {actions(deletingAssessmentId !== null ? "deleting" : "delete")}
            </button>
          </div>
        }
      >
        <p className="text-slate-700">
          {t("deleteConfirmation")}
        </p>
        {deleteError && (
          <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {errors(deleteError)}
          </p>
        )}
      </Modal>
    </>
  );
}
