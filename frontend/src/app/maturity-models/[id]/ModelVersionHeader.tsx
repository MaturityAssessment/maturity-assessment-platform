"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import ModelParentBreadcrumb from "./ModelParentBreadcrumb";

type VersionTab = "overview" | "structure";

function VersionStatusTag({ isActive }: { isActive: boolean }) {
  const t = useTranslations();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isActive
          ? "border-emerald-100 bg-emerald-50 text-emerald-700"
          : "border-slate-200 bg-slate-50 text-slate-600"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-slate-400"}`}
        aria-hidden="true"
      />
      {isActive ? t("models.active") : t("models.inactive")}
    </span>
  );
}

export default function ModelVersionHeader({
  modelName,
  modelsHref = "/maturity-models",
  modelRootId,
  versionId,
  version,
  isActive,
  isLatest,
  activeVersion,
  activeTab,
  actions,
}: {
  modelName: string;
  modelsHref?: string;
  modelRootId: number;
  versionId: string;
  version?: number;
  isActive: boolean;
  isLatest: boolean;
  /** The version new assessments use, when it is another version of this model. */
  activeVersion?: { id: number; version?: number };
  activeTab: VersionTab;
  actions: ReactNode;
}) {
  const t = useTranslations();
  const versionHref = `${modelsHref}/${modelRootId}/versions/${versionId}`;
  const tabClass = (tab: VersionTab) =>
    `flex-1 border-b-2 px-1 pb-2.5 pt-3 text-center text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-portal-300 sm:flex-none ${
      activeTab === tab
        ? "border-portal-600 font-semibold text-portal-700"
        : "border-transparent font-medium text-slate-500 hover:border-slate-300 hover:text-slate-800"
    }`;

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-10 lg:pt-6">
        <ModelParentBreadcrumb
          items={[
            { label: t("models.title"), href: modelsHref },
            { label: modelName, href: `${modelsHref}/${modelRootId}` },
          ]}
        />

        <div className="mt-3 flex min-w-0 flex-col gap-4 sm:mt-4 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-[1.75rem] sm:leading-9">
                {t("models.version", { version: version ?? "?" })}
              </h1>
              <VersionStatusTag isActive={isActive} />
            </div>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {isActive ? (
                t("models.usesThisVersion")
              ) : (
                <>
                  {isLatest && <>{t("models.latestNotInUse")} </>}
                  {activeVersion ? (
                    <>
                      {t("models.usesOtherVersion", { version: activeVersion.version ?? "?" })}{" "}
                      <Link
                        href={`${modelsHref}/${modelRootId}/versions/${activeVersion.id}`}
                        className="whitespace-nowrap rounded font-semibold text-portal-action transition hover:text-portal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"
                      >
                        {t("models.openVersionLabel", { version: activeVersion.version ?? "?" })}
                      </Link>
                    </>
                  ) : (
                    t("models.noVersionInUse")
                  )}
                </>
              )}
            </p>
          </div>
          <div className="shrink-0">{actions}</div>
        </div>

        <nav
          aria-label={t("models.versionViews")}
          className="-mb-px mt-3 flex gap-6 sm:mt-4"
        >
          <Link
            href={versionHref}
            aria-current={activeTab === "overview" ? "page" : undefined}
            className={tabClass("overview")}
          >
            {t("models.overview")}
          </Link>
          <Link
            href={`${versionHref}?tab=structure`}
            aria-current={activeTab === "structure" ? "page" : undefined}
            className={tabClass("structure")}
          >
            {t("models.structure")}
          </Link>
        </nav>
      </div>
    </header>
  );
}
