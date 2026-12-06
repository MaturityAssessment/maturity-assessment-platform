"use client";

import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { MaturityModelSummary } from "@/api/types";
import { DomainIcon } from "@/components/visualization/DomainIcon";

export default function ModelRepositoryHeader({
  model,
  modelsHref = "/maturity-models",
  modelRootId,
  version,
  actions,
  footer,
}: {
  model: MaturityModelSummary;
  modelsHref?: string;
  modelRootId: number;
  version?: number;
  actions?: ReactNode;
  footer?: ReactNode;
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
        {version != null ? (
          <>
            <Link
              href={`${modelsHref}/${modelRootId}`}
              className="max-w-[22rem] truncate rounded px-1 py-0.5 transition hover:bg-portal-50 hover:text-portal-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
            >
              {model.name}
            </Link>
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span className="text-portal-action" aria-current="page">
              v{version}
            </span>
          </>
        ) : (
          <span
            className="truncate text-portal-action"
            aria-current="page"
            title={model.name}
          >
            {model.name}
          </span>
        )}
      </nav>

      <div className="flex min-w-0 flex-col gap-7 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-5">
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
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
              {model.name}
            </h1>
            <p className="mt-2.5 max-w-3xl text-sm leading-6 text-slate-600">
              {model.description?.trim() || t("models.noModelDescription")}
            </p>
          </div>
        </div>
        {actions && <div className="shrink-0 lg:pt-4">{actions}</div>}
      </div>

      {footer}
    </header>
  );
}
