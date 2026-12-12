"use client";
import { useState } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight, ChevronDown, ChevronRight, ChevronUp, Search } from "lucide-react";
import { daysLeft } from "@/app/curator/campaigns/[id]/campaignFormat";
import { formatShortDate } from "../organizationView";
import { campaignAssessmentAction, campaignAssessmentHref, campaignGroup, campaignMatches, campaignStatusKey, type CampaignGroup, type OrganizationCampaign } from "./campaignParticipation";

/** Text action used on rows: one per row, same colour, arrow after the label. */
export const rowAction = "inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 -mx-2.5 text-sm font-semibold text-portal-700 transition hover:bg-portal-50 hover:text-portal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300";

const LIST_GROUPS = ["ongoing", "completed", "inactive"] as const;
const GROUP_LABEL = { ongoing: "ongoing", completed: "completed", inactive: "notTakingPart" } as const;
const GROUP_DOT = { ongoing: "bg-indigo-400", completed: "bg-emerald-400", inactive: "bg-slate-300" } as const;
const COLUMNS = "xl:grid xl:grid-cols-[minmax(0,1fr)_11.5rem_9.5rem_14rem] xl:items-center xl:gap-5";

export function campaignSource(campaign: OrganizationCampaign) {
  return [campaign.organizerOrganizationName, `${campaign.maturityModelName} v${campaign.maturityModelVersion}`].filter(Boolean).join(" · ");
}

/** The participation's state as a coloured dot and a word. */
export function CampaignStatus({ campaign }: { campaign: OrganizationCampaign }) {
  const t = useTranslations("participation");
  const key = campaignStatusKey(campaign);
  const tone = key === "assessmentStatus.DRAFT" ? ["bg-indigo-500", "text-indigo-800"]
    : key === "assessmentStatus.CHANGES_REQUESTED" || key === "invited" || key === "reacceptance" ? ["bg-amber-500", "text-amber-800"]
      : key === "assessmentStatus.COMPLETED" ? ["bg-emerald-500", "text-emerald-700"] : ["bg-slate-400", "text-slate-700"];
  return <span className={`inline-flex items-center gap-2 text-sm font-medium ${tone[1]}`}><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${tone[0]}`} />{t(key)}</span>;
}

function CampaignDeadline({ endsAt }: { endsAt: string }) {
  const t = useTranslations("campaigns");
  const format = useFormatter();
  const end = Date.parse(endsAt);
  const days = daysLeft(endsAt);
  if (days === null) return <p className="text-sm text-slate-700">{t("noDeadline")}</p>;
  if (end <= Date.now()) return <p className="text-sm text-slate-700">{t("deadlineEnded", { date: formatShortDate(endsAt, format) })}</p>;
  const phrase = days <= 1 ? t(new Date(end).toDateString() === new Date().toDateString() ? "endsToday" : "endsTomorrow") : t("endsInDays", { days });
  return <p className="text-sm leading-5"><span className="text-slate-900">{formatShortDate(endsAt, format)}</span><span className={`block text-[13px] font-medium ${days <= 14 ? "text-amber-700" : "text-slate-500"}`}>{phrase}</span></p>;
}

function CampaignRow({ campaign, selected, onOpen }: { campaign: OrganizationCampaign; selected: boolean; onOpen: (campaign: OrganizationCampaign) => void }) {
  const t = useTranslations("participation");
  const href = campaignAssessmentHref(campaign);
  const muted = campaignGroup(campaign) === "inactive";
  return <li className={`px-4 py-3.5 sm:px-5 ${COLUMNS} ${selected ? "bg-indigo-50/70" : ""}`}>
    <div className="min-w-0">
      <button type="button" onClick={() => onOpen(campaign)} className={`break-words rounded text-left text-[15px] font-semibold leading-snug hover:text-portal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 ${muted ? "text-slate-500" : "text-slate-900"}`}>{campaign.name}</button>
      <p className="mt-0.5 break-words text-[13px] text-slate-500">{campaignSource(campaign)}</p>
    </div>
    <div className="mt-2 xl:mt-0"><CampaignStatus campaign={campaign} /></div>
    <div className="mt-1 xl:mt-0"><CampaignDeadline endsAt={campaign.endsAt} /></div>
    <div className="mt-1.5 xl:mt-0 xl:text-right">
      {href
        ? <Link href={href} className={rowAction}>{t(campaignAssessmentAction(campaign))}<ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
        : <button type="button" onClick={() => onOpen(campaign)} aria-label={`${t("viewCampaign")}: ${campaign.name}`} className="-mx-2.5 inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button>}
    </div>
  </li>;
}

/** Campaigns the organization takes part in, grouped by state under quiet label rows. */
export default function CampaignList({ groups, selected, onOpen }: {
  groups: Record<CampaignGroup, OrganizationCampaign[]>; selected: OrganizationCampaign | null; onOpen: (campaign: OrganizationCampaign) => void;
}) {
  const t = useTranslations("participation");
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const searching = query.trim() !== "";
  const visible = Object.fromEntries(LIST_GROUPS.map(group => [group, groups[group].filter(campaign => campaignMatches(campaign, query))])) as Record<typeof LIST_GROUPS[number], OrganizationCampaign[]>;
  const shown = LIST_GROUPS.filter(group => visible[group].length);
  return <section aria-label={t("listLabel")} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div className="p-4 sm:px-5">
      <label className="relative block w-full sm:w-80">
        <span className="sr-only">{t("search")}</span>
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t("search")} className="min-h-11 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
      </label>
    </div>
    {shown.length ? <>
      <div aria-hidden="true" className={`hidden border-b border-slate-200 px-5 pb-2 text-xs font-semibold text-slate-500 ${COLUMNS}`}><span>{t("campaign")}</span><span>{t("ourAssessment")}</span><span>{t("deadlineColumn")}</span><span /></div>
      {shown.map((group, index) => {
        const folded = group === "inactive" && !showInactive && !searching;
        return <section key={group} aria-labelledby={`campaign-group-${group}`}>
          <div className={`flex min-h-10 items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 sm:px-5 ${index ? "border-t" : ""}`}>
            <h3 id={`campaign-group-${group}`} className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-600">
              <span aria-hidden="true" className={`h-[7px] w-[7px] rounded-full ${GROUP_DOT[group]}`} />{t(GROUP_LABEL[group])}<span className="font-medium text-slate-400">{visible[group].length}</span>
            </h3>
            {group === "inactive" && !searching && <button type="button" aria-expanded={!folded} aria-controls="campaign-group-inactive-list" onClick={() => setShowInactive(value => !value)}
              className="-mr-1.5 inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-[13px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
              {t(folded ? "show" : "hide")}{folded ? <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" /> : <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />}
            </button>}
          </div>
          {!folded && <ul id={`campaign-group-${group}-list`} className="divide-y divide-slate-100">
            {visible[group].map(campaign => <CampaignRow key={campaign.assignmentId} campaign={campaign} selected={selected?.assignmentId === campaign.assignmentId} onOpen={onOpen} />)}
          </ul>}
        </section>;
      })}
    </> : <p className="border-t border-slate-100 p-8 text-center text-slate-600">{t("noMatches")}</p>}
  </section>;
}
