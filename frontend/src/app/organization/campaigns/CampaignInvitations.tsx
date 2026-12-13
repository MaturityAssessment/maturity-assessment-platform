"use client";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import DecisionAlert from "../components/DecisionAlert";
import { formatShortDate } from "../organizationView";
import { campaignSource, rowAction } from "./CampaignList";
import type { OrganizationCampaign } from "./campaignParticipation";

const EXPANDED_KEY = "organization.campaignInvitations.expanded";

/** Invitations waiting for an administrator: one amber line that unfolds the list in place; the choice is remembered. */
export default function CampaignInvitations({ campaigns, selected, onOpen, tourTarget }: {
  campaigns: OrganizationCampaign[]; selected: OrganizationCampaign | null; onOpen: (campaign: OrganizationCampaign) => void;
  tourTarget?: string;
}) {
  const t = useTranslations("participation");
  const format = useFormatter();
  const decide = campaigns.some(campaign => campaign.canDecide);
  return <DecisionAlert id="campaign-invitations" storageKey={EXPANDED_KEY} tourTarget={tourTarget}
    title={t(decide ? "invitationsTitle" : "invitationsTitleReadOnly", { count: campaigns.length })}
    description={decide ? t("firstReplyBy", { date: formatShortDate(campaigns[0].endsAt, format) }) : t("invited")}
    showLabel={t("showInvitations")}>
    {campaigns.map(campaign => <CampaignInvitationRow key={campaign.assignmentId} campaign={campaign}
      selected={selected?.assignmentId === campaign.assignmentId} onOpen={onOpen} />)}
  </DecisionAlert>;
}

/** The same campaign row in both tabs and among mixed Overview notices. */
export function CampaignInvitationRow({ campaign, selected, onOpen }: {
  campaign: OrganizationCampaign; selected: boolean; onOpen: (campaign: OrganizationCampaign) => void;
}) {
  const t = useTranslations("participation");
  const format = useFormatter();
  return <li className={`flex flex-col gap-1 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-6 sm:py-2.5 sm:pl-[3.75rem] sm:pr-5 ${selected ? "bg-indigo-50/70" : ""}`}>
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
  </li>;
}
