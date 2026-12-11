"use client";

import { useTranslations } from "next-intl";

import Link from "next/link";
import ModelLibraryTabs from "@/components/navigation/ModelLibraryTabs";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import DraftSelectionModal from "@/components/assessment/DraftSelectionModal";
import ModelCatalogActions from "./ModelCatalogActions";
import { ModelCatalogLoadError } from "@/components/maturity-models/ModelCatalogEmptyState";
import MaturityModelsPanel from "./MaturityModelsPanel";
import useModelAssessmentStart from "./useModelAssessmentStart";
import useMaturityModelCatalog from "./useMaturityModelCatalog";
import { AlertNotification, PageLoading, SideNavbar } from "@/components";
import WorkspacePageTour from "@/components/guided-tour/WorkspacePageTour";
import { modelLibraryPaths } from "@/components/navigation/portalRoutes";
import { useNavigationPortal } from "@/components/navigation/PortalProvider";

export default function MaturityModelsPage() {
  const t = useTranslations();
  const router = useRouter();
  const { portal } = useNavigationPortal();
  const paths = modelLibraryPaths(portal.id);
  const catalog = useMaturityModelCatalog(portal.id === "studio");
  const canCreateInView = catalog.canManage && portal.id === "studio";
  const assessmentStart = useModelAssessmentStart();
  const legacyQuery = useSearchParams();
  const openedLegacy = useRef(false);
  useEffect(() => {
    const id = Number(legacyQuery.get("assessmentModelId"));
    const model = catalog.modelGroups.flatMap(group => group.versions).find(item => item.id === id);
    if (!openedLegacy.current && model) { openedLegacy.current = true; void assessmentStart.startAssessment(model); }
  }, [legacyQuery,catalog.modelGroups,assessmentStart]);

  const handleModelClick = (modelId: number) => {
    router.push(`${paths.models}/${modelId}`);
  };

  return (
    <>
      <AlertNotification
        payload={
          catalog.notification ??
          (assessmentStart.error && assessmentStart.selection === null
            ? {
                variant: "error",
                title: t("models.startFailedTitle"),
                message: assessmentStart.error,
              }
            : null)
        }
        onDismiss={
          catalog.notification
            ? catalog.dismissNotification
            : assessmentStart.closeSelection
        }
      />
      <div className="flex min-h-screen flex-col bg-gray-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
        <SideNavbar />
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
            <WorkspacePageTour page="models" empty={catalog.modelGroups.length === 0}
              ready={!catalog.loading && !catalog.listLoadFailed} blocked={assessmentStart.selection !== null || assessmentStart.checkingModelId !== null} />
            {catalog.loading ? (
              <PageLoading message={t("models.loading")} />
            ) : (
              <>
                <header className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-portal-action">
                      {t("navigation.modelLibrary")}
                    </p>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                      {t("models.title")}
                    </h1>
                    <p className="mt-2 text-sm text-slate-600 sm:text-base">
                      {t("models.catalogDescription")}
                    </p>
                  </div>
                  {canCreateInView && (
                    <ModelCatalogActions
                      canCreate={catalog.canCreate}
                      onCreate={() => router.push(`${paths.models}/new`)}
                    />
                  )}
                </header>
                <ModelLibraryTabs current="/maturity-models" />

                {canCreateInView &&
                  !catalog.domainsLoadFailed &&
                  catalog.domains.length === 0 && (
                    <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                      <p className="font-medium">{t("models.createDomainTitle")}</p>
                      <p className="mt-1 text-sm text-amber-800">
                        {t("models.domainRequiredDescription")}{" "}
                        <Link
                          href={paths.domains}
                          className="font-medium underline underline-offset-2 hover:text-amber-950"
                        >
                          {t("models.domainManagement")}
                        </Link>
                      </p>
                    </div>
                  )}

                {catalog.listLoadFailed ? (
                  <ModelCatalogLoadError onRetry={catalog.fetchCatalog} />
                ) : (
                  <MaturityModelsPanel
                    groups={catalog.modelGroups}
                    domains={catalog.domains}
                    modelsHref={paths.models}
                    canCreate={canCreateInView && catalog.canCreate}
                    checkingModelId={assessmentStart.checkingModelId}
                    onOpen={handleModelClick}
                    onStart={assessmentStart.startAssessment}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <DraftSelectionModal
        isOpen={assessmentStart.selection !== null}
        modelName={assessmentStart.selectedModel?.name ?? t("models.model")}
        activeVersion={assessmentStart.selectedModel?.version}
        selection={assessmentStart.selection}
        actionInProgress={assessmentStart.actionInProgress}
        error={assessmentStart.error}
        onClose={assessmentStart.closeSelection}
        onContinueDraft={assessmentStart.continueDraft}
        canCreate={assessmentStart.canStart}
        onStartNew={assessmentStart.startNew}
      />
    </>
  );
}
