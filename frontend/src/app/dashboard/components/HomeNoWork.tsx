"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { BarChart3, ClipboardList, Plus } from "lucide-react";
import { homeCardClass, primaryButtonClass, secondaryButtonClass } from "./HomePrimitives";
import { useShortDate } from "./HomeWorkCards";
import type { AssessmentResponse } from "@/api/types";
import AssessmentCampaignContext from "@/components/assessment/AssessmentCampaignContext";

/** No ongoing work: start something new, or go back to the latest results once there are some. */
export default function HomeNoWork({ latest, onNewAssessment }: {
  latest: { name: string; evaluatedAt?: string; href: string; assessment?: AssessmentResponse } | null;
  onNewAssessment: () => void;
}) {
  const t = useTranslations("dashboard.home");
  const shortDate = useShortDate();
  return (
    <section aria-labelledby="home-no-work-title" data-help-tour="dashboard-ongoing-work" className={`${homeCardClass} px-6 py-14 text-center sm:py-16`}>
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-600" aria-hidden="true">
        <ClipboardList className="h-6 w-6" />
      </span>
      <h1 id="home-no-work-title" className="mt-4 text-xl font-bold text-slate-950">{t("noWorkTitle")}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
        {latest
          ? t.rich("noWorkFinished", { name: latest.name, date: shortDate(latest.evaluatedAt), strong: chunks => <strong className="font-semibold text-slate-900">{chunks}</strong> })
          : t("noWorkFirst")}
      </p>
      {latest?.assessment && <AssessmentCampaignContext assessment={latest.assessment} />}
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" data-help-tour="dashboard-start-assessment" onClick={onNewAssessment} className={primaryButtonClass}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("newAssessment")}
        </button>
        {latest && (
          <Link data-help-tour="dashboard-latest-results" href={latest.href} className={secondaryButtonClass}>
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            {t("viewLatestResults")}
          </Link>
        )}
      </div>
    </section>
  );
}
