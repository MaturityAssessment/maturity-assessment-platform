"use client";

import { useMemo, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Megaphone, Search, Trash2, X } from "lucide-react";
import type { CampaignSummary } from "@/api/types";
import { cn } from "@/lib/utils";
import { headerButton } from "@/app/organization/components/OrganizationShell";
import { isCampaignExpired } from "./campaignForm";
import { CAMPAIGN_STAGES, stageLabel, type CampaignStage } from "./campaignStages";
import { STAGE_STYLES, StageSwatch } from "./[id]/CampaignStageChart";
import { daysLeft, deadlinePhrase, formatDateTime } from "./[id]/campaignFormat";

type CampaignStatusFilter = "active" | "ended" | "all";
/** Up to this many requests the row shows one block each; above it, share-sized stage blocks. */
const ROW_BLOCK_LIMIT = 24;

export default function CampaignsPanel({ campaigns, deletingCampaignId, onDelete }: {
  campaigns: CampaignSummary[];
  deletingCampaignId: number | null;
  onDelete: (campaign: CampaignSummary) => void;
}) {
  const t = useTranslations("campaigns");
  const format = useFormatter();
  const running = campaigns.filter(campaign => !(campaign.kind === "LEGACY_ARCHIVE" || Boolean(campaign.finalizedAt) || isCampaignExpired(campaign.endsAt))).length;
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CampaignStatusFilter>(running > 0 || campaigns.length === 0 ? "active" : "all");

  const visibleCampaigns = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
    return campaigns.filter(campaign => {
      const ended = (campaign.kind === "LEGACY_ARCHIVE" || Boolean(campaign.finalizedAt) || isCampaignExpired(campaign.endsAt));
      const matchesStatus = statusFilter === "all" || (statusFilter === "ended" ? ended : !ended);
      const matchesSearch = !normalizedQuery || [campaign.name, campaign.maturityModelName, t("modelVersion", { name: campaign.maturityModelName, version: campaign.maturityModelVersion })]
        .some(value => value.toLocaleLowerCase().includes(normalizedQuery));
      return matchesStatus && matchesSearch;
    });
  }, [campaigns, searchQuery, statusFilter, t]);

  const tabs: { id: CampaignStatusFilter; label: string; count: number }[] = [
    { id: "active", label: t("running"), count: running },
    { id: "ended", label: t("ended"), count: campaigns.length - running },
    { id: "all", label: t("all"), count: campaigns.length },
  ];

  return (
    <div id="campaign-list">
      <nav data-help-tour="campaigns-filters" aria-label={t("filters")} className="flex gap-7 overflow-x-auto overflow-y-hidden border-b border-slate-200">
        {tabs.map(tab => {
          const active = tab.id === statusFilter;
          return (
            <button key={tab.id} type="button" aria-pressed={active} onClick={() => setStatusFilter(tab.id)}
              className={cn("inline-flex shrink-0 items-center gap-2 border-b-2 px-0.5 pb-3 text-[15px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300",
                active ? "border-portal-600 text-portal-700" : "border-transparent text-slate-500 hover:text-slate-800")}>
              {tab.label}
              <span className="inline-flex min-w-5 justify-center rounded-full bg-slate-100 px-1.5 py-px text-xs font-semibold text-slate-600">{format.number(tab.count)}</span>
            </button>
          );
        })}
      </nav>

      {campaigns.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-portal-50 text-portal-action"><Megaphone className="h-6 w-6" aria-hidden="true" /></span>
          <h2 className="mt-3 font-semibold text-slate-900">{t("empty")}</h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-slate-500">{t("emptyHelp")}</p>
        </div>
      ) : (
        <>
          <div className="mt-6 flex justify-end">
            <label className="relative w-full sm:w-80">
              <span className="sr-only">{t("search")}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder={t("searchPlaceholder")}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-portal-500 focus:outline-none focus:ring-2 focus:ring-portal-200" />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery("")} aria-label={t("clearSearch")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-portal-300">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          </div>

          {visibleCampaigns.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
              <h2 className="font-semibold text-slate-900">{t(searchQuery ? "noSearch" : statusFilter === "active" ? "noRunning" : "noEnded")}</h2>
              <button type="button" onClick={() => { setSearchQuery(""); setStatusFilter("all"); }} className="mt-3 text-sm font-semibold text-portal-700 hover:underline">{t("showAll")}</button>
            </div>
          ) : (
            <section aria-label={t("title")} className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div aria-hidden="true" className="hidden gap-6 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 lg:flex">
                <span className="flex-1">{t("campaign")}</span><span className="w-44">{t("deadline")}</span><span className="w-80">{t("progress")}</span><span className="w-36" />
              </div>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {visibleCampaigns.map(campaign => (
                  <CampaignRow key={campaign.id} campaign={campaign} deleting={deletingCampaignId === campaign.id} onDelete={() => onDelete(campaign)} />
                ))}
              </ul>
            </section>
          )}
          <StageLegend />
        </>
      )}
    </div>
  );
}

function CampaignRow({ campaign, deleting, onDelete }: { campaign: CampaignSummary; deleting: boolean; onDelete: () => void }) {
  const t = useTranslations("campaigns");
  const locale = useLocale();
  const ended = (campaign.kind === "LEGACY_ARCHIVE" || Boolean(campaign.finalizedAt) || isCampaignExpired(campaign.endsAt));
  const shared = campaign.mode === "SHARED_ORGANIZATION";
  const remaining = daysLeft(campaign.endsAt);
  const counts = campaign.stageCounts;
  const total = campaign.participantCount;
  const working = counts ? (counts.answering ?? 0) : null;
  const hasStarted = counts ? total - (counts.waiting ?? 0) - (counts.closed ?? 0) > 0 : true;
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-5">
      <div className="min-w-0 flex-1 basis-64">
        <Link href={`/curator/campaigns/${campaign.id}`} className="rounded text-base font-bold text-slate-950 hover:text-portal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">{campaign.name}</Link>
        <p className="mt-0.5 text-[13px] text-slate-500">{campaign.maturityModelName} v{campaign.maturityModelVersion} · {t(campaign.kind === "LEGACY_ARCHIVE" ? "legacyArchive" : campaign.finalizedAt ? "finalizationTitle" : "teamMode")}</p>
        {counts && (counts.returned ?? 0) > 0 && <p className="mt-2"><span className="inline-flex rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-800">{t("returnedCount", { count: counts.returned })}</span></p>}
      </div>
      <div className="w-44">
        <p className={cn("text-sm font-semibold", !ended && remaining != null && remaining <= 3 ? "text-orange-800" : "text-slate-900")}>{deadlinePhrase(campaign.endsAt, undefined, t, locale)}</p>
        <p className="text-[13px] text-slate-500">{formatDateTime(campaign.endsAt, locale)}</p>
      </div>
      <div data-help-tour="campaigns-progress" className="w-full sm:w-80">
        {counts && total > 0 ? <MiniStageBar counts={counts} total={total} /> : (
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-teal-900" style={{ width: `${total ? (campaign.completedParticipantCount / total) * 100 : 0}%` }} /></div>
        )}
        <p className="mt-2 text-[13px]"><span className="text-slate-700">{t(shared ? "completionShared" : "completionIndividual", { completed: campaign.completedParticipantCount, total, working: working ?? 0 })}</span></p>
      </div>
      <div className="flex items-center gap-1 sm:w-36 sm:justify-end">
        <Link data-help-tour="campaigns-open" href={`/curator/campaigns/${campaign.id}`} className={headerButton}>{t("open")}</Link>
        {hasStarted ? <span aria-hidden="true" className="w-11" /> : (
          <button type="button" onClick={onDelete} disabled={deleting} aria-label={t("deleteNamed", { name: campaign.name })} title={t("delete")}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:opacity-50">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}

function MiniStageBar({ counts, total }: { counts: Record<string, number>; total: number }) {
  const t = useTranslations("campaigns");
  const stages = CAMPAIGN_STAGES.filter(stage => (counts[stage] ?? 0) > 0);
  const label = stages.map(stage => t("stageCount", { count: counts[stage], stage: stageLabel(stage, "SHARED_ORGANIZATION", false, t) })).join(", ");
  if (total <= ROW_BLOCK_LIMIT) {
    const blocks: CampaignStage[] = stages.flatMap(stage => Array.from({ length: counts[stage] }, () => stage));
    return (
      <div role="img" aria-label={label} className="flex h-2.5 gap-[3px]">
        {blocks.map((stage, index) => <span key={index} className={cn("flex-1 rounded-[3px]", STAGE_STYLES[stage])} />)}
      </div>
    );
  }
  return (
    <div role="img" aria-label={label} className="flex h-2.5 gap-0.5">
      {stages.map(stage => <span key={stage} className={cn("min-w-1 rounded-[3px]", STAGE_STYLES[stage])} style={{ flexGrow: counts[stage], flexBasis: 0 }} />)}
    </div>
  );
}

function StageLegend() {
  const t = useTranslations("campaigns");
  const labels: Record<CampaignStage, string> = {
    completed: t("stageCompleted"), review: t("stageReview"), returned: t("stageReturned"),
    answering: t("stageAnswering"), waiting: t("legendWaiting"), closed: t("stageClosedShared"),
  };
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-slate-600">
      {CAMPAIGN_STAGES.map(stage => <span key={stage} className="inline-flex items-center gap-1.5"><StageSwatch stage={stage} />{labels[stage]}</span>)}
    </div>
  );
}
