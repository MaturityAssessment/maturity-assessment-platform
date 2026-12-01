"use client";
import { AlertCircle, BarChart3, Download } from "lucide-react";
import type { CampaignDetail, CampaignDimensionResult, CampaignResults, MaturityModel } from "@/api/types";
import { cn } from "@/lib/utils";
import { headerButton } from "@/app/organization/components/OrganizationShell";
import { formatDay } from "./campaignFormat";

const score = (value: number | null | undefined) => (value == null ? "–" : value.toFixed(1));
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
  const requested = results.requestedAssignmentCount || campaign.participants.length;
  const shared = campaign.mode === "SHARED_ORGANIZATION";

  if (results.evaluatedParticipantCount === 0) {
    return (
      <section id="campaign-panel-results" role="tabpanel" aria-labelledby="campaign-tab-results"
        className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><BarChart3 className="h-6 w-6" aria-hidden="true" /></span>
        <h2 className="mt-4 text-lg font-bold text-slate-950">No results yet</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
          Results appear once an expert completes the review of a submitted assessment. {results.submittedAssessmentCount > 0 && `${results.submittedAssessmentCount} ${results.submittedAssessmentCount === 1 ? "is" : "are"} waiting for review now.`}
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
          <span><strong>Early result.</strong> Based on {results.includedResultCount} of {requested} requested assessments{pendingReview > 0 ? `; ${pendingReview} more ${pendingReview === 1 ? "is" : "are"} waiting for review` : ""}. Numbers will change as {shared ? "organizations" : "people"} finish.</span>
        </p>
      )}

      <section aria-label="Campaign result summary" className="flex flex-wrap items-center gap-x-12 gap-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Campaign average</p>
          <p className="mt-1.5 flex items-baseline gap-2"><span className="text-4xl font-bold leading-none text-slate-950">{score(results.overallAverage)}</span><span className="text-slate-500">of {scaleMax}</span></p>
          <p className="mt-1.5 text-sm text-slate-500">{results.includedResultCount} included · {results.withheldResultCount} withheld · {results.unavailableResultCount} without a score</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Target profile</p>
          <p className="mt-1.5 text-xl font-bold text-slate-950">{profile?.name ?? "None"}</p>
          <p className="text-sm text-slate-500">{profile ? `${profile.expectedLevel ? `Expected level ${profile.expectedLevel} · ` : ""}${profile.requirements.length} targets` : "Scores are shown without targets"}</p>
        </div>
        {profile && evaluatedAgainstTarget.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Meet the target</p>
            <p className="mt-1.5 text-xl font-bold text-slate-950">{met} of {evaluatedAgainstTarget.length}</p>
            <p className="text-sm text-slate-500">{shared ? "organizations" : "people"}, overall</p>
          </div>
        )}
        <div className="flex flex-1 basis-48 justify-end">
          <button type="button" className={headerButton} onClick={onExport} disabled={exporting}>
            <Download className="h-4 w-4" aria-hidden="true" />{exporting ? "Exporting…" : "Export to Excel"}
          </button>
        </div>
      </section>

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <section aria-labelledby="campaign-dimensions" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="campaign-dimensions" className="text-[17px] font-bold text-slate-950">{hasTargets ? "Where they fall short of the target" : "Weakest dimensions first"}</h2>
          <p className="mt-1 text-sm text-slate-500">Average per dimension{hasTargets ? ", sorted by gap to the target" : ", lowest first"}. Each assessment counts once.</p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-slate-700">
            {hasTargets && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-full bg-orange-700" />Average, below target</span>}
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-full bg-indigo-600" />Average{hasTargets ? ", meets target" : ""}</span>
            {hasRanges && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-1.5 w-5 rounded-full bg-indigo-200" />Lowest to highest</span>}
            {hasTargets && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3.5 w-0.5 bg-slate-900" />Target</span>}
          </div>
          <ul className="mt-3 divide-y divide-slate-100">
            {dimensions.map(dimension => {
              const average = dimension.averageNormalizedScore;
              const target = dimension.targetNormalizedScore;
              const below = average != null && target != null && average < target;
              const unavailable = dimension.averageScore == null;
              return (
                <li key={dimension.dimensionId} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(140px,220px)_minmax(0,1fr)_120px]">
                  <span className="text-sm font-semibold text-slate-800">{dimension.dimensionName}</span>
                  {unavailable || average == null ? (
                    <span className="text-sm text-slate-500">{dimension.withheldResultCount > 0 ? "Withheld" : "Not available"}</span>
                  ) : (
                    <div className="relative h-7" title={`${dimension.dimensionName}: ${score(dimension.averageScore)} of ${scaleMax}${dimension.minScore != null ? `, lowest ${score(dimension.minScore)}, highest ${score(dimension.maxScore)}` : ""}${target != null ? `, target ${Math.round(target * 100)}%` : ""}`}>
                      <span aria-hidden="true" className="absolute inset-x-0 top-3 h-1 rounded-full bg-slate-100" />
                      {dimension.responseCount > 1 && dimension.minNormalizedScore != null && dimension.maxNormalizedScore != null && (
                        <span aria-hidden="true" className="absolute top-2.5 h-2 rounded-full bg-indigo-200"
                          style={{ left: `${pct(dimension.minNormalizedScore)}%`, width: `${Math.max(1, pct(dimension.maxNormalizedScore) - pct(dimension.minNormalizedScore))}%` }} />
                      )}
                      {target != null && <span aria-hidden="true" className="absolute top-0 h-7 w-0.5 -translate-x-px bg-slate-900" style={{ left: `${pct(target)}%` }} />}
                      <span aria-hidden="true" className={cn("absolute top-1.5 h-4 w-4 -translate-x-2 rounded-full border-2 border-white", below ? "bg-orange-700 ring-1 ring-orange-700" : "bg-indigo-600 ring-1 ring-indigo-600")}
                        style={{ left: `${pct(average)}%` }} />
                    </div>
                  )}
                  <span className="text-sm text-slate-700">
                    {!unavailable && <><strong className="text-slate-950">{score(dimension.averageScore)}</strong>{average != null && target != null && <span className={cn("ml-1.5", below ? "text-orange-800" : "text-slate-500")}>{below ? "−" : "+"}{Math.abs(Math.round((average - target) * 100))} pts</span>}</>}
                    <span className="block text-xs text-slate-500">{dimension.responseCount} included</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="campaign-levels" className="w-full rounded-xl border border-slate-200 bg-white p-5 sm:p-6 xl:w-96 xl:shrink-0">
          <h2 id="campaign-levels" className="text-[17px] font-bold text-slate-950">Maturity levels reached</h2>
          <p className="mt-1 text-sm text-slate-500">{results.completedAssessmentCount} completed {results.completedAssessmentCount === 1 ? "assessment" : "assessments"}</p>
          <ul className="mt-5 space-y-3 text-sm">
            {levels.map(level => (
              <li key={level.maturityLevel} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_28px] items-center gap-3">
                <span className="truncate text-slate-700">{level.maturityLevel}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-600" style={{ width: `${(level.participantCount / maxLevelCount) * 100}%` }} /></span>
                <strong className="text-right text-slate-950">{level.participantCount}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="campaign-by-target" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="campaign-by-target" className="text-[17px] font-bold text-slate-950">Results by {shared ? "organization" : "person"}</h2>
        <p className="mt-1 text-sm text-slate-500">Scores only; answers and evidence stay with each {shared ? "organization" : "person"}.{hasTargets ? " Orange cells are below the target." : ""}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] border-separate border-spacing-x-0 border-spacing-y-1 text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th scope="col" className="px-3 py-2">{shared ? "Organization" : "Person"}</th>
                <th scope="col" className="px-3 py-2">Level</th>
                <th scope="col" className="px-3 py-2 text-center">Overall</th>
                {results.dimensions.map(dimension => <th key={dimension.dimensionId} scope="col" className="max-w-32 px-3 py-2 text-center normal-case tracking-normal">{dimension.dimensionName}</th>)}
                <th scope="col" className="px-3 py-2">Completed</th>
              </tr>
            </thead>
            <tbody>
              {results.participants.map(participant => {
                const byDimension = new Map((participant.dimensions ?? []).map(item => [item.dimensionId, item]));
                return (
                  <tr key={participant.assessmentId}>
                    <th scope="row" className="px-3 py-2 text-left font-semibold text-slate-900">{participant.displayName || participant.organizationName || participant.email}</th>
                    <td className="px-3 py-2 text-slate-700">{participant.overallMaturityLevel || "Not available"}</td>
                    <td className={cn("rounded-md px-3 py-2 text-center font-semibold", participant.targetStatus === "NOT_MET" ? "bg-orange-100 text-orange-900" : "bg-indigo-50 text-indigo-950")}>
                      {participant.overallScore == null ? (participant.scoreState === "withheld" ? "Withheld" : "–") : score(participant.overallScore)}
                    </td>
                    {results.dimensions.map(dimension => {
                      const cell = byDimension.get(dimension.dimensionId);
                      return (
                        <td key={dimension.dimensionId} className={cn("rounded-md px-3 py-2 text-center font-semibold", cell?.targetStatus === "NOT_MET" ? "bg-orange-100 text-orange-900" : cell?.score != null ? "bg-indigo-50 text-indigo-950" : "text-slate-400")}>
                          {score(cell?.score)}
                          {cell?.targetStatus === "NOT_MET" && <span className="sr-only"> below target</span>}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-slate-600">{participant.evaluatedAt ? formatDay(participant.evaluatedAt) : "–"}</td>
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
