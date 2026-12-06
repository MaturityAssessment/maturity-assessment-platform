"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  ClipboardList,
  Clock3,
  MessageSquareWarning,
} from "lucide-react";
import type { DashboardAssessmentView } from "@/app/dashboard/types";
import { DomainIcon } from "@/components/visualization/DomainIcon";
import { Badge } from "@/components/ui/badge";

export function DashboardPanel({
  id,
  title,
  description,
  action,
  helpTourTarget,
  titleAs: Title = "h2",
  children,
}: {
  id?: string;
  title: string;
  description: string;
  action?: ReactNode;
  helpTourTarget?: string;
  /** h1 when the panel is the page itself. */
  titleAs?: "h1" | "h2";
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div
        data-help-tour={helpTourTarget}
        className="mb-5 flex flex-wrap items-start justify-between gap-4"
      >
        <div>
          <Title className={Title === "h1" ? "text-2xl font-bold tracking-tight text-slate-950" : "text-lg font-bold text-slate-950"}>{title}</Title>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function AssessmentIcon({
  iconKey,
  colorKey,
  domainName,
}: {
  iconKey?: string;
  colorKey?: string;
  domainName?: string;
} = {}) {
  if (domainName) {
    return (
      <DomainIcon
        iconKey={iconKey}
        colorKey={colorKey}
        name={domainName}
        size={20}
        className="!h-10 !w-10 !rounded-xl"
      />
    );
  }
  return (
    <span
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-portal-50 text-portal-action"
      aria-hidden="true"
    >
      <ClipboardList className="h-5 w-5" strokeWidth={1.9} />
    </span>
  );
}

export function StatusBadge({
  status,
}: {
  status: DashboardAssessmentView["status"];
}) {
  const t = useTranslations("common.status");
  if (status === "draft") {
    return <Badge color="blue">{t("inProgress")}</Badge>;
  }
  if (status === "pending-review") {
    return <Badge color="amber">{t("pendingReview")}</Badge>;
  }
  if (status === "changes-requested") {
    return <Badge color="orange">{t("changesRequested")}</Badge>;
  }
  return <Badge color="emerald">{t("completed")}</Badge>;
}

export function ProgressResult({
  assessment,
}: {
  assessment: DashboardAssessmentView;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("common.progress");
  const format = useFormatter();
  const progress = format.number(assessment.progress / 100, { style: "percent", maximumFractionDigits: 2 });
  if (assessment.status === "changes-requested") {
    return (
      <div className="flex min-w-32 items-center gap-2 text-sm font-medium text-orange-700">
        <MessageSquareWarning
          className="h-4 w-4 shrink-0"
          aria-hidden="true"
        />
        <span>{t("reviewFeedback")}</span>
      </div>
    );
  }

  if (assessment.status === "pending-review") {
    return (
      <div className="flex min-w-32 items-center gap-2 text-sm font-medium text-amber-700">
        <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t("awaitingEvaluation")}</span>
      </div>
    );
  }

  if (assessment.status === "completed") {
    return (
      <div className="flex min-w-32 items-center gap-2">
        <Award
          className="h-4 w-4 shrink-0 text-emerald-600"
          aria-hidden="true"
        />
        <span className="min-w-0">
          <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {t("finalMaturityLevel")}
          </span>
          <span className="block truncate text-sm font-semibold text-slate-800">
            {assessment.maturityLevel || t("notAvailable")}
          </span>
        </span>
      </div>
    );
  }

  return (
    <div
      className="flex min-w-32 items-center gap-3"
      aria-label={common("complete", { progress })}
    >
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-portal-action"
          style={{ width: `${assessment.progress}%` }}
        />
      </div>
      <span className="w-9 text-right text-xs font-medium text-slate-600">
        {progress}
      </span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  href,
  action,
}: {
  title: string;
  description: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
      <AssessmentIcon />
      <h3 className="mt-3 font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-lg text-sm text-slate-500">
        {description}
      </p>
      {href && action && (
        <Link
          href={href}
          className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-portal-action hover:text-portal-800"
        >
          {action}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
