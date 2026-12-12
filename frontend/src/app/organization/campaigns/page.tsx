"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import OrganizationShell, { headerButton, Notice } from "../components/OrganizationShell";
import useOrganizationCampaigns from "./useOrganizationCampaigns";
import CampaignParticipationCard from "./CampaignParticipationCard";
import { campaignFinished } from "./campaignParticipation";

export default function OrganizationCampaignsPage() {
  const t = useTranslations("participation");
  const errors = useTranslations("errors");
  const { campaigns, loading, error, reload } = useOrganizationCampaigns();
  const [filter, setFilter] = useState<"ongoing" | "completed" | "all">("ongoing");
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const visible = campaigns.filter(c => (filter === "all" || campaignFinished(c) === (filter === "completed"))
    && (!normalized || [c.name, c.maturityModelName, c.organizerName, c.organizerOrganizationName].some(value => value?.toLocaleLowerCase().includes(normalized))));
  return <OrganizationShell tab="campaigns" subtitle={t("subtitle")}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div role="group" aria-label={t("filterCampaigns")} className="flex flex-wrap gap-2">
        {(["ongoing", "completed", "all"] as const).map(value => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`${headerButton} ${filter === value ? "border-indigo-300 bg-indigo-50 text-indigo-800" : ""}`}>{t(value)}</button>)}
      </div>
      <label className="w-full sm:w-72"><span className="sr-only">{t("search")}</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t("search")} className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" /></label>
    </div>
    {loading ? <p role="status" className="py-12 text-center text-slate-500">{t("loading")}</p> : error ? <><Notice tone="error">{errors(error)}</Notice><button className={headerButton} onClick={() => void reload()}>{t("retry")}</button></> : visible.length ? <div className="space-y-4">{visible.map(campaign => <CampaignParticipationCard key={campaign.assignmentId} campaign={campaign} onChanged={reload} />)}</div> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">{t(campaigns.length ? "noMatches" : "empty")}</p>}
  </OrganizationShell>;
}
