"use client";
import { useFormatter, useTranslations } from "next-intl";
import type { CampaignDimensionResult, CampaignMaturityLevelResult } from "@/api/types";

export interface PublicCampaignReport {
  schemaVersion: number;
  campaignId: number;
  name: string;
  description?: string | null;
  maturityModelName: string;
  maturityModelVersion: number;
  endsAt: string;
  finalizedAt?: string | null;
  publishedAt?: string | null;
  requestedAssignmentCount: number;
  completedAssessmentCount: number;
  includedResultCount: number;
  withheldResultCount: number;
  unavailableResultCount: number;
  overallAverage?: number | null;
  scoreScaleMaximum?: number | null;
  overallNormalizedScore?: number | null;
  maturityLevels: CampaignMaturityLevelResult[];
  dimensions: CampaignDimensionResult[];
}

export default function PublicCampaignReportView({ report }: { report: PublicCampaignReport }) {
  const t = useTranslations("participation");
  const format = useFormatter();
  const score = (value?: number | null) => value == null ? t("unavailable") : `${format.number(value, { maximumFractionDigits: 2 })}${report.scoreScaleMaximum != null ? ` / ${report.scoreScaleMaximum}` : ""}`;
  return <article className="space-y-6">
    <header><p className="text-sm font-semibold text-portal-700">{t("campaignReport")}</p><h1 className="mt-2 break-words text-2xl font-bold text-slate-950 sm:text-3xl">{report.name}</h1><p className="mt-2 text-sm text-slate-600">{report.maturityModelName} v{report.maturityModelVersion}</p>{report.description && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{report.description}</p>}
      {report.publishedAt && <p className="mt-3 text-sm text-slate-500">{t("publishedOn", { date: format.dateTime(new Date(report.publishedAt), { dateStyle: "long" }) })}</p>}
      <p className="mt-2 text-sm text-slate-600">{t("reportHelp")}</p>
      <p className="mt-2 text-xs text-slate-500">{t("maturityScaleScores")}</p>
    </header>
    <dl className="grid gap-4 sm:grid-cols-3">
      {[[t("requestedOrganizations"), format.number(report.requestedAssignmentCount)], [t("completedAssessments"), format.number(report.completedAssessmentCount)], [t("overallAverage"), score(report.overallAverage)]].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><dt className="text-sm text-slate-600">{label}</dt><dd className="mt-2 text-2xl font-bold text-slate-950">{value}</dd></div>)}
    </dl>
    {report.overallNormalizedScore != null && <p className="text-sm text-slate-600">{t("normalizedOverallScore", { score: format.number(report.overallNormalizedScore, { style: "percent", maximumFractionDigits: 2 }) })}</p>}
    <p className="text-sm text-slate-600">{t("scoreCounts", { included: report.includedResultCount, withheld: report.withheldResultCount, unavailable: report.unavailableResultCount })}</p>
    <section aria-labelledby="report-dimensions"><h2 id="report-dimensions" className="text-lg font-bold text-slate-950">{t("dimensions")}</h2><ul className="mt-3 divide-y divide-slate-200">{report.dimensions.map(d => <li key={d.dimensionId} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="font-medium text-slate-800">{d.dimensionName}</span><div className="text-right"><span className="font-semibold text-slate-950">{score(d.averageScore)}</span><p className="text-xs text-slate-500">{t("includedResults", { count: d.responseCount })}</p></div></li>)}</ul>{report.dimensions.length === 0 && <p className="mt-2 text-sm text-slate-500">{t("noResults")}</p>}</section>
    <section aria-labelledby="report-levels"><h2 id="report-levels" className="text-lg font-bold text-slate-950">{t("maturityLevels")}</h2><ul className="mt-3 space-y-3">{report.maturityLevels.map(level => <li key={level.maturityLevel} className="flex flex-wrap items-center justify-between gap-3 text-sm"><span className="text-slate-700">{level.maturityLevel}</span><span className="font-semibold text-slate-900">{format.number(level.participantCount)} · {format.number(level.percentage / 100, { style: "percent", maximumFractionDigits: 1 })}</span></li>)}</ul></section>
  </article>;
}
