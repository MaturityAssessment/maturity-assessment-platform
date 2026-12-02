"use client";
import { formatAssessmentTimestamp, formatCalendarDate } from "@/app/assessment/assessmentDates";
import { useFormatter } from "next-intl";

import { useTranslations } from "next-intl";

import type { AssessmentResponse } from "@/api/types";
import type { AssessmentPracticeStep } from "@/app/assessment/AssessmentStep";
import { evidenceToday } from "@/app/assessment/assessmentEvidence";
import { buildAssessmentPracticeHref, type AssessmentRouteContext } from "@/app/assessment/assessmentRoutes";
import { freshnessLabel, freshnessWarning } from "@/app/assessment/evidenceLifecycle";

export default function EvidenceLifecyclePanel({ assessment, referenceDate, onReferenceDateChange, readOnly = true,
  practiceSteps = [], routeContext = null, refreshingError, pending = false }: {
  assessment: AssessmentResponse; referenceDate?: string; onReferenceDateChange?: (date: string) => void;
  readOnly?: boolean; practiceSteps?: AssessmentPracticeStep[]; routeContext?: AssessmentRouteContext | null;
  refreshingError?: string | null; pending?: boolean;
}) {
  const format = useFormatter();
  const te = useTranslations("evidence");
  const historical = assessment.historicalEvidenceValidity;
  const current = assessment.currentEvidenceFreshness;
  const warning = freshnessWarning(te, current);
  const date = referenceDate ?? assessment.referenceDate ?? "";
  return <section aria-label={te("lifecycle")} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-xl">
        <h2 className="text-sm font-semibold text-slate-900">{te("lifecycle")}</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">{te("lifecycleHelp")}</p>
      </div>
      <label className="text-xs font-medium text-slate-700">{te("referenceDate")} {readOnly ? <span className="mt-1 block text-sm">{date ? formatCalendarDate(format, date) : te("unknownLegacy")}</span> : <input type="date" required max={evidenceToday()}
          value={date} className="mt-1 block rounded-lg border border-slate-300 p-2 text-sm" onChange={event => { if (event.target.value) onReferenceDateChange?.(event.target.value); }} />}
        {assessment.referenceDateInferred && <span className="mt-1 block max-w-56 text-xs font-normal text-amber-700">{te("inferredDate")}</span>}
      </label>
    </div>
    {pending || (historical && historical.evaluatedOn !== date) ? <p className="mt-3 text-xs text-slate-500">{te("refreshAfterSave")}</p>
      : historical && <p className="mt-3 text-xs text-slate-600">{te("historicalSummary", { date: formatCalendarDate(format, historical.evaluatedOn), outdated: historical.outdatedIndicatorCount, unknown: historical.unknownDateIndicatorCount, missing: historical.missingIndicatorCount })}</p>}
    {current && <details className="mt-3 rounded-lg bg-slate-50 p-3">
      <summary className={`cursor-pointer text-sm font-medium ${warning ? "text-amber-800" : "text-slate-700"}`}>
        {te("currentSummary", { date: formatCalendarDate(format, current.evaluatedOn), status: warning || te("noOutdated") })}
      </summary>
      <p className="mt-2 text-xs text-slate-500">{te("lastChecked")} {formatAssessmentTimestamp(format, current.calculatedAt)}{te("completedUnchanged")}</p>
      <ul className="mt-3 space-y-2">
        {current.indicators.map(indicator => {
          const step = practiceSteps.find(step => step.practice.id === indicator.practiceId);
          return <li key={`${indicator.practiceId}:${indicator.requirementCode}`} className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
            <span className="font-medium text-slate-800">{indicator.requirementName}</span>
            <span className={`ml-2 ${indicator.status === "OUTDATED" ? "text-amber-800" : "text-slate-600"}`}>{freshnessLabel(te, indicator.status)}</span>
            <p className="mt-1 text-slate-500">{indicator.practiceName}{indicator.validThrough ? te("latestValidity", { date: formatCalendarDate(format, indicator.validThrough) }) : ""}{indicator.required ? te("requiredStatus") : te("optionalStatus")}</p>
            {step && step.dimension.id && step.module.code && step.practice.code && <a className="mt-2 inline-block font-medium text-indigo-700 underline" href={buildAssessmentPracticeHref(step, routeContext)}>{te("viewPractice")}</a>}
          </li>;
        })}
        {!current.indicators.length && <li className="text-xs text-slate-500">{te("noIndicators")}</li>}
      </ul>
    </details>}
    {refreshingError && <p role="status" className="mt-3 text-xs text-amber-800">{refreshingError} {te("lastSuccessful")}</p>}
  </section>;
}
