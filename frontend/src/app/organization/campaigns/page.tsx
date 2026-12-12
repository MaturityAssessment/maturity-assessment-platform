"use client";
import { Suspense, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import OrganizationShell, { headerButton, Notice } from "../components/OrganizationShell";
import useOrganizationCampaigns from "./useOrganizationCampaigns";
import CampaignInvitations from "./CampaignInvitations";
import CampaignList from "./CampaignList";
import CampaignPanel, { type CampaignSelection } from "./CampaignPanel";
import { campaignHref, groupCampaigns, type OrganizationCampaign } from "./campaignParticipation";

function CampaignsContent() {
  const t = useTranslations("participation");
  const errors = useTranslations("errors");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { campaigns, loading, error, reload } = useOrganizationCampaigns();
  const groups = useMemo(() => groupCampaigns(campaigns), [campaigns]);
  const campaignId = Number(params.get("campaign"));
  const selection: CampaignSelection | null = campaignId > 0 ? { id: campaignId, assignmentId: Number(params.get("assignmentId")) || null } : null;
  const selected = selection ? campaigns.find(c => c.id === selection.id && (!selection.assignmentId || c.assignmentId === selection.assignmentId)) ?? null : null;
  const open = (campaign: OrganizationCampaign) => router.replace(campaignHref(campaign.id, campaign.assignmentId), { scroll: false });
  const close = () => router.replace(pathname, { scroll: false });
  const listed = groups.ongoing.length + groups.completed.length + groups.inactive.length;

  return <OrganizationShell tab="campaigns" subtitle={t("subtitle")}>
    {loading && !campaigns.length ? <p role="status" className="py-12 text-center text-slate-500">{t("loading")}</p>
      : error && !campaigns.length ? <><Notice tone="error">{errors(error)}</Notice><button className={headerButton} onClick={() => void reload()}>{t("retry")}</button></>
        : campaigns.length ? <div className="space-y-4">
          {groups.invitation.length > 0 && <CampaignInvitations campaigns={groups.invitation} selected={selected} onOpen={open} />}
          {listed > 0 && <CampaignList groups={groups} selected={selected} onOpen={open} />}
        </div>
          : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">{t("empty")}</p>}
    <CampaignPanel selection={selection} campaigns={campaigns} onClose={close} onChanged={reload} />
  </OrganizationShell>;
}

export default function OrganizationCampaignsPage() {
  return <Suspense fallback={null}><CampaignsContent /></Suspense>;
}
