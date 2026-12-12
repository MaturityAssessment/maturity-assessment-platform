"use client";
import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight, ChevronDown, ChevronUp, Mail } from "lucide-react";
import { formatShortDate } from "../organizationView";
import { campaignSource, rowAction } from "./CampaignList";
import type { OrganizationCampaign } from "./campaignParticipation";

const EXPANDED_KEY = "organization.campaignInvitations.expanded";

/** Invitations waiting for an administrator: one amber line that unfolds the list in place; the choice is remembered. */
export default function CampaignInvitations({ campaigns, selected, onOpen }: {
  campaigns: OrganizationCampaign[]; selected: OrganizationCampaign | null; onOpen: (campaign: OrganizationCampaign) => void;
}) {
  const t = useTranslations("participation");
  const format = useFormatter();
  const [expanded, setExpanded] = useState(true);
  useEffect(() => { if (window.localStorage.getItem(EXPANDED_KEY) === "false") setExpanded(false); }, []);
  const toggle = () => setExpanded(value => {
    window.localStorage.setItem(EXPANDED_KEY, String(!value));
    return !value;
  });
  const decide = campaigns.some(campaign => campaign.canDecide);
  return <section aria-labelledby="campaign-invitations" className="rounded-xl border border-amber-300 bg-amber-50">
    <div className="flex items-start gap-3 py-2 pl-3.5 pr-2.5 sm:items-center">
      <span aria-hidden="true" className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 sm:mt-0"><Mail className="h-[18px] w-[18px] text-amber-700" /></span>
      <div className="min-w-0 flex-1">
        <h2 id="campaign-invitations" className="text-[15px] font-semibold leading-snug text-amber-900">{t(decide ? "invitationsTitle" : "invitationsTitleReadOnly", { count: campaigns.length })}</h2>
        <p className="text-sm text-amber-800">{decide ? t("firstReplyBy", { date: formatShortDate(campaigns[0].endsAt, format) }) : t("invited")}</p>
      </div>
      <button type="button" aria-expanded={expanded} aria-controls="campaign-invitations-list" onClick={toggle}
        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
        {expanded ? t("hide") : <><span className="sm:hidden">{t("show")}</span><span className="hidden sm:inline">{t("showInvitations")}</span></>}
        {expanded ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
      </button>
    </div>
    {expanded && <ul id="campaign-invitations-list" className="divide-y divide-slate-100 overflow-hidden rounded-b-xl border-t border-amber-200 bg-white">
      {campaigns.map(campaign => <li key={campaign.assignmentId} className={`flex flex-col gap-1 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-6 sm:py-2.5 sm:pl-[3.75rem] sm:pr-5 ${selected?.assignmentId === campaign.assignmentId ? "bg-indigo-50/70" : ""}`}>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold leading-snug text-slate-900">{campaign.name}</p>
          <p className="mt-0.5 break-words text-[13px] text-slate-500">{campaignSource(campaign)}</p>
        </div>
        <div className="flex items-center justify-between gap-4 sm:contents">
          <p className="text-sm text-slate-700 sm:w-40">{t("replyBy", { date: formatShortDate(campaign.endsAt, format) })}</p>
          <button type="button" onClick={() => onOpen(campaign)} aria-label={`${t(campaign.canDecide ? "review" : "view")}: ${campaign.name}`} className={`${rowAction} sm:ml-auto`}>
            {t(campaign.canDecide ? "review" : "view")}<ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </li>)}
    </ul>}
  </section>;
}
