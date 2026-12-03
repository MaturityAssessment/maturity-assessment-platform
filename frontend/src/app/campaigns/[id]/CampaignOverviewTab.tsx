"use client";
import type { ReactNode } from "react";
import { Clock } from "lucide-react";
import type { CampaignDetail, CampaignParticipant, CampaignResults } from "@/api/types";
import { cn } from "@/lib/utils";
import { formatScore1ToN } from "@/lib/maturityFormat";
import { headerButton } from "@/app/organization/components/OrganizationShell";
import {
  attentionGroups, countStages, daysSince, initials, participantStage, SLOW_ACCEPTANCE_DAYS, targetName,
  type AttentionGroup, type AttentionReason, type CampaignStage,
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
  const shared = campaign.mode === "SHARED_ORGANIZATION";
  const total = campaign.participants.length;
  const counts = countStages(campaign.participants);
  const groups = attentionGroups(campaign.participants, ended);
  const flagged = groups.reduce((sum, group) => sum + group.participants.length, 0);
  const unsubmitted = counts.waiting + counts.answering;
  const noun = shared ? (total === 1 ? "organization" : "organizations") : (total === 1 ? "person" : "people");
  const accepted = shared ? results.participatingOrganizationCount : total - counts.waiting - counts.closed;

  return (
    <div id="campaign-panel-overview" role="tabpanel" aria-labelledby="campaign-tab-overview" className="space-y-6">
      <section aria-labelledby="campaign-stages" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="campaign-stages" className="text-[17px] font-bold text-slate-950">Where the {total} {noun} are</h2>
        <p className="mt-1 text-sm text-slate-500">Select a block or a stage to list who is in it.</p>
        {total === 0 ? (
          <p className="mt-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            Nobody has been asked yet. Use {shared ? "Invite organizations" : "Invite people"} to send the first requests.
          </p>
        ) : (
          <>
            <div className="mt-5"><CampaignStageChart participants={campaign.participants} mode={campaign.mode} ended={ended} onSelect={onShowStage} /></div>
            <dl className="mt-5 grid grid-cols-2 gap-5 border-t border-slate-100 pt-5 md:grid-cols-4">
              <Figure label={`${shared ? "accepted" : "started"} (${percent(accepted, total)}%)`} value={accepted} total={total} />
              <Figure label={`submitted (${percent(results.submittedAssessmentCount, total)}%)`} value={results.submittedAssessmentCount} total={total} />
              <Figure label={`completed (${percent(results.completedAssessmentCount, total)}%)`} value={results.completedAssessmentCount} total={total} />
              <Figure label="people answering" value={results.activeCollaboratorCount} />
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
                    Needs attention <span className="ml-1.5 inline-flex min-w-5 justify-center rounded-full bg-amber-100 px-1.5 py-px text-xs font-semibold text-amber-800">{flagged}</span>
                  </h2>
                  {flagged > INDIVIDUAL_ATTENTION_LIMIT && <p className="mt-1 text-sm text-slate-500">Grouped by reason. Each opens the participant list already filtered.</p>}
                </div>
                <button type="button" onClick={() => onShowParticipants("attention")} className="text-sm font-semibold text-indigo-700 hover:underline">See all</button>
              </div>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {flagged > INDIVIDUAL_ATTENTION_LIMIT
                  ? groups.map(group => <GroupRow key={group.reason} group={group} shared={shared} onShow={() => onShowParticipants(group.reason === "slow-acceptance" || group.reason === "idle" ? "attention" : REASON_STAGE[group.reason])} />)
                  : groups.flatMap(group => group.participants.map(participant => (
                    <TargetRow key={`${group.reason}-${participant.id}`} participant={participant} reason={group.reason} shared={shared}
                      action={group.reason === "slow-acceptance" ? (
                        <button type="button" className={headerButton} disabled={issuingParticipantId !== null} onClick={() => onCopyInvitation(participant.id)}>
                          {copiedParticipantId === participant.id ? "Link copied" : issuingParticipantId === participant.id ? "Preparing…" : "Copy invitation link"}
                        </button>
                      ) : (
                        <button type="button" className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100" onClick={() => onShowStage(participantStage(participant))}>View</button>
                      )} />
                  )))}
              </ul>
            </section>
          )}

          {total >= PACE_CHART_MINIMUM && campaign.participants.some(participant => participant.submittedAt) && (
            <section aria-labelledby="campaign-pace" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <h2 id="campaign-pace" className="mb-1 text-[17px] font-bold text-slate-950">Submissions over time</h2>
              <CampaignPaceChart campaign={campaign} />
            </section>
          )}

          <section aria-labelledby="campaign-deadline" className="flex flex-wrap items-start gap-4 rounded-xl border border-slate-200 bg-white p-5">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" aria-hidden="true" />
            <div className="min-w-0 flex-1 basis-72">
              <h2 id="campaign-deadline" className="text-[15px] font-bold text-slate-950">
                {ended ? `The campaign ended on ${formatDay(campaign.endsAt)}` : `What happens on ${formatDay(campaign.endsAt)}`}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {ended
                  ? `${counts.answering} unsubmitted ${counts.answering === 1 ? "assessment is" : "assessments are"} now read-only and ${counts.waiting} ${counts.waiting === 1 ? "request was" : "requests were"} never ${shared ? "accepted" : "started"}. Extending the deadline reopens them with everything already answered. Returned work can still be corrected.`
                  : unsubmitted === 0
                    ? "Every requested assessment has been submitted or closed. Returned work can still be corrected after the deadline."
                    : `${unsubmitted} ${unsubmitted === 1 ? "assessment is" : "assessments are"} not submitted yet. At the deadline they become read-only and can only be submitted if you extend it. Returned work can still be corrected.`}
                {!ended && <> The deadline can be moved in <button type="button" onClick={() => onOpenTab("settings")} className="font-semibold text-indigo-700 hover:underline">Settings</button>.</>}
              </p>
            </div>
            {ended && unsubmitted > 0 && <button type="button" className={headerButton} onClick={() => onOpenTab("settings")}>Extend deadline</button>}
          </section>
        </div>

        <div className="flex w-full flex-col gap-6 xl:w-80 xl:shrink-0">
          <ResultsSoFar results={results} scaleMax={scaleMax} total={total} targetName={campaign.targetProfile?.name ?? null} onOpen={() => onOpenTab("results")} />
          <section aria-labelledby="campaign-about" className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 id="campaign-about" className="text-[17px] font-bold text-slate-950">About this campaign</h2>
              <button type="button" onClick={() => onOpenTab("settings")} className="text-sm font-semibold text-indigo-700 hover:underline">Settings</button>
            </div>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
              <dt className="text-slate-500">Model</dt><dd className="text-right font-semibold text-slate-900">{campaign.maturityModelName} v{campaign.maturityModelVersion}</dd>
              <dt className="text-slate-500">How they answer</dt><dd className="text-right font-semibold text-slate-900">{shared ? "As a team, one per organization" : "Individually, one per person"}</dd>
              <dt className="text-slate-500">Target profile</dt><dd className="text-right font-semibold text-slate-900">{campaign.targetProfile ? `${campaign.targetProfile.name}${campaign.targetProfile.expectedLevel ? ` · Level ${campaign.targetProfile.expectedLevel}` : ""}` : "None"}</dd>
              <dt className="text-slate-500">Created</dt><dd className="text-right font-semibold text-slate-900">{formatDay(campaign.createdAt)}</dd>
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
  return (
    <div>
      <dd className="text-[28px] font-bold leading-none text-slate-950">{value}{total != null && <span className="text-base font-semibold text-slate-500"> / {total}</span>}</dd>
      <dt className="mt-1.5 text-sm text-slate-500">{label}</dt>
    </div>
  );
}

function reasonText(reason: AttentionReason, shared: boolean, count: number) {
  switch (reason) {
    case "slow-acceptance": return { title: `${count === 1 ? "Has" : "Have"} not ${shared ? "accepted" : "started"} after ${SLOW_ACCEPTANCE_DAYS} days or more`, detail: shared ? "An administrator there must accept before their team can start." : "They have not opened the assessment yet." };
    case "idle": return { title: `No answers for ${SLOW_ACCEPTANCE_DAYS} days or more`, detail: shared ? "Their administrators assign the work; you can only remind them." : "They started but have not answered recently." };
    case "returned": return { title: "Returned for changes", detail: "Waiting for corrections. They can resubmit even after the deadline." };
    case "frozen": return { title: "Not submitted before the deadline", detail: "Now read-only. Extending the deadline reopens them." };
  }
}

function GroupRow({ group, shared, onShow }: { group: AttentionGroup; shared: boolean; onShow: () => void }) {
  const count = group.participants.length;
  const text = reasonText(group.reason, shared, count);
  const names = group.participants.slice(0, 3).map(participant => targetName(participant)).join(", ");
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <span aria-hidden="true" className={cn("inline-flex h-10 min-w-12 shrink-0 items-center justify-center rounded-lg px-2 text-base font-bold", STAGE_STYLES[REASON_STAGE[group.reason]])}>{count}</span>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-[15px] font-semibold text-slate-900">{text.title}</p>
        <p className="text-sm text-slate-500">{names}{count > 3 ? ` and ${count - 3} more` : ""}</p>
      </div>
      <button type="button" className={headerButton} onClick={onShow}>See the {count}</button>
    </li>
  );
}

function TargetRow({ participant, reason, shared, action }: { participant: CampaignParticipant; reason: AttentionReason; shared: boolean; action: ReactNode }) {
  const name = targetName(participant);
  const text = reasonText(reason, shared, 1);
  const days = daysSince(reason === "slow-acceptance" ? participant.createdAt : participant.lastActivityAt ?? participant.resolvedAt ?? participant.createdAt);
  const title = reason === "slow-acceptance" ? `${name} has not ${shared ? "accepted" : "started"} after ${days} days`
    : reason === "idle" ? `${name} has not answered for ${days} days`
    : reason === "returned" ? `${name} was returned for changes` : `${name} did not submit before the deadline`;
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
  const included = results.includedResultCount;
  const weakest = [...results.dimensions].filter(dimension => dimension.averageScore != null)
    .sort((left, right) => (left.averageScore ?? 0) - (right.averageScore ?? 0))[0];
  const met = results.participants.filter(participant => participant.targetStatus === "MET").length;
  const evaluated = results.participants.filter(participant => participant.targetStatus === "MET" || participant.targetStatus === "NOT_MET").length;
  return (
    <section aria-labelledby="campaign-early-results" className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 id="campaign-early-results" className="text-[17px] font-bold text-slate-950">Results so far</h2>
        {results.evaluatedParticipantCount > 0 && <button type="button" onClick={onOpen} className="text-sm font-semibold text-indigo-700 hover:underline">See results</button>}
      </div>
      {included === 0 ? (
        <p className="mt-2 text-sm text-slate-500">Results appear here once an expert completes the review of a submitted assessment.</p>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-slate-500">From {included} of {total} requested {included === 1 ? "assessment" : "assessments"}.{included < total ? " This will change as more finish." : ""}</p>
          <p className="mt-4 flex items-baseline gap-2"><span className="text-[28px] font-bold text-slate-950">{formatScore1ToN(results.overallAverage, scaleMax).split(" / ")[0]}</span><span className="text-sm text-slate-500">of {scaleMax} on average</span></p>
          {profileName && evaluated > 0 && <p className="mt-3 text-sm"><strong className="text-slate-900">{met} of {evaluated}</strong> <span className="text-slate-500">meet {profileName}</span></p>}
          {weakest && <p className="mt-1 text-sm"><span className="text-slate-500">Weakest:</span> <strong className="text-slate-900">{weakest.dimensionName}</strong></p>}
        </>
      )}
    </section>
  );
}
