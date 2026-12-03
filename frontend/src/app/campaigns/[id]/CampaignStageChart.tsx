"use client";
import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { CampaignMode, CampaignParticipant } from "@/api/types";
import { cn } from "@/lib/utils";
import {
  CAMPAIGN_STAGES, countStages, initials, participantStage, sortByStage, stageLabel, targetName, type CampaignStage,
} from "../campaignStages";

/** Fill and text classes per stage; lightness differs so stages stay distinguishable without hue. */
export const STAGE_STYLES: Record<CampaignStage, string> = {
  completed: "bg-indigo-900 text-white",
  review: "bg-indigo-600 text-white",
  returned: "bg-orange-700 text-white",
  answering: "bg-indigo-300 text-indigo-950",
  waiting: "bg-white text-slate-600 ring-[1.5px] ring-inset ring-slate-400",
  closed: "bg-slate-400 text-slate-950",
};

export function StageSwatch({ stage, className }: { stage: CampaignStage; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-3 w-3 shrink-0 rounded-[3px]", STAGE_STYLES[stage], className)} />;
}

/** Blocks narrower than this stop being readable, so the chart switches to one block per stage. */
const MIN_BLOCK_WIDTH = 44;
const BLOCK_GAP = 6;
/** Few requests should still read as blocks, not as long bars. */
const MAX_BLOCK_WIDTH = 120;

/**
 * Shows every requested assessment as its own block while they fit at a readable size,
 * and one share-sized block per stage once they do not.
 */
export default function CampaignStageChart({ participants, mode, ended, onSelect }: {
  participants: CampaignParticipant[]; mode: CampaignMode; ended: boolean; onSelect: (stage: CampaignStage) => void;
}) {
  const t = useTranslations("campaigns");
  const format = useFormatter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => setWidth(entries[0]?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const total = participants.length;
  const counts = countStages(participants);
  const stages = CAMPAIGN_STAGES.filter(stage => counts[stage] > 0);
  const individual = width > 0 && total > 0 && (width - BLOCK_GAP * (total - 1)) / total >= MIN_BLOCK_WIDTH;
  const percent = (count: number) => Math.round((count / Math.max(total, 1)) * 100);

  return (
    <div className="space-y-3">
      <div ref={containerRef}>
        {individual ? (
          <div role="group" aria-label={t("stageIndividualSummary")} className="grid h-14" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))`, gap: BLOCK_GAP, maxWidth: total * MAX_BLOCK_WIDTH + (total - 1) * BLOCK_GAP }}>
            {sortByStage(participants).map(participant => {
              const stage = participantStage(participant);
              const name = targetName(participant, t);
              return (
                <button key={participant.id} type="button" title={t("stageParticipant", { name, stage: stageLabel(stage, mode, ended, t) })}
                  aria-label={t("stageParticipant", { name, stage: stageLabel(stage, mode, ended, t) })} onClick={() => onSelect(stage)}
                  className={cn("flex items-center justify-center rounded-lg text-[13px] font-bold transition hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2", STAGE_STYLES[stage])}>
                  {initials(name)}
                </button>
              );
            })}
          </div>
        ) : (
          <div role="group" aria-label={t("stageGroupedSummary")} className="flex h-14" style={{ gap: 4 }}>
            {stages.map(stage => (
              <button key={stage} type="button" onClick={() => onSelect(stage)} style={{ flexGrow: counts[stage], flexBasis: 0 }}
                title={t("stageCount", { stage: stageLabel(stage, mode, ended, t), count: counts[stage] })}
                aria-label={t("stageShare", { stage: stageLabel(stage, mode, ended, t), count: counts[stage], total, percent: format.number(percent(counts[stage]) / 100, { style: "percent", maximumFractionDigits: 0 }) })}
                className={cn("flex min-w-8 flex-col items-start justify-center overflow-hidden whitespace-nowrap rounded-lg px-1 text-left sm:px-3 text-[15px] font-bold transition hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2", STAGE_STYLES[stage])}>
                {format.number(counts[stage])}
                <span className="text-xs font-semibold opacity-90">{format.number(percent(counts[stage]) / 100, { style: "percent", maximumFractionDigits: 0 })}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="-ml-2.5 flex flex-wrap gap-x-2 gap-y-1">
        {stages.map(stage => (
          <button key={stage} type="button" onClick={() => onSelect(stage)}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
            <StageSwatch stage={stage} className="h-3.5 w-3.5" />{stageLabel(stage, mode, ended, t)} <strong className="text-slate-900">{format.number(counts[stage])}</strong>
          </button>
        ))}
      </div>
    </div>
  );
}
