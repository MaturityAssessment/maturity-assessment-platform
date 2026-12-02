"use client";

import { useTranslations, useFormatter } from "next-intl";
import { ArrowRight } from "lucide-react";
import type { AssessmentResponse } from "@/api/types";
import type { DashboardAssessmentView } from "../types";
import {
  AssessmentIcon,
  DashboardPanel,
  EmptyState,
} from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";

export const QUICK_ACCESS_LIMIT = 4;

export default function ContinueDraftsPanel({
  drafts,
  onContinue,
}: {
  drafts: DashboardAssessmentView[];
  onContinue: (assessment: AssessmentResponse) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  return (
    <DashboardPanel
      title={t("dashboard.continueTitle")}
      description={t("dashboard.recentDrafts")}
      action={
        drafts.length > QUICK_ACCESS_LIMIT ? (
          <a
            href="#all-assessments"
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
          >
            {t("dashboard.viewDrafts")}
          </a>
        ) : undefined
      }
    >
      {drafts.length === 0 ? (
        <EmptyState
          title={t("dashboard.noDrafts")}
          description={t("dashboard.noDraftsDescription")}
          href="/assessment/setup"
          action={t("dashboard.startFirst")}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {drafts.slice(0, QUICK_ACCESS_LIMIT).map((assessment) => (
            <button
              key={assessment.id}
              type="button"
              onClick={() => onContinue(assessment.assessment)}
              className="group flex min-h-52 flex-col rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <div className="flex w-full items-start justify-between gap-3">
                <AssessmentIcon
                  iconKey={assessment.domainIconKey}
                  colorKey={assessment.domainColorKey}
                  domainName={assessment.domain}
                />
                <Badge color="blue" className="px-2.5 py-1 text-[11px]">{t("common.status.inProgress")}</Badge>
              </div>
              <div className="mt-5 min-w-0 flex-1">
                <h3 className="line-clamp-2 font-semibold leading-5 text-slate-900">
                  {assessment.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {assessment.domain}
                  {assessment.version != null
                    ? ` · v${assessment.version}`
                    : ""}
                </p>
              </div>
              {assessment.assessment.profiling && <p className="mt-2 text-xs text-indigo-700">{assessment.assessment.profiling.complete ? t("dashboard.profile", { name: assessment.assessment.profiling.profileName || t("dashboard.noProfile") }) : t("dashboard.profilingIncomplete")}</p>}
              <div className="mt-4 w-full">
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${assessment.progress}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                  <span>{t("dashboard.saved", { progress: format.number(assessment.progress / 100, { style: "percent" }) })}</span>
                  <span className="inline-flex items-center gap-1 font-medium text-indigo-600">
                    {t("common.actions.continue")}
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </DashboardPanel>
  );
}
