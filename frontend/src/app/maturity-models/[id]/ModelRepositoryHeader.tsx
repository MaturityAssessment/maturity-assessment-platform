"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MaturityModelSummary } from "@/api/types";
import { DomainIcon } from "@/components/visualization/DomainIcon";
import ModelParentBreadcrumb from "./ModelParentBreadcrumb";

/** Two lines of description, with Read more only when the text is longer. */
function ClampedDescription({ text }: { text: string }) {
  const t = useTranslations();
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || expanded) return;
    const measure = () => setClamped(node.scrollHeight > node.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <>
      <p
        ref={ref}
        className={`mt-3.5 max-w-3xl text-[15px] leading-6 text-slate-600 ${expanded ? "" : "line-clamp-3 sm:line-clamp-2"}`}
      >
        {text}
      </p>
      {(clamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          className="mt-1 rounded py-1 text-[13px] font-semibold text-portal-action transition hover:text-portal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 sm:py-0.5"
        >
          {expanded ? t("models.showLess") : t("models.readMore")}
        </button>
      )}
    </>
  );
}

export default function ModelRepositoryHeader({
  model,
  modelsHref = "/maturity-models",
  activeVersion,
  versionCount,
  lastUpdated,
  actions,
}: {
  model: MaturityModelSummary;
  modelsHref?: string;
  activeVersion?: number;
  versionCount: number;
  lastUpdated?: string;
  actions?: ReactNode;
}) {
  const t = useTranslations();
  const hasActiveVersion = activeVersion != null;
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1440px] px-4 pb-6 pt-4 sm:px-6 lg:px-10 lg:pt-6">
        <ModelParentBreadcrumb
          items={[{ label: t("models.title"), href: modelsHref }]}
        />

        <div className="mt-3 flex min-w-0 flex-col gap-5 sm:mt-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
          <div className="flex min-w-0 gap-4">
            <div className="hidden shrink-0 sm:block">
              <DomainIcon
                iconKey={model.domainIconKey}
                colorKey={model.domainColorKey}
                name={model.domainName}
                size={20}
                className="!h-11 !w-11 !rounded-xl"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-slate-500">
                {model.domainName ?? t("models.model")}
              </p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-[1.75rem] sm:leading-9">
                {model.name}
              </h1>
              <p className="mt-1.5 flex items-center gap-2 text-sm text-slate-600">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${hasActiveVersion ? "bg-emerald-500" : "bg-slate-300"}`}
                  aria-hidden="true"
                />
                <span>
                  <strong
                    className={`font-semibold ${hasActiveVersion ? "text-emerald-700" : "text-slate-700"}`}
                  >
                    {hasActiveVersion
                      ? t("models.activeVersionStatus", { version: activeVersion })
                      : t("models.noActiveVersion")}
                  </strong>
                  {" · "}
                  {t("models.versionCount", { count: versionCount })}
                  {lastUpdated && (
                    <span className="hidden sm:inline">
                      {" · "}
                      {t("models.lastUpdated", { date: lastUpdated })}
                    </span>
                  )}
                </span>
              </p>
              <ClampedDescription
                text={model.description?.trim() || t("models.noModelDescription")}
              />
            </div>
          </div>
          {actions && <div className="shrink-0 sm:pt-1">{actions}</div>}
        </div>
      </div>
    </header>
  );
}
