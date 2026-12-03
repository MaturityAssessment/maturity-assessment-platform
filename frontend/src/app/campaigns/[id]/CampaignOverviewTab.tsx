"use client";
import type { ReactNode } from "react";
import { Clock } from "lucide-react";
import type { CampaignDetail, CampaignParticipant, CampaignResults } from "@/api/types";
import { cn } from "@/lib/utils";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { headerButton } from "@/app/organization/components/OrganizationShell";
import {
  attentionGroups, countStages, daysSince, initials, participantStage, SLOW_ACCEPTANCE_DAYS, targetName,
  type AttentionGroup, type AttentionReason, type CampaignStage, type CampaignTranslator,
} from "../campaignStages";
import CampaignStageChart, { STAGE_STYLES } from "./CampaignStageChart";
import CampaignPaceChart from "./CampaignPaceChart";
import type { CampaignTab } from "./page";
import type { ParticipantFilter } from "./CampaignParticipantsTab";
import { formatDay } from "./campaignFormat";

/** With more requests than this, the submissions chart is worth its space. */
const PACE_CHART_MINIMUM = 20;
/** Up to this many flagged requests are listed one by one; beyond it they are grouped by reason. */
const INDIVIDUAL_ATTENTION_LIMIT = 5;

const REASON_STAGE: Record<AttentionReason, CampaignStage> = { "slow-acceptance": "waiting", idle: "answering", returned: "returned", frozen: "answering" };

export default function CampaignOverviewTab({
  campaign, results, scaleMax, ended, issuingParticipantId, copiedParticipantId, onCopyInvitation, onShowParticipants, onShowStage, onOpenTab,
}: {
  campaign: CampaignDetail; results: CampaignResults; scaleMax: number; ended: boolean;
  issuingParticipantId: number | null; copiedParticipantId: number | null; onCopyInvitation: (participantId: number) => void;
  onShowParticipants: (filter: ParticipantFilter) => void; onShowStage: (stage: CampaignStage) => void; onOpenTab: (tab: CampaignTab) => void;
}) {
  const t = useTranslations("campaigns");
  const format = useFormatter();
  const locale = useLocale();
  const shared = campaign.mode === "SHARED_ORGANIZATION";
  const total = campaign.participants.length;
  const counts = countStages(campaign.participants);
  const groups = attentionGroups(campaign.participants, ended);
  const flagged = groups.reduce((sum, group) => sum + group.participants.length, 0);
  const unsubmitted = counts.waiting + counts.answering;
  const accepted = shared ? results.participatingOrganizationCount : total - counts.waiting - counts.closed;

  return (
    <div id="campaign-panel-overview" role="tabpanel" aria-labelledby="campaign-tab-overview" className="space-y-6">
      <section aria-labelledby="campaign-stages" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="campaign-stages" className="text-[17px] font-bold text-slate-950">{t(shared ? "overviewWhereShared" : "overviewWhereIndividual", { total })}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("overviewStageHelp")}</p>
        {total === 0 ? (
          <p className="mt-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            {t(shared ? "overviewEmptyShared" : "overviewEmptyIndividual")}
          </p>
        ) : (
          <>
            <div className="mt-5"><CampaignStageChart participants={campaign.participants} mode={campaign.mode} ended={ended} onSelect={onShowStage} /></div>
            <dl className="mt-5 grid grid-cols-2 gap-5 border-t border-slate-100 pt-5 md:grid-cols-4">
              <Figure label={t(shared ? "overviewAccepted" : "overviewStarted", { percent: format.number(percent(accepted, total) / 100, { style: "percent", maximumFractionDigits: 0 }) })} value={accepted} total={total} />
              <Figure label={t("overviewSubmitted", { percent: format.number(percent(results.submittedAssessmentCount, total) / 100, { style: "percent", maximumFractionDigits: 0 }) })} value={results.submittedAssessmentCount} total={total} />
              <Figure label={t("overviewCompleted", { percent: format.number(percent(results.completedAssessmentCount, total) / 100, { style: "percent", maximumFractionDigits: 0 }) })} value={results.completedAssessmentCount} total={total} />
              <Figure label={t("overviewPeopleAnswering")} value={results.activeCollaboratorCount} />
            </dl>
          </>
        )}
      </section>

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1 space-y-6">
          {flagged > 0 && (
            <section aria-labelledby="campaign-attention" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <h2 id="campaign-attention" className="text-[17px] font-bold text-slate-950">
                    {t("needsAttention")} <span className="ml-1.5 inline-flex min-w-5 justify-center rounded-full bg-amber-100 px-1.5 py-px text-xs font-semibold text-amber-800">{format.number(flagged)}</span>
                  </h2>
                  {flagged > INDIVIDUAL_ATTENTION_LIMIT && <p className="mt-1 text-sm text-slate-500">{t("overviewGroupedHelp")}</p>}
                </div>
                <button type="button" onClick={() => onShowParticipants("attention")} className="text-sm font-semibold text-indigo-700 hover:underline">{t("overviewSeeAll")}</button>
              </div>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {flagged > INDIVIDUAL_ATTENTION_LIMIT
                  ? groups.map(group => <GroupRow key={group.reason} group={group} shared={shared} onShow={() => onShowParticipants(group.reason === "slow-acceptance" || group.reason === "idle" ? "attention" : REASON_STAGE[group.reason])} />)
                  : groups.flatMap(group => group.participants.map(participant => (
                    <TargetRow key={`${group.reason}-${participant.id}`} participant={participant} reason={group.reason} shared={shared}
                      action={group.reason === "slow-acceptance" ? (
                        <button type="button" className={headerButton} disabled={issuingParticipantId !== null} onClick={() => onCopyInvitation(participant.id)}>
                          {t(copiedParticipantId === participant.id ? "linkCopied" : issuingParticipantId === participant.id ? "preparing" : "copyInvitation")}
                        </button>
                      ) : (
                        <button type="button" className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100" onClick={() => onShowStage(participantStage(participant))}>{t("overviewView")}</button>
                      )} />
                  )))}
              </ul>
            </section>
          )}

          {total >= PACE_CHART_MINIMUM && campaign.participants.some(participant => participant.submittedAt) && (
            <section aria-labelledby="campaign-pace" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <h2 id="campaign-pace" className="mb-1 text-[17px] font-bold text-slate-950">{t("paceTitle")}</h2>
              <CampaignPaceChart campaign={campaign} />
            </section>
          )}

          <section aria-labelledby="campaign-deadline" className="flex flex-wrap items-start gap-4 rounded-xl border border-slate-200 bg-white p-5">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" aria-hidden="true" />
            <div className="min-w-0 flex-1 basis-72">
              <h2 id="campaign-deadline" className="text-[15px] font-bold text-slate-950">
                {t(ended ? "overviewEndedOn" : "overviewWhatHappens", { date: formatDay(campaign.endsAt, locale) })}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {ended
                  ? t(shared ? "overviewEndedShared" : "overviewEndedIndividual", { answering: counts.answering, waiting: counts.waiting })
                  : t(unsubmitted === 0 ? "overviewAllSubmitted" : "overviewUnsubmitted", { count: unsubmitted })}
                {!ended && <> {t.rich("overviewMoveDeadline", { settings: chunks => <button type="button" onClick={() => onOpenTab("settings")} className="font-semibold text-indigo-700 hover:underline">{chunks}</button> })}</>}
              </p>
            </div>
            {ended && unsubmitted > 0 && <button type="button" className={headerButton} onClick={() => onOpenTab("settings")}>{t("extendDeadline")}</button>}
          </section>
        </div>

        <div className="flex w-full flex-col gap-6 xl:w-80 xl:shrink-0">
          <ResultsSoFar results={results} scaleMax={scaleMax} total={total} targetName={campaign.targetProfile?.name ?? null} onOpen={() => onOpenTab("results")} />
          <section aria-labelledby="campaign-about" className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 id="campaign-about" className="text-[17px] font-bold text-slate-950">{t("overviewAbout")}</h2>
              <button type="button" onClick={() => onOpenTab("settings")} className="text-sm font-semibold text-indigo-700 hover:underline">{t("settings")}</button>
            </div>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
              <dt className="text-slate-500">{t("model")}</dt><dd className="text-right font-semibold text-slate-900">{t("modelVersion", { name: campaign.maturityModelName, version: campaign.maturityModelVersion })}</dd>
              <dt className="text-slate-500">{t("answerMode")}</dt><dd className="text-right font-semibold text-slate-900">{t(shared ? "teamChoice" : "individualChoice")}</dd>
              <dt className="text-slate-500">{t("targetProfile")}</dt><dd className="text-right font-semibold text-slate-900">{campaign.targetProfile ? t("overviewProfile", { name: campaign.targetProfile.name, level: campaign.targetProfile.expectedLevel ?? 0 }) : t("none")}</dd>
              <dt className="text-slate-500">{t("created")}</dt><dd className="text-right font-semibold text-slate-900">{formatDay(campaign.createdAt, locale)}</dd>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

function Figure({ label, value, total }: { label: string; value: number; total?: number }) {
  const format = useFormatter();
  return (
    <div>
      <dd className="text-[28px] font-bold leading-none text-slate-950">{format.number(value)}{total != null && <span className="text-base font-semibold text-slate-500"> / {format.number(total)}</span>}</dd>
      <dt className="mt-1.5 text-sm text-slate-500">{label}</dt>
    </div>
  );
}

function reasonText(reason: AttentionReason, shared: boolean, count: number, t: CampaignTranslator) {
  switch (reason) {
    case "slow-acceptance": return { title: t(shared ? "attentionSlowShared" : "attentionSlowIndividual", { count, days: SLOW_ACCEPTANCE_DAYS }), detail: t(shared ? "attentionSlowSharedHelp" : "attentionSlowIndividualHelp") };
    case "idle": return { title: t("attentionIdle", { days: SLOW_ACCEPTANCE_DAYS }), detail: t(shared ? "attentionIdleSharedHelp" : "attentionIdleIndividualHelp") };
    case "returned": return { title: t("stageReturned"), detail: t("attentionReturnedHelp") };
    case "frozen": return { title: t("attentionFrozen"), detail: t("attentionFrozenHelp") };
  }
}

function GroupRow({ group, shared, onShow }: { group: AttentionGroup; shared: boolean; onShow: () => void }) {
  const t = useTranslations("campaigns");
  const format = useFormatter();
  const count = group.participants.length;
  const text = reasonText(group.reason, shared, count, t);
  const names = group.participants.slice(0, 3).map(participant => targetName(participant, t)).join(", ");
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <span aria-hidden="true" className={cn("inline-flex h-10 min-w-12 shrink-0 items-center justify-center rounded-lg px-2 text-base font-bold", STAGE_STYLES[REASON_STAGE[group.reason]])}>{format.number(count)}</span>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-[15px] font-semibold text-slate-900">{text.title}</p>
        <p className="text-sm text-slate-500">{t("attentionNames", { names, more: Math.max(0, count - 3) })}</p>
      </div>
      <button type="button" className={headerButton} onClick={onShow}>{t("attentionSeeGroup", { count })}</button>
    </li>
  );
}

function TargetRow({ participant, reason, shared, action }: { participant: CampaignParticipant; reason: AttentionReason; shared: boolean; action: ReactNode }) {
  const t = useTranslations("campaigns");
  const name = targetName(participant, t);
  const text = reasonText(reason, shared, 1, t);
  const days = daysSince(reason === "slow-acceptance" ? participant.createdAt : participant.lastActivityAt ?? participant.resolvedAt ?? participant.createdAt);
  const title = t(reason === "slow-acceptance" ? (shared ? "attentionTargetSlowShared" : "attentionTargetSlowIndividual")
    : reason === "idle" ? "attentionTargetIdle" : reason === "returned" ? "attentionTargetReturned" : "attentionTargetFrozen", { name, days: days ?? SLOW_ACCEPTANCE_DAYS });
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <span aria-hidden="true" className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold", STAGE_STYLES[participantStage(participant)])}>{initials(name)}</span>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-[15px] font-semibold text-slate-900">{title}</p>
        <p className="text-sm text-slate-500">{text.detail}</p>
      </div>
      {action}
    </li>
  );
}

function ResultsSoFar({ results, scaleMax, total, targetName: profileName, onOpen }: { results: CampaignResults; scaleMax: number; total: number; targetName: string | null; onOpen: () => void }) {
  const t = useTranslations("campaigns");
  const format = useFormatter();
  const included = results.includedResultCount;
  const weakest = [...results.dimensions].filter(dimension => dimension.averageScore != null)
    .sort((left, right) => (left.averageScore ?? 0) - (right.averageScore ?? 0))[0];
  const met = results.participants.filter(participant => participant.targetStatus === "MET").length;
  const evaluated = results.participants.filter(participant => participant.targetStatus === "MET" || participant.targetStatus === "NOT_MET").length;
  return (
    <section aria-labelledby="campaign-early-results" className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 id="campaign-early-results" className="text-[17px] font-bold text-slate-950">{t("overviewResultsSoFar")}</h2>
        {results.evaluatedParticipantCount > 0 && <button type="button" onClick={onOpen} className="text-sm font-semibold text-indigo-700 hover:underline">{t("overviewSeeResults")}</button>}
      </div>
      {included === 0 ? (
        <p className="mt-2 text-sm text-slate-500">{t("overviewResultsHelp")}</p>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-slate-500">{t("overviewResultsFrom", { included, total, pending: included < total ? "yes" : "no" })}</p>
          <p className="mt-4 flex items-baseline gap-2"><span className="text-[28px] font-bold text-slate-950">{results.overallAverage == null || !Number.isFinite(results.overallAverage) ? "—" : format.number(results.overallAverage, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span><span className="text-sm text-slate-500">{t("overviewAverageOf", { scaleMax })}</span></p>
          {profileName && evaluated > 0 && <p className="mt-3 text-sm">{t.rich("overviewMeetProfile", { met, evaluated, name: profileName, strong: chunks => <strong className="text-slate-900">{chunks}</strong> })}</p>}
          {weakest && <p className="mt-1 text-sm">{t.rich("overviewWeakest", { name: weakest.dimensionName, strong: chunks => <strong className="text-slate-900">{chunks}</strong> })}</p>}
        </>
      )}
    </section>
  );
}
