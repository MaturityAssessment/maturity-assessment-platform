"use client";

import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { useTranslations, useFormatter } from "next-intl";

import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import {
  ArrowRight,
  Download,
  Ellipsis,
  Pencil,
  Power,
  PowerOff,
  Trash2,
} from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import type { MaturityModel, MaturityModelSummary } from "@/api/types";
import {
  AlertNotification,
  Button,
  Modal,
  PageLoading,
  SideNavbar,
} from "@/components";
import ModelPageState from "../../ModelPageState";
import ModelStructureExplorer from "@/components/maturity-models/ModelStructureExplorer";
import { hasPortalRail } from "@/components/navigation/sidebarNavigation";
import { hasOrganizationDataAccess } from "@/lib/accountAccess";
import { useAuth } from "@/context";
import ModelVersionHeader from "../../ModelVersionHeader";
import ModelVersionOverview from "../../ModelVersionOverview";
import { useNavigationPortal } from "@/components/navigation/PortalProvider";
import { canManageLibrary, modelLibraryPaths } from "@/components/navigation/portalRoutes";
import DraftSelectionModal from "@/components/assessment/DraftSelectionModal";
import { selectModelIdentity } from "../../modelRepository";
import useModelAssessmentStart from "../../../useModelAssessmentStart";

type VersionTab = "overview" | "structure";
type ConfirmationAction = "activate" | "deactivate" | "delete" | null;

export default function MaturityModelVersionPage() {
  const t = useTranslations();
  const { portal } = useNavigationPortal();
  const modelsHref = modelLibraryPaths(portal.id).models;
  const { user } = useAuth();
  const canExport = hasOrganizationDataAccess(user);
  const canManage = canManageLibrary(user?.role, portal.id);
  const assessmentStart = useModelAssessmentStart();
  const format = useFormatter();
  const formatCreatedAt = (value?: string) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? format.dateTime(date, { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, day: "numeric", month: "short", year: "numeric" }) : t("models.unavailable");
  };
  const params = useParams<{ id: string; versionId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedRootId = params.id;
  const versionId = params.versionId;
  const activeTab: VersionTab =
    searchParams.get("tab") === "structure" ? "structure" : "overview";

  const [model, setModel] = useState<MaturityModel | null>(null);
  const [versions, setVersions] = useState<MaturityModelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<RequestErrorKey | null>(null);
  const [notification, setNotification] =
    useState<{ variant: "error" | "success"; title: "activatedTitle" | "activationFailedTitle" | "deactivatedTitle" | "deactivationFailedTitle" | "deleteFailedTitle" | "downloadFailedTitle"; messageKey?: "activatedDescription" | "deactivatedDescription"; errorKey?: RequestErrorKey } | null>(null);
  const [confirmationAction, setConfirmationAction] =
    useState<ConfirmationAction>(null);
  const [isLifecycleUpdating, setIsLifecycleUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const dismissNotification = useCallback(() => setNotification(null), []);

  const fetchVersion = useCallback(
    async (showLoading = true) => {
      if (!versionId) return;
      try {
        if (showLoading) setLoading(true);
        const [modelResponse, versionsResponse] = await Promise.all([
          apiClient.get<MaturityModel>(`/api/v1/maturity-model/${versionId}`),
          apiClient.get<MaturityModelSummary[]>(
            `/api/v1/maturity-model/${versionId}/versions`
          ),
        ]);
        setModel(modelResponse.data);
        setVersions(versionsResponse.data);
        setLoadError(null);
      } catch (error) {
        console.error("Error fetching maturity model version:", error);
        setLoadError(
          requestErrorKey(error, "versionLoadFailed")
        );
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [versionId]
  );

  useEffect(() => {
    void fetchVersion();
  }, [fetchVersion]);

  const modelRootId = model?.baseModelId ?? model?.id;
  const identity = useMemo(() => selectModelIdentity(versions), [versions]);
  const currentSummary = useMemo(
    () => versions.find((version) => String(version.id) === versionId),
    [versionId, versions]
  );
  const otherActiveVersion = useMemo(
    () => versions.find((version) => version.isActive && String(version.id) !== versionId),
    [versionId, versions]
  );
  const isLatest = useMemo(
    () => versions.every((version) => (version.version ?? 0) <= (model?.version ?? 0)),
    [model?.version, versions]
  );

  useEffect(() => {
    if (modelRootId != null && String(modelRootId) !== requestedRootId) {
      const tabSuffix = activeTab === "structure" ? "?tab=structure" : "";
      router.replace(
        `${modelsHref}/${modelRootId}/versions/${versionId}${tabSuffix}`
      );
    }
  }, [activeTab, modelRootId, requestedRootId, router, versionId, modelsHref]);

  const handleActivate = async () => {
    if (!canManage) return;
    try {
      setIsLifecycleUpdating(true);
      await apiClient.put(`/api/v1/maturity-model/${versionId}/activate`);
      setConfirmationAction(null);
      await fetchVersion(false);
      setNotification({
        variant: "success",
        title: "activatedTitle",
        messageKey: "activatedDescription",
      });
    } catch (error) {
      setConfirmationAction(null);
      setNotification({
        variant: "error",
        title: "activationFailedTitle",
        errorKey: requestErrorKey(error, "modelActivationFailed"),
      });
    } finally {
      setIsLifecycleUpdating(false);
    }
  };

  const handleDeactivate = async () => {
    if (!canManage) return;
    try {
      setIsLifecycleUpdating(true);
      await apiClient.put(`/api/v1/maturity-model/${versionId}/deactivate`);
      setConfirmationAction(null);
      await fetchVersion(false);
      setNotification({
        variant: "success",
        title: "deactivatedTitle",
        messageKey: "deactivatedDescription",
      });
    } catch (error) {
      setConfirmationAction(null);
      setNotification({
        variant: "error",
        title: "deactivationFailedTitle",
        errorKey: requestErrorKey(error, "modelDeactivationFailed"),
      });
    } finally {
      setIsLifecycleUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!canManage || modelRootId == null) return;
    try {
      setIsDeleting(true);
      await apiClient.delete(`/api/v1/maturity-model/${versionId}`);
      setConfirmationAction(null);
      router.push(
        versions.length > 1
          ? `${modelsHref}/${modelRootId}`
          : modelsHref
      );
    } catch (error) {
      setConfirmationAction(null);
      setNotification({
        variant: "error",
        title: "deleteFailedTitle",
        errorKey: requestErrorKey(error, "modelDeleteFailed"),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownload = async () => {
    try {
      setIsDownloading(true);
      const response = await apiClient.get(
        `/api/v1/maturity-model/${versionId}/export.xlsx`,
        { responseType: "blob" }
      );
      const disposition = response.headers["content-disposition"] as
        | string
        | undefined;
      let filename = `maturity-model-${versionId}.xlsx`;
      if (disposition) {
        const encodedNameMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
        const plainNameMatch = disposition.match(/filename="?([^";]+)"?/i);
        if (encodedNameMatch?.[1]) {
          filename = decodeURIComponent(encodedNameMatch[1]);
        } else if (plainNameMatch?.[1]) {
          filename = plainNameMatch[1];
        }
      }
      const url = window.URL.createObjectURL(
        new Blob([response.data], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      let errorKey = requestErrorKey(error, "modelDownloadFailed");
      const responseData = (error as { response?: { data?: unknown } })?.response?.data;
      if (responseData instanceof Blob) {
        try {
          // Blob requests may still return the stable JSON error contract.
          const parsed = JSON.parse(await responseData.text());
          errorKey = requestErrorKey({ response: { data: parsed } }, "modelDownloadFailed");
        } catch { /* Keep the operation fallback for non-JSON responses. */ }
      }
      setNotification({
        variant: "error",
        title: "downloadFailedTitle",
        errorKey,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const notificationPayload = useMemo(() => notification ? {
          variant: notification.variant,
          title: t(`models.${notification.title}`),
          message: notification.errorKey ? t(`errors.${notification.errorKey}`) : t(`models.${notification.messageKey!}`),
        } : null, [notification, t]);

  const confirmationIsDelete = confirmationAction === "delete";
  const confirmationIsActivate = confirmationAction === "activate";
  const createdAt = formatCreatedAt(currentSummary?.createdAt);

  return (
    <>
      <AlertNotification
        payload={
          notificationPayload ??
          (assessmentStart.error && assessmentStart.selection === null
            ? {
                variant: "error",
                title: t("models.startFailedTitle"),
                message: assessmentStart.error,
              }
            : null)
        }
        onDismiss={notificationPayload ? dismissNotification : assessmentStart.closeSelection}
      />
      <div className="relative isolate flex min-h-screen flex-col bg-slate-50 lg:flex-row before:pointer-events-none before:fixed before:inset-0 before:-z-10 before:bg-slate-50 before:content-[''] [&>aside]:fixed [&>aside]:inset-y-0 [&>aside]:left-0 [&>aside]:z-20">
        <SideNavbar />
        {/* The sidebar is fixed here, so the content clears its width: wider with the portal rail. */}
        <main className={`min-w-0 flex-1 ${hasPortalRail(user) ? "lg:ml-[19.5rem]" : "lg:ml-64"}`}>
          {loading ? (
            <PageLoading message={t("models.loadingVersion")} />
          ) : loadError ? (
            <ModelPageState
              modelsHref={modelsHref}
              title={t("models.versionLoadTitle")}
              message={t(`errors.${loadError}`)}
              onRetry={() => void fetchVersion()}
            />
          ) : !model || !identity || modelRootId == null ? (
            <ModelPageState
              modelsHref={modelsHref}
              title={t("models.versionNotFound")}
              message={t("models.versionNotFoundDescription")}
            />
          ) : (
            <>
              <ModelVersionHeader
                modelsHref={modelsHref}
                modelName={(currentSummary ?? identity).name}
                modelRootId={modelRootId}
                versionId={versionId}
                version={model.version}
                isActive={model.isActive}
                isLatest={isLatest}
                activeVersion={otherActiveVersion}
                activeTab={activeTab}
                actions={
                  <div className="flex flex-wrap items-center gap-2">
                    {canManage ? (
                      <>
                        {model.isActive ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setConfirmationAction("deactivate")}
                            disabled={isLifecycleUpdating}
                            className="border-amber-200 text-amber-800 hover:bg-amber-50 hover:text-amber-900"
                          >
                            <PowerOff aria-hidden="true" />
                            {t("models.deactivate")}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setConfirmationAction("activate")}
                            disabled={isLifecycleUpdating}
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                          >
                            <Power aria-hidden="true" />
                            {t("models.makeActive")}
                          </Button>
                        )}
                        <Button
                          type="button"
                          onClick={() => {
                            const returnHref = `${modelsHref}/${modelRootId}/versions/${versionId}${
                              activeTab === "structure" ? "?tab=structure" : ""
                            }`;
                            router.push(
                              `${modelsHref}/${versionId}/edit?returnTo=${encodeURIComponent(
                                returnHref
                              )}`
                            );
                          }}
                          className="bg-portal-action text-white hover:bg-portal-action-hover"
                        >
                          <Pencil aria-hidden="true" />
                          {t("models.newVersionFromThis")}
                        </Button>
                      </>
                    ) : portal.id !== "studio" && model.isActive && currentSummary ? (
                      <Button
                        type="button"
                        onClick={() => void assessmentStart.startAssessment(currentSummary)}
                        disabled={assessmentStart.checkingModelId !== null}
                        className="flex-1 bg-portal-action text-white hover:bg-portal-action-hover sm:flex-none"
                      >
                        {assessmentStart.checkingModelId === currentSummary.id
                          ? t("models.checkingDrafts")
                          : t("dashboard.startAssessment")}
                        <ArrowRight aria-hidden="true" />
                      </Button>
                    ) : null}
                    <Menu as="div" className="relative">
                      <MenuButton
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-portal-300"
                        aria-label={t("models.moreVersionActions")}
                      >
                        <Ellipsis className="h-4 w-4" aria-hidden="true" />
                      </MenuButton>
                      <MenuItems
                        anchor="bottom end"
                        transition
                        className="z-30 w-56 origin-top-right rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg outline-none transition duration-100 ease-out [--anchor-gap:0.5rem] data-[closed]:scale-95 data-[closed]:opacity-0"
                      >
                        <MenuItem>
                          <button
                            type="button"
                            onClick={() => void handleDownload()}
                            disabled={!canExport || isDownloading}
                            className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 data-[focus]:bg-slate-100 disabled:opacity-50"
                          >
                            <Download
                              className="h-4 w-4 text-slate-400 group-data-[focus]:text-portal-action"
                              aria-hidden="true"
                            />
                            {isDownloading
                              ? t("models.exporting")
                              : t("models.exportExcel")}
                          </button>
                        </MenuItem>
                        {canManage && (
                          <>
                            <div className="my-1 border-t border-slate-100" />
                            <MenuItem>
                              <button
                                type="button"
                                onClick={() => setConfirmationAction("delete")}
                                className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-rose-700 data-[focus]:bg-rose-50"
                              >
                                <Trash2
                                  className="h-4 w-4 text-rose-500"
                                  aria-hidden="true"
                                />
                                {t("models.deleteThisVersion")}
                              </button>
                            </MenuItem>
                          </>
                        )}
                      </MenuItems>
                    </Menu>
                  </div>
                }
              />

              <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
                {activeTab === "overview" ? (
                  <ModelVersionOverview
                    model={model}
                    creatorName={currentSummary?.creatorName}
                    createdAt={createdAt}
                  />
                ) : (
                  <ModelStructureExplorer key={model.id} model={model} />
                )}
              </div>
            </>
          )}
        </main>
      </div>

      <Modal
        isOpen={canManage && confirmationAction !== null}
        onClose={() => setConfirmationAction(null)}
        title={
          confirmationIsDelete
            ? t("models.deleteVersionTitle")
            : confirmationIsActivate
              ? t("models.makeActiveTitle", { version: model?.version ?? "?" })
              : t("models.deactivateVersionTitle")
        }
        maxWidth="md"
        closeButtonDisabled={isDeleting || isLifecycleUpdating}
        footer={
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmationAction(null)}
              disabled={isDeleting || isLifecycleUpdating}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              type="button"
              variant={confirmationIsDelete ? "destructive" : "default"}
              onClick={() =>
                confirmationIsDelete
                  ? void handleDelete()
                  : confirmationIsActivate
                    ? void handleActivate()
                    : void handleDeactivate()
              }
              disabled={isDeleting || isLifecycleUpdating}
              className={
                confirmationIsDelete
                  ? undefined
                  : confirmationIsActivate
                    ? "bg-portal-action text-white hover:bg-portal-action-hover"
                    : "bg-amber-600 text-white hover:bg-amber-700"
              }
            >
              {confirmationIsDelete ? (
                <Trash2 aria-hidden="true" />
              ) : confirmationIsActivate ? (
                <Power aria-hidden="true" />
              ) : (
                <PowerOff aria-hidden="true" />
              )}
              {confirmationIsDelete
                ? isDeleting
                  ? t("common.actions.deleting")
                  : t("models.deleteVersion")
                : confirmationIsActivate
                  ? isLifecycleUpdating
                    ? t("models.activating")
                    : t("models.makeVersionActive", { version: model?.version ?? "?" })
                  : isLifecycleUpdating
                    ? t("models.deactivating")
                    : t("models.deactivateVersion")}
            </Button>
          </div>
        }
      >
        {confirmationIsActivate ? (
          <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700 marker:text-slate-400">
            <li>
              {otherActiveVersion
                ? t("models.makeActiveReplaces", { version: model?.version ?? "?", current: otherActiveVersion.version ?? "?" })
                : t("models.makeActiveFirst", { version: model?.version ?? "?" })}
            </li>
            {otherActiveVersion && (
              <li>{t("models.makeActiveOldInactive", { current: otherActiveVersion.version ?? "?" })}</li>
            )}
            <li>{t("models.makeActiveKeepsStarted")}</li>
          </ul>
        ) : (
          <p className="text-sm leading-6 text-slate-700">
            {confirmationIsDelete
              ? t("models.deleteVersionDescription")
              : t("models.deactivateDescription")}
          </p>
        )}
      </Modal>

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
