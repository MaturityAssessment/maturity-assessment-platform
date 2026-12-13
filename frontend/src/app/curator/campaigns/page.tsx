"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import apiClient from "@/api/axios";
import type {
  CampaignSummary,
  MaturityModelSummary,
} from "@/api/types";
import { Modal, PageLoading, SideNavbar } from "@/components";
import { useAuth } from "@/context";
import { DashboardError } from "@/components/dashboard/DashboardStates";
import CampaignsPanel from "./CampaignsPanel";
import WorkspacePageTour from "@/components/guided-tour/WorkspacePageTour";

export default function CampaignsPage() {
  const t = useTranslations("campaigns");
  const common = useTranslations("common");
  const errorText = useTranslations("errors");
  const router = useRouter();
  const { isAuthenticated, user, isSigningOut } = useAuth();
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [models, setModels] = useState<MaturityModelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [campaignToDelete, setCampaignToDelete] =
    useState<CampaignSummary | null>(null);
  const [deletingCampaignId, setDeletingCampaignId] = useState<number | null>(
    null
  );
  const [deleteError, setDeleteError] = useState<RequestErrorKey | null>(null);

  const canManage = user?.role === "CURATOR" || user?.role === "ADMIN";

  const loadPage = useCallback(async () => {
    setLoading(true);
    try {
      const [campaignResponse, modelResponse] = await Promise.all([
        apiClient.get<CampaignSummary[]>("/api/v1/campaigns"),
        apiClient.get<MaturityModelSummary[]>("/api/v1/maturity-model"),
      ]);
      setCampaigns(campaignResponse.data);
      setModels(
        modelResponse.data
          .filter((model) => model.isActive)
          .sort((left, right) => left.name.localeCompare(right.name))
      );
      setError(null);
    } catch (loadError: any) {
      console.error("Failed to load campaigns:", loadError);
      setError(
        requestErrorKey(loadError, "campaignLoadList")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated === null || isSigningOut) return;
    if (!isAuthenticated || !canManage) {
      router.replace("/dashboard");
      return;
    }
    loadPage();
  }, [canManage, isAuthenticated, isSigningOut, loadPage, router]);

  const deleteCampaign = async () => {
    if (!campaignToDelete || deletingCampaignId !== null) return;

    try {
      setDeletingCampaignId(campaignToDelete.id);
      setDeleteError(null);
      await apiClient.delete(`/api/v1/campaigns/${campaignToDelete.id}`, { params: { revision: campaignToDelete.managementRevision } });
      setCampaigns((current) =>
        current.filter((campaign) => campaign.id !== campaignToDelete.id)
      );
      setCampaignToDelete(null);
    } catch (deletionError: any) {
      console.error("Failed to delete campaign:", deletionError);
      setDeleteError(
        requestErrorKey(deletionError, "campaignDelete")
      );
    } finally {
      setDeletingCampaignId(null);
    }
  };

  const closeDeleteModal = () => {
    if (deletingCampaignId !== null) return;
    setCampaignToDelete(null);
    setDeleteError(null);
  };

  return (
    <>
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            <WorkspacePageTour page="campaigns" empty={campaigns.length === 0} canStart={models.length > 0}
              ready={!loading && isAuthenticated !== null && !error} blocked={campaignToDelete !== null} />
            {loading || isAuthenticated === null ? (
              <PageLoading message={t("loadingList")} />
            ) : (
              <>
                <header data-help-tour="campaigns-overview" className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-portal-action">
                      {t("outreach")}
                    </p>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                      {t("title")}
                    </h1>
                    <p className="mt-2 text-sm text-slate-600 sm:text-base">
                      {t("description")}
                    </p>
                  </div>
                  <Link
                    data-help-tour="campaigns-create"
                    href="/curator/campaigns/new"
                    aria-disabled={models.length === 0}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-portal-action px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus:ring-2 focus:ring-portal-300 focus:ring-offset-2 aria-disabled:pointer-events-none aria-disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    {t("new")}
                  </Link>
                </header>

                {models.length === 0 && (
                  <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    {t("activateModel")}
                  </div>
                )}

                {error ? (
                  <DashboardError message={errorText(error)} onRetry={loadPage} />
                ) : (
                  <CampaignsPanel
                    campaigns={campaigns}
                    deletingCampaignId={deletingCampaignId}
                    onDelete={(campaign) => {
                      setDeleteError(null);
                      setCampaignToDelete(campaign);
                    }}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <Modal
        isOpen={campaignToDelete !== null}
        onClose={closeDeleteModal}
        title={t("delete")}
        maxWidth="md"
        closeButtonDisabled={deletingCampaignId !== null}
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={closeDeleteModal}
              disabled={deletingCampaignId !== null}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 disabled:opacity-50"
            >
              {common("actions.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void deleteCampaign()}
              disabled={deletingCampaignId !== null}
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:opacity-50"
            >
              {deletingCampaignId !== null ? common("actions.deleting") : t("delete")}
            </button>
          </div>
        }
      >
        <p className="text-slate-700">
          {t.rich("deleteConfirm", { name: chunks => <span className="font-semibold text-slate-900">{chunks}</span>, campaignName: campaignToDelete?.name ?? "" })}
        </p>
        <p className="mt-3 text-sm text-slate-500">
          {t("deleteHistory")}
        </p>
        {deleteError && (
          <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {errorText(deleteError)}
          </p>
        )}
      </Modal>
    </>
  );
}
