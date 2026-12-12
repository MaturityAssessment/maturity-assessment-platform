"use client";
import { useState } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { headerButton, primaryButton } from "../components/OrganizationShell";
import { campaignAssessmentAction, campaignAssessmentHref, campaignHref, participationKey, type OrganizationCampaign } from "./campaignParticipation";

export function CampaignState({ campaign }: { campaign: OrganizationCampaign }) {
  const t = useTranslations("participation");
  return <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">{t(`status.${campaign.status}`)}</span>;
}

export function CampaignAssessmentLink({ campaign }: { campaign: OrganizationCampaign }) {
  const t = useTranslations("participation");
  const href = campaignAssessmentHref(campaign);
  return href ? <Link href={href} className={primaryButton}>{t(campaignAssessmentAction(campaign))}</Link> : null;
}

export function CampaignAssessmentProgress({ campaign }: { campaign: OrganizationCampaign }) {
  const t = useTranslations("participation");
  if (campaign.answeredQuestionCount == null || !campaign.totalQuestionCount || campaign.assessmentStatus === "COMPLETED") return null;
  const answered = Math.max(0, Math.min(campaign.totalQuestionCount, campaign.answeredQuestionCount));
  return <div className="mt-4 max-w-md"><p className="mb-2 text-sm text-slate-600">{t("questionsAnswered", { answered, total: campaign.totalQuestionCount })}</p><div role="progressbar" aria-label={t("assessmentProgress")} aria-valuenow={answered} aria-valuemin={0} aria-valuemax={campaign.totalQuestionCount} className="h-2 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-600" style={{ width: `${answered / campaign.totalQuestionCount * 100}%` }} /></div></div>;
}

export function CampaignDecision({ campaign, onChanged }: { campaign: OrganizationCampaign; onChanged: () => Promise<void> }) {
  const t = useTranslations("participation");
  const errors = useTranslations("errors");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  if (!campaign.canDecide) return null;
  const expired = Date.parse(campaign.endsAt) <= Date.now();
  const decide = async (accept: boolean) => {
    setBusy(true); setError(null);
    try {
      await apiClient.post(`/api/v1/campaign-assignments/${campaign.assignmentId}/${accept ? "accept" : "decline"}`, { invitationRound: campaign.invitationRound });
      await onChanged();
    } catch (failure) { setError(requestErrorKey(failure, "campaignDecisionFailed")); }
    finally { setBusy(false); }
  };
  return <div className="mt-4 space-y-3">
    <p className="text-sm text-slate-600">{t(campaign.retainedWork ? "reacceptanceHelp" : expired ? "expiredInvitation" : "invitationHelp")}</p>
    <div className="flex flex-wrap gap-3">
      <button type="button" className={primaryButton} disabled={busy || (expired && !campaign.retainedWork)} onClick={() => void decide(true)}>{t("accept")}</button>
      <button type="button" className={headerButton} disabled={busy} onClick={() => void decide(false)}>{t("decline")}</button>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{errors(error)}</p>}
  </div>;
}

export default function CampaignParticipationCard({ campaign, onChanged }: { campaign: OrganizationCampaign; onChanged: () => Promise<void> }) {
  const t = useTranslations("participation");
  const format = useFormatter();
  return <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="break-words text-lg font-bold text-slate-950"><Link className="rounded hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300" href={campaignHref(campaign.id, campaign.assignmentId)}>{campaign.name}</Link></h2>
        <p className="mt-1 text-sm text-slate-600">{campaign.maturityModelName} v{campaign.maturityModelVersion}</p>
      </div>
      <CampaignState campaign={campaign} />
    </div>
    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <div><dt className="text-slate-500">{t("submissionDeadline")}</dt><dd className="mt-1 font-medium text-slate-900">{format.dateTime(new Date(campaign.endsAt), { dateStyle: "medium" })}</dd></div>
      <div><dt className="text-slate-500">{t("ourAssessment")}</dt><dd className="mt-1 font-medium text-slate-900">{campaign.assessmentStatus ? t(`assessmentStatus.${campaign.assessmentStatus}`) : t(participationKey(campaign))}</dd></div>
      <div><dt className="text-slate-500">{t("campaignReport")}</dt><dd className="mt-1">{campaign.reportPublishedAt ? <Link className="font-semibold text-indigo-700 hover:underline" href={`/reports/campaigns/${campaign.id}`}>{t("viewReport")}</Link> : <span className="text-slate-600">{t("awaitingPublication")}</span>}</dd></div>
    </dl>
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <CampaignAssessmentLink campaign={campaign} />
      <Link href={campaignHref(campaign.id, campaign.assignmentId)} className={headerButton}>{t("viewCampaign")}</Link>
      {!campaign.included && <span className="text-sm text-slate-600">{t("removed")}</span>}
    </div>
    <CampaignDecision campaign={campaign} onChanged={onChanged} />
  </article>;
}
