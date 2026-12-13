"use client";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { AlertCircle, BarChart3, Download } from "lucide-react";
import type { CampaignDetail, CampaignDimensionResult, CampaignResults, MaturityModel } from "@/api/types";
import { cn } from "@/lib/utils";
import { headerButton } from "@/app/organization/components/OrganizationShell";
import { formatDay } from "./campaignFormat";

const pct = (value: number | null | undefined) => (value == null ? 0 : Math.min(100, Math.max(0, value * 100)));

/** Dimensions furthest below their target first; without targets, lowest first. */
function sortDimensions(dimensions: CampaignDimensionResult[]) {
  const gap = (dimension: CampaignDimensionResult) => {
    const average = dimension.averageNormalizedScore;
    if (average == null) return Number.POSITIVE_INFINITY;
    return dimension.targetNormalizedScore != null ? average - dimension.targetNormalizedScore : average;
  };
  return [...dimensions].sort((left, right) => gap(left) - gap(right) || left.dimensionName.localeCompare(right.dimensionName));
}

export default function CampaignResultsTab({ campaign, results, model, scaleMax, ended, exporting, onExport }: {
  campaign: CampaignDetail; results: CampaignResults; model: MaturityModel; scaleMax: number; ended: boolean; exporting: boolean; onExport: () => void;
}) {
  const t = useTranslations("campaigns");
  const format = useFormatter();
  const locale = useLocale();
  const score = (value: number | null | undefined) => value == null ? "–" : format.number(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const requested = results.requestedAssignmentCount || campaign.participants.length;
  const shared = true;

  if (results.evaluatedParticipantCount === 0) {
    return (
      <section id="campaign-panel-results" role="tabpanel" aria-labelledby="campaign-tab-results"
        className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-portal-50 text-portal-action"><BarChart3 className="h-6 w-6" aria-hidden="true" /></span>
        <h2 className="mt-4 text-lg font-bold text-slate-950">{t("resultsEmpty")}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
          {t("resultsEmptyHelp", { count: results.submittedAssessmentCount })}
        </p>
      </section>
    );
  }

  const profile = campaign.targetProfile;
  const evaluatedAgainstTarget = results.participants.filter(participant => participant.targetStatus === "MET" || participant.targetStatus === "NOT_MET");
  const met = evaluatedAgainstTarget.filter(participant => participant.targetStatus === "MET").length;
  const dimensions = sortDimensions(results.dimensions);
  const hasRanges = dimensions.some(dimension => dimension.responseCount > 1 && dimension.minNormalizedScore != null);
  const hasTargets = dimensions.some(dimension => dimension.targetNormalizedScore != null);
  const levelOrder = [...(model.levels ?? [])].sort((left, right) => right.number - left.number).map(level => level.name);
  const levels = [...results.maturityLevels].sort((left, right) => {
    const rank = (name: string) => { const index = levelOrder.indexOf(name); return index === -1 ? levelOrder.length : index; };
    return rank(left.maturityLevel) - rank(right.maturityLevel);
  });
  const maxLevelCount = Math.max(1, ...levels.map(level => level.participantCount));
  const pendingReview = results.submittedAssessmentCount - results.completedAssessmentCount;

  return (
    <div id="campaign-panel-results" role="tabpanel" aria-labelledby="campaign-tab-results" className="space-y-6">
      {!ended && results.completedAssessmentCount < requested && (
        <p role="note" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.rich(shared ? "resultsEarlyShared" : "resultsEarlyIndividual", { included: results.includedResultCount, requested, pending: Math.max(0, pendingReview), strong: chunks => <strong>{chunks}</strong> })}</span>
        </p>
      )}

      <section aria-label={t("resultsSummary")} className="flex flex-wrap items-center gap-x-12 gap-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t("resultsAverage")}</p>
          <p className="mt-1.5 flex items-baseline gap-2"><span className="text-4xl font-bold leading-none text-slate-950">{score(results.overallAverage)}</span><span className="text-slate-500">{t("resultsOfScale", { scaleMax })}</span></p>
          <p className="mt-1.5 text-sm text-slate-500">{t("resultsScoreCounts", { included: results.includedResultCount, withheld: results.withheldResultCount, unavailable: results.unavailableResultCount })}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t("targetProfile")}</p>
          <p className="mt-1.5 text-xl font-bold text-slate-950">{profile?.name ?? t("none")}</p>
          <p className="text-sm text-slate-500">{profile ? t("resultsProfile", { level: profile.expectedLevel ?? 0, count: profile.requirements.length }) : t("resultsNoTargets")}</p>
        </div>
        {profile && evaluatedAgainstTarget.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t("resultsMeetTarget")}</p>
            <p className="mt-1.5 text-xl font-bold text-slate-950">{t("resultsMetCount", { met, total: evaluatedAgainstTarget.length })}</p>
            <p className="text-sm text-slate-500">{t(shared ? "resultsOrganizationsOverall" : "resultsPeopleOverall")}</p>
          </div>
        )}
        <div className="flex flex-1 basis-48 justify-end">
          <button type="button" className={headerButton} onClick={onExport} disabled={exporting}>
            <Download className="h-4 w-4" aria-hidden="true" />{t(exporting ? "resultsExporting" : "resultsExport")}
          </button>
        </div>
      </section>

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <section aria-labelledby="campaign-dimensions" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="campaign-dimensions" className="text-[17px] font-bold text-slate-950">{t(hasTargets ? "resultsDimensionsTarget" : "resultsDimensionsWeakest")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t(hasTargets ? "resultsDimensionsTargetHelp" : "resultsDimensionsWeakestHelp")}</p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-slate-700">
            {hasTargets && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-full bg-orange-700" />{t("resultsAverageBelow")}</span>}
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-full bg-teal-700" />{t(hasTargets ? "resultsAverageMet" : "resultsAverageLegend")}</span>
            {hasRanges && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-1.5 w-5 rounded-full bg-teal-200" />{t("resultsRange")}</span>}
            {hasTargets && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3.5 w-0.5 bg-slate-900" />{t("target")}</span>}
          </div>
          <ul className="mt-3 divide-y divide-slate-100">
            {dimensions.map(dimension => {
              const average = dimension.averageNormalizedScore;
              const target = dimension.targetNormalizedScore;
              const below = average != null && target != null && average < target;
              const unavailable = dimension.averageScore == null;
              const summary = t("resultsDimensionSummary", {
                name: dimension.dimensionName, score: score(dimension.averageScore), scaleMax,
                range: dimension.minScore != null ? "yes" : "no", minimum: score(dimension.minScore), maximum: score(dimension.maxScore),
                target: target != null ? "yes" : "no", percent: format.number(Math.round((target ?? 0) * 100) / 100, { style: "percent", maximumFractionDigits: 0 }),
              });
              return (
                <li key={dimension.dimensionId} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(140px,220px)_minmax(0,1fr)_120px]">
                  <span className="text-sm font-semibold text-slate-800">{dimension.dimensionName}</span>
                  {unavailable || average == null ? (
                    <span className="text-sm text-slate-500">{t(dimension.withheldResultCount > 0 ? "resultsWithheld" : "resultsUnavailable")}</span>
                  ) : (
                    <div className="relative h-7" role="img" aria-label={summary} title={summary}>
                      <span aria-hidden="true" className="absolute inset-x-0 top-3 h-1 rounded-full bg-slate-100" />
                      {dimension.responseCount > 1 && dimension.minNormalizedScore != null && dimension.maxNormalizedScore != null && (
                        <span aria-hidden="true" className="absolute top-2.5 h-2 rounded-full bg-teal-200"
                          style={{ left: `${pct(dimension.minNormalizedScore)}%`, width: `${Math.max(1, pct(dimension.maxNormalizedScore) - pct(dimension.minNormalizedScore))}%` }} />
                      )}
                      {target != null && <span aria-hidden="true" className="absolute top-0 h-7 w-0.5 -translate-x-px bg-slate-900" style={{ left: `${pct(target)}%` }} />}
                      <span aria-hidden="true" className={cn("absolute top-1.5 h-4 w-4 -translate-x-2 rounded-full border-2 border-white", below ? "bg-orange-700 ring-1 ring-orange-700" : "bg-teal-700 ring-1 ring-teal-700")}
                        style={{ left: `${pct(average)}%` }} />
                    </div>
                  )}
                  <span className="text-sm text-slate-700">
                    {!unavailable && <><strong className="text-slate-950">{score(dimension.averageScore)}</strong>{average != null && target != null && <span className={cn("ml-1.5", below ? "text-orange-800" : "text-slate-500")}>{t("resultsPointGap", { sign: below ? "−" : "+", count: Math.abs(Math.round((average - target) * 100)) })}</span>}</>}
                    <span className="block text-xs text-slate-500">{t("resultsIncludedCount", { count: dimension.responseCount })}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="campaign-levels" className="w-full rounded-xl border border-slate-200 bg-white p-5 sm:p-6 xl:w-96 xl:shrink-0">
          <h2 id="campaign-levels" className="text-[17px] font-bold text-slate-950">{t("resultsLevels")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("resultsCompletedCount", { count: results.completedAssessmentCount })}</p>
          <ul className="mt-5 space-y-3 text-sm">
            {levels.map(level => (
              <li key={level.maturityLevel} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_28px] items-center gap-3">
                <span className="truncate text-slate-700">{level.maturityLevel}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-teal-700" style={{ width: `${(level.participantCount / maxLevelCount) * 100}%` }} /></span>
                <strong className="text-right text-slate-950">{format.number(level.participantCount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="campaign-by-target" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="campaign-by-target" className="text-[17px] font-bold text-slate-950">{t(shared ? "resultsByOrganization" : "resultsByPerson")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t(shared ? "resultsPrivacyShared" : "resultsPrivacyIndividual", { targets: hasTargets ? "yes" : "no" })}</p>
        <div className="relative mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] border-separate border-spacing-x-0 border-spacing-y-1 text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th scope="col" className="px-3 py-2">{t(shared ? "organization" : "person")}</th>
                <th scope="col" className="px-3 py-2">{t("resultsLevel")}</th>
                <th scope="col" className="px-3 py-2 text-center">{t("resultsOverall")}</th>
                {results.dimensions.map(dimension => <th key={dimension.dimensionId} scope="col" className="max-w-32 px-3 py-2 text-center normal-case tracking-normal">{dimension.dimensionName}</th>)}
                <th scope="col" className="px-3 py-2">{t("stageCompleted")}</th>
              </tr>
            </thead>
            <tbody>
              {results.participants.map(participant => {
                const byDimension = new Map((participant.dimensions ?? []).map(item => [item.dimensionId, item]));
                return (
                  <tr key={participant.assessmentId}>
                    <th scope="row" className="px-3 py-2 text-left font-semibold text-slate-900">{participant.displayName || participant.organizationName || participant.email}{campaign.kind === "LEGACY_ARCHIVE" && <span className="mt-1 block text-xs font-normal text-slate-500">{t("historicalEntry", { id: participant.participantId ?? participant.assessmentId })}</span>}{participant.organizationClosed && <span className="mt-1 block text-xs font-normal text-slate-500">{t("organizationClosed")}</span>}</th>
                    <td className="px-3 py-2 text-slate-700">{participant.overallMaturityLevel || t("resultsUnavailable")}{participant.scoreState === "flagForReview" && <span className="mt-1 block text-xs text-amber-700">{t("resultsFlagForReview")}</span>}</td>
                    <td className={cn("rounded-md px-3 py-2 text-center font-semibold", participant.targetStatus === "NOT_MET" ? "bg-orange-100 text-orange-900" : "bg-teal-50 text-teal-950")}>
                      {participant.overallScore == null ? (participant.scoreState === "withheld" ? t("resultsWithheld") : "–") : score(participant.overallScore)}
                    </td>
                    {results.dimensions.map(dimension => {
                      const cell = byDimension.get(dimension.dimensionId);
                      return (
                        <td key={dimension.dimensionId} className={cn("rounded-md px-3 py-2 text-center font-semibold", cell?.targetStatus === "NOT_MET" ? "bg-orange-100 text-orange-900" : cell?.score != null ? "bg-teal-50 text-teal-950" : "text-slate-400")}>
                          {score(cell?.score)}
                          {cell?.targetStatus === "NOT_MET" && <span className="sr-only"> {t("resultsBelowTarget")}</span>}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-slate-600">{participant.evaluatedAt ? formatDay(participant.evaluatedAt, locale) : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
