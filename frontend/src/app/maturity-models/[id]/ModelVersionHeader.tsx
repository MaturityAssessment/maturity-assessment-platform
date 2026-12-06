"use client";

import { useTranslations } from "next-intl";
import {
  CalendarDays,
  ChevronRight,
  GitBranch,
  LayoutGrid,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { MaturityModelSummary } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { DomainIcon } from "@/components/visualization/DomainIcon";

type VersionTab = "overview" | "structure";

export default function ModelVersionHeader({
  model,
  modelsHref = "/maturity-models",
  modelRootId,
  versionId,
  version,
  isActive,
  createdAt,
  activeTab,
  actions,
}: {
  model: MaturityModelSummary;
  modelsHref?: string;
  modelRootId: number;
  versionId: string;
  version?: number;
  isActive: boolean;
  createdAt?: string | null;
  activeTab: VersionTab;
  actions: ReactNode;
}) {
  const t = useTranslations();
  return (
    <header className="mb-8">
      <nav
        aria-label={t("common.breadcrumb")}
        className="mb-6 flex min-w-0 items-center gap-2 text-xs font-medium text-slate-500"
      >
        <Link
          href={modelsHref}
          className="rounded px-1 py-0.5 transition hover:bg-portal-50 hover:text-portal-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
        >
          {t("models.title")}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <Link
          href={`${modelsHref}/${modelRootId}`}
          className="max-w-[22rem] truncate rounded px-1 py-0.5 transition hover:bg-portal-50 hover:text-portal-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
        >
          {model.name}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="text-portal-action" aria-current="page">
          {t("models.versionDetails")}
        </span>
      </nav>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-w-0 flex-col gap-6 px-5 py-6 sm:px-7 sm:py-7 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4 sm:gap-5">
            <DomainIcon
              iconKey={model.domainIconKey}
              colorKey={model.domainColorKey}
              name={model.domainName}
              size={22}
              className="!h-12 !w-12 !rounded-xl"
            />

            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                {model.domainName ?? t("models.model")}
              </p>

              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                  {model.name}
                </h1>
                <span className="inline-flex items-center rounded-md bg-portal-action px-2.5 py-1 text-xs font-bold tabular-nums text-white shadow-sm ring-1 ring-inset ring-portal-500">
                  v{version ?? "?"}
                </span>
                {isActive ? (
                  <Badge color="emerald" outlined className="gap-1 px-2 py-1 text-[11px] ring-emerald-600/10">
                    {t("models.active")}
                  </Badge>
                ) : (
                  <Badge color="slate" dot className="gap-1.5 px-2 py-1 text-[11px]">
                    {t("models.inactive")}
                  </Badge>
                )}
              </div>

              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                {model.description?.trim() || t("models.noModelDescription")}
              </p>

              {createdAt && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("models.createdAt", { date: createdAt })}
                </p>
              )}
            </div>
          </div>

          <div className="shrink-0 lg:pt-6">{actions}</div>
        </div>

        <nav
          aria-label={t("models.versionViews")}
          className="flex gap-1 border-t border-slate-200 bg-slate-50/60 px-3 sm:px-5"
        >
          <Link
            href={`${modelsHref}/${modelRootId}/versions/${versionId}`}
            aria-current={activeTab === "overview" ? "page" : undefined}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-3.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 ${
              activeTab === "overview"
                ? "border-portal-600 text-portal-700"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
            }`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            {t("models.overview")}
          </Link>
          <Link
            href={`${modelsHref}/${modelRootId}/versions/${versionId}?tab=structure`}
            aria-current={activeTab === "structure" ? "page" : undefined}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-3.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 ${
              activeTab === "structure"
                ? "border-portal-600 text-portal-700"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
            }`}
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            {t("models.structure")}
          </Link>
        </nav>
      </section>
    </header>
  );
}
