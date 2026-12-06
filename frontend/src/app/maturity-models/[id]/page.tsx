"use client";

import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { useTranslations, useFormatter } from "next-intl";

import {
  Check,
  ChevronRight,
  GitBranch,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "@/api/axios";
import type { MaturityModelSummary } from "@/api/types";
import { useAuth } from "@/context";
import { PageLoading, SideNavbar } from "@/components";
import ModelPageState from "./ModelPageState";
import ModelRepositoryHeader from "./ModelRepositoryHeader";
import ModelSettingsAction from "./ModelSettingsAction";
import { useNavigationPortal } from "@/components/navigation/PortalProvider";
import { canManageLibrary, modelLibraryPaths } from "@/components/navigation/portalRoutes";
import { selectModelIdentity } from "./modelRepository";

export default function MaturityModelPage() {
  const t = useTranslations();
  const { portal } = useNavigationPortal();
  const modelsHref = modelLibraryPaths(portal.id).models;
  const { user } = useAuth();
  const canManage = canManageLibrary(user?.role, portal.id);
  const format = useFormatter();
  const formatCreatedAt = (value?: string) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? format.dateTime(date, { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, day: "numeric", month: "short", year: "numeric" }) : t("models.unavailable");
  };
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const requestedId = params.id;
  const [versions, setVersions] = useState<MaturityModelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<RequestErrorKey | null>(null);

  const fetchVersions = useCallback(async () => {
    if (!requestedId) return;
    try {
      setLoading(true);
      const response = await apiClient.get<MaturityModelSummary[]>(
        "/api/v1/maturity-model"
      );
      const requestedNumericId = Number(requestedId);
      const requestedVersion = response.data.find(
        (version) => version.id === requestedNumericId
      );
      const lineageRootId =
        requestedVersion?.baseModelId ??
        requestedVersion?.id ??
        requestedNumericId;
      setVersions(
        response.data.filter(
          (version) => (version.baseModelId ?? version.id) === lineageRootId
        )
      );
      setLoadError(null);
    } catch (error) {
      console.error("Error fetching maturity model versions:", error);
      setLoadError(
        requestErrorKey(error, "modelLoadFailed")
      );
    } finally {
      setLoading(false);
    }
  }, [requestedId]);

  useEffect(() => {
    void fetchVersions();
  }, [fetchVersions]);

  const modelRootId = useMemo(() => {
    const firstVersion = versions[0];
    return firstVersion?.baseModelId ?? firstVersion?.id;
  }, [versions]);
  const identity = useMemo(() => selectModelIdentity(versions), [versions]);
  const orderedVersions = useMemo(
    () =>
      [...versions].sort(
        (left, right) => (right.version ?? 0) - (left.version ?? 0)
      ),
    [versions]
  );

  useEffect(() => {
    if (modelRootId != null && String(modelRootId) !== requestedId) {
      router.replace(`${modelsHref}/${modelRootId}`);
    }
  }, [modelRootId, requestedId, router, modelsHref]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
      <SideNavbar />
      <main className="min-w-0 flex-1">
        {loading ? (
          <PageLoading message={t("models.loadingModel")} />
        ) : loadError ? (
          <ModelPageState
            title={t("models.modelLoadTitle")}
            message={t(`errors.${loadError}`)}
            onRetry={() => void fetchVersions()}
          />
        ) : !identity || modelRootId == null ? (
          <ModelPageState
            title={t("models.modelNotFound")}
            message={t("models.modelNotFoundDescription")}
          />
        ) : (
          <div className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6 lg:px-10 lg:py-9">
            <ModelRepositoryHeader
              model={identity}
              modelRootId={modelRootId}
              modelsHref={modelsHref}
              actions={canManage ? <ModelSettingsAction enabled={canManage} model={identity} onSaved={setVersions} /> : undefined}
            />

            <section
              aria-labelledby="model-versions-heading"
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <header className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <div className="flex items-center gap-2">
                    <GitBranch
                      className="h-4 w-4 text-portal-action"
                      aria-hidden="true"
                    />
                    <h2
                      id="model-versions-heading"
                      className="text-base font-bold text-slate-950"
                    >
                      {t("models.versions")}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                    {t("models.historyDescription")}
                  </p>
                </div>
                <span className="inline-flex w-fit items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600">
                  {t("models.versionCount", { count: orderedVersions.length })}
                </span>
              </header>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] table-fixed border-collapse">
                  <thead className="bg-slate-50/80">
                    <tr className="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th scope="col" className="w-72 px-4 py-2.5 sm:px-5">
                        {t("models.versionLabel")}
                      </th>
                      <th scope="col" className="w-36 px-3 py-2.5">
                        {t("common.statusLabel")}
                      </th>
                      <th scope="col" className="w-20 px-3 py-2.5 text-right">
                        {t("models.levels")}
                      </th>
                      <th scope="col" className="w-24 px-3 py-2.5 text-right">
                        {t("models.dimensions")}
                      </th>
                      <th scope="col" className="w-20 px-3 py-2.5 text-right">
                        {t("models.modules")}
                      </th>
                      <th scope="col" className="w-24 px-3 py-2.5 text-right">
                        {t("models.questions")}
                      </th>
                      <th scope="col" className="w-36 px-3 py-2.5">
                        {t("models.created")}
                      </th>
                      <th scope="col" className="w-12 px-4 py-2.5">
                        <span className="sr-only">{t("models.openVersion")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orderedVersions.map((version, versionIndex) => {
                      const isLatest = versionIndex === 0;
                      const href = `${modelsHref}/${modelRootId}/versions/${version.id}`;
                      return (
                        <tr
                          key={version.id}
                          className="group relative transition-colors hover:bg-portal-50/40"
                        >
                          <td className="px-4 py-2.5 sm:px-5">
                            <Link
                              href={href}
                              className="flex min-w-0 items-center gap-2.5 rounded-sm outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-portal-400"
                              aria-label={t("models.openVersionLabel", { version: version.version ?? "?" })}
                            >
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-[11px] font-bold tabular-nums text-slate-600 shadow-sm group-hover:border-portal-200 group-hover:text-portal-700">
                                v{version.version ?? "?"}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold text-slate-900 group-hover:text-portal-700">
                                  {t("models.version", { version: version.version ?? "?" })}
                                </span>
                                <span
                                  className="block truncate text-xs text-slate-500"
                                  title={version.description?.trim() || undefined}
                                >
                                  {version.description?.trim() ||
                                    t("models.noDescription")}
                                </span>
                              </span>
                            </Link>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              {version.isActive ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/10">
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  {t("models.active")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                                  <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                                  {t("models.inactive")}
                                </span>
                              )}
                              {isLatest && (
                                <span className="rounded-md bg-portal-50 px-1.5 py-0.5 text-[11px] font-semibold text-portal-700 ring-1 ring-inset ring-portal-600/10">
                                  {t("models.latest")}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right text-xs font-medium tabular-nums text-slate-600">
                            {format.number(version.levelCount)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-xs font-medium tabular-nums text-slate-600">
                            {format.number(version.dimensionCount)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-xs font-medium tabular-nums text-slate-600">
                            {format.number(version.moduleCount)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-xs font-medium tabular-nums text-slate-600">
                            {format.number(version.totalQuestions)}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-500">
                            {formatCreatedAt(version.createdAt)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <ChevronRight
                              className="ml-auto h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-portal-action"
                              aria-hidden="true"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
