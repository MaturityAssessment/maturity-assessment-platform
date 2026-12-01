"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { CampaignDetail, CampaignParticipant } from "@/api/types";
import { cn } from "@/lib/utils";
import { headerButton } from "@/app/organization/components/OrganizationShell";
import {
  answeredPercent, CAMPAIGN_STAGES, canCopyInvitation, countStages, daysSince, initials, needsAttention, participantStage, sortByStage, stageLabel, targetName,
  type CampaignStage,
} from "../campaignStages";
import { STAGE_STYLES, StageSwatch } from "./CampaignStageChart";
import { formatDay } from "./campaignFormat";

export type ParticipantFilter = "all" | "attention" | CampaignStage;
const PAGE_SIZE = 50;

export default function CampaignParticipantsTab({
  campaign, ended, filter, onFilter, issuingParticipantId, copiedParticipantId, onCopyInvitation, onShowResults,
}: {
  campaign: CampaignDetail; ended: boolean; filter: ParticipantFilter; onFilter: (filter: ParticipantFilter) => void;
  issuingParticipantId: number | null; copiedParticipantId: number | null; onCopyInvitation: (participantId: number) => void; onShowResults: () => void;
}) {
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const shared = campaign.mode === "SHARED_ORGANIZATION";
  const counts = countStages(campaign.participants);
  const attention = campaign.participants.filter(participant => needsAttention(participant, ended)).length;

  const rows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    const matching = campaign.participants.filter(participant =>
      (filter === "all" || (filter === "attention" ? needsAttention(participant, ended) : participantStage(participant) === filter))
      && (!normalized || [targetName(participant), participant.email ?? ""].some(value => value.toLocaleLowerCase().includes(normalized))));
    const sorted = sortByStage(matching);
    return [...sorted.filter(participant => needsAttention(participant, ended)), ...sorted.filter(participant => !needsAttention(participant, ended))];
  }, [campaign.participants, ended, filter, query]);

  type Chip = { id: ParticipantFilter; label: string; count: number };
  const chips: Chip[] = [
    { id: "all", label: "All", count: campaign.participants.length } as Chip,
    { id: "attention", label: "Needs attention", count: attention } as Chip,
    ...CAMPAIGN_STAGES.map((stage): Chip => ({ id: stage, label: stageLabel(stage, campaign.mode, ended), count: counts[stage] })),
  ].filter(chip => chip.id === "all" || chip.count > 0 || chip.id === filter);

  return (
    <section id="campaign-panel-participants" role="tabpanel" aria-labelledby="campaign-tab-participants" className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Filter by stage" className="flex flex-wrap gap-2">
          {chips.map(chip => {
            const active = chip.id === filter;
            return (
              <button key={chip.id} type="button" aria-pressed={active} onClick={() => { onFilter(chip.id); setVisible(PAGE_SIZE); }}
                className={cn("inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300",
                  active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400")}>
                {chip.id !== "all" && chip.id !== "attention" && <StageSwatch stage={chip.id} />}
                {chip.label} · {chip.count}
              </button>
            );
          })}
        </div>
        <label className="relative w-full lg:w-72">
          <span className="sr-only">Search {shared ? "organizations" : "people"}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" value={query} onChange={event => { setQuery(event.target.value); setVisible(PAGE_SIZE); }} placeholder={`Search ${shared ? "organizations" : "people"}`}
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            {campaign.participants.length === 0 ? "Nobody has been asked yet." : "No one matches this filter."}
          </p>
        ) : (
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th scope="col" className="px-4 py-3">{shared ? "Organization" : "Person"}</th>
                <th scope="col" className="px-4 py-3">Stage</th>
                <th scope="col" className="px-4 py-3">Answered</th>
                <th scope="col" className="px-4 py-3">Last change</th>
                <th scope="col" className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.slice(0, visible).map(participant => (
                <ParticipantRow key={participant.id} participant={participant} campaign={campaign} ended={ended}
                  issuing={issuingParticipantId} copied={copiedParticipantId} onCopy={onCopyInvitation} onShowResults={onShowResults} />
              ))}
            </tbody>
          </table>
        )}
      </div>
      {rows.length > visible && (
        <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
          <span>Showing {visible} of {rows.length}</span>
          <button type="button" className={headerButton} onClick={() => setVisible(current => current + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, rows.length - visible)} more</button>
        </div>
      )}
      <p className="max-w-3xl text-[13px] leading-relaxed text-slate-500">
        You see progress and final scores only. Answers and evidence stay with each {shared ? "organization, and only their administrators can change their team or submit" : "person"}.
      </p>
    </section>
  );
}

function ParticipantRow({ participant, campaign, ended, issuing, copied, onCopy, onShowResults }: {
  participant: CampaignParticipant; campaign: CampaignDetail; ended: boolean; issuing: number | null; copied: number | null;
  onCopy: (participantId: number) => void; onShowResults: () => void;
}) {
  const stage = participantStage(participant);
  const name = targetName(participant);
  const flagged = needsAttention(participant, ended);
  const answered = answeredPercent(participant);
  const canCopy = canCopyInvitation(participant, ended);
  const detail = participant.email && participant.email !== name ? participant.email : null;
  return (
    <tr className={flagged ? "bg-amber-50/60" : undefined}>
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold", STAGE_STYLES[stage])}>{initials(name)}</span>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">{name}</p>
            {detail && <p className="truncate text-[13px] text-slate-500">{detail}</p>}
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <span className={cn("inline-flex items-center gap-2 font-semibold", stage === "returned" ? "text-orange-800" : "text-slate-800")}><StageSwatch stage={stage} />{stageLabel(stage, campaign.mode, ended)}</span>
      </td>
      <td className="px-4 py-3">
        {answered == null ? <span className="text-slate-400">–</span> : (
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${name}: questions answered`} aria-valuenow={answered} aria-valuemin={0} aria-valuemax={100}>
              <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${answered}%` }} />
            </div>
            <span className="tabular-nums text-slate-700">{answered}%</span>
          </div>
        )}
      </td>
      <td className="px-4 py-3 text-slate-700"><LastChange participant={participant} stage={stage} /></td>
      <td className="px-4 py-3 text-right">
        {canCopy ? (
          <button type="button" className={headerButton} disabled={issuing !== null} onClick={() => onCopy(participant.id)}>
            {copied === participant.id ? "Link copied" : issuing === participant.id ? "Preparing…" : "Copy invitation link"}
          </button>
        ) : stage === "completed" ? (
          <button type="button" className={headerButton} onClick={onShowResults}>See result</button>
        ) : stage === "closed" ? <span className="text-[13px] text-slate-500">Still counts in the total</span> : null}
      </td>
    </tr>
  );
}

function LastChange({ participant, stage }: { participant: CampaignParticipant; stage: CampaignStage }) {
  const line = (label: string, value: string | null | undefined) => {
    if (!value) return <span className="text-slate-400">–</span>;
    const days = daysSince(value);
    return <>{label} {formatDay(value)}{days != null && <span className="block text-[13px] text-slate-500">{days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`}</span>}</>;
  };
  switch (stage) {
    case "waiting": return line("Invited", participant.createdAt);
    case "closed": return line(participant.recipientRejected ? "Closed" : "Declined", participant.resolvedAt ?? participant.revokedAt);
    case "answering": return participant.lastActivityAt ? line("Updated", participant.lastActivityAt) : line("Started", participant.resolvedAt ?? participant.createdAt);
    default: return participant.submittedAt ? line("Submitted", participant.submittedAt) : line("Updated", participant.lastActivityAt);
  }
}
