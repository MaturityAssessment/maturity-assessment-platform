"use client";
import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, ClipboardList, Mail, MinusCircle, X } from "lucide-react";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { headerButton, Notice, primaryButton } from "../components/OrganizationShell";
import { CampaignStatus } from "./CampaignList";
import useOrganizationCampaigns from "./useOrganizationCampaigns";
import { campaignAssessmentAction, campaignAssessmentHref, campaignGroup, participationKey, type CampaignGroup, type OrganizationCampaign } from "./campaignParticipation";

export type CampaignSelection = { id: number; assignmentId: number | null };

const GROUP_ICON: Record<CampaignGroup, [typeof Mail, string]> = {
  invitation: [Mail, "bg-amber-100 text-amber-700"], ongoing: [ClipboardList, "bg-indigo-50 text-indigo-700"],
  completed: [CheckCircle2, "bg-emerald-50 text-emerald-700"], inactive: [MinusCircle, "bg-slate-100 text-slate-500"],
};

function Section({ title, first = false, children }: { title: string; first?: boolean; children: ReactNode }) {
  return <section className={first ? "pt-5" : "mt-5 border-t border-slate-100 pt-5"}><h3 className="mb-2.5 text-sm font-bold text-slate-900">{title}</h3>{children}</section>;
}

function CampaignContent({ campaign: c, onClose, onChanged }: { campaign: OrganizationCampaign; onClose: () => void; onChanged: () => Promise<void> }) {
  const t = useTranslations("participation");
  const errors = useTranslations("errors");
  const common = useTranslations("common");
  const format = useFormatter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const group = campaignGroup(c);
  const [Icon, iconTone] = GROUP_ICON[group];
  const href = campaignAssessmentHref(c);
  const expired = Date.parse(c.endsAt) <= Date.now();
  const answered = c.answeredQuestionCount != null && c.totalQuestionCount && c.assessmentStatus !== "COMPLETED"
    ? Math.max(0, Math.min(c.totalQuestionCount, c.answeredQuestionCount)) : null;
  const help = c.canDecide ? (c.retainedWork ? "reacceptanceHelp" : expired ? "expiredInvitation" : "invitationHelp")
    : c.assessmentStatus ? null : c.retainedWork ? "assessmentUnavailable" : group === "inactive" ? null : "notStarted";
  const decide = async (accept: boolean) => {
    setBusy(true); setError(null);
    try {
      await apiClient.post(`/api/v1/campaign-assignments/${c.assignmentId}/${accept ? "accept" : "decline"}`, { invitationRound: c.invitationRound });
      await onChanged();
    } catch (failure) { setError(requestErrorKey(failure, "campaignDecisionFailed")); }
    finally { setBusy(false); }
  };
  const footer = c.canDecide || href || c.reportPublishedAt;

  return <>
    <div className="flex items-start justify-between gap-3 border-b border-slate-200 py-5 pl-4 pr-2 sm:pl-6 sm:pr-3.5">
      <div className="flex min-w-0 items-start gap-3.5">
        <span aria-hidden="true" className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${iconTone}`}><Icon className="h-[22px] w-[22px]" /></span>
        <div className="min-w-0">
          <DialogTitle as="h2" className="break-words text-lg font-bold leading-snug text-slate-950 sm:text-xl">{c.name}</DialogTitle>
          <p className="mt-0.5 text-sm text-slate-600">{[t(`status.${c.status}`), c.organizerOrganizationName].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <button type="button" onClick={onClose} aria-label={common("closeModal")} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"><X aria-hidden="true" className="h-5 w-5" /></button>
    </div>

    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-6">
      <Section title={t("ourAssessment")} first>
        <CampaignStatus campaign={c} />
        {answered !== null && <div className="mt-2.5">
          <p className="text-[13px] text-slate-500">{t("questionsAnswered", { answered, total: c.totalQuestionCount! })}</p>
          <div role="progressbar" aria-label={t("assessmentProgress")} aria-valuenow={answered} aria-valuemin={0} aria-valuemax={c.totalQuestionCount!} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <span className="block h-full rounded-full bg-portal-600" style={{ width: `${answered / c.totalQuestionCount! * 100}%` }} />
          </div>
        </div>}
        {help && <p className="mt-2 text-sm leading-6 text-slate-600">{t(help)}</p>}
      </Section>

      <Section title={t("about")}>
        {c.description && <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{c.description}</p>}
        <dl className="mt-2.5 text-sm">
          {([
            ["organizer", [c.organizerName, c.organizerOrganizationName].filter(Boolean).join(" · ") || t("organizerUnavailable")],
            ["model", <Link key="model" href={`/maturity-models/${c.maturityModelId}`} className="font-semibold text-portal-700 hover:underline">{c.maturityModelName} v{c.maturityModelVersion}</Link>],
            ["submissionDeadline", format.dateTime(new Date(c.endsAt), { dateStyle: "long", timeStyle: "short" })],
            ["participation", t(participationKey(c))],
          ] as const).map(([label, value]) => <div key={label} className="grid gap-0.5 py-1.5 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-3">
            <dt className="text-slate-500">{t(label)}</dt><dd className="break-words font-medium text-slate-900">{value}</dd>
          </div>)}
        </dl>
        {c.status === "REVIEW" && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t("reviewHelp")}</p>}
      </Section>

      {c.targetProfile && <Section title={`${t("requirements")}: ${c.targetProfile.name}`}>
        {c.targetProfile.description && <p className="text-sm leading-6 text-slate-600">{c.targetProfile.description}</p>}
        <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium text-slate-700">
          {c.targetProfile.requirements.map((requirement, index) => <li key={index}>{requirement.moduleCode || requirement.dimensionCode || requirement.elementType}: {format.number(requirement.minimumScore, { style: "percent", maximumFractionDigits: 0 })}</li>)}
        </ul>
      </Section>}

      <Section title={t("campaignReport")}>
        <p className="text-sm leading-6 text-slate-600">{t(c.reportPublishedAt ? "reportHelp" : "awaitingPublication")}</p>
        {c.reportPublishedAt && <p className="mt-1 text-xs text-slate-500">{t("publishedOn", { date: format.dateTime(new Date(c.reportPublishedAt), { dateStyle: "medium" }) })}</p>}
      </Section>
    </div>

    {footer && <div className="border-t border-slate-200 px-4 py-3.5 sm:px-6">
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{errors(error)}</p>}
      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:flex-wrap sm:justify-end">
        {c.canDecide ? <>
          <button type="button" className={headerButton} disabled={busy} onClick={() => void decide(false)}>{t("decline")}</button>
          <button type="button" className={primaryButton} disabled={busy || (expired && !c.retainedWork)} onClick={() => void decide(true)}>{t("accept")}</button>
        </> : <>
          {c.reportPublishedAt && <Link href={`/reports/campaigns/${c.id}`} className={headerButton}>{t("viewReport")}</Link>}
          {href && <Link href={href} className={primaryButton}>{t(campaignAssessmentAction(c))}</Link>}
        </>}
      </div>
    </div>}
  </>;
}

/** Campaign details in a side panel over the list; it shows the same content as the former campaign page. */
export default function CampaignPanel({ selection, campaigns, onClose, onChanged }: {
  selection: CampaignSelection | null; campaigns: OrganizationCampaign[]; onClose: () => void; onChanged: () => Promise<void>;
}) {
  const t = useTranslations("participation");
  const loadingText = useTranslations("campaigns");
  const errors = useTranslations("errors");
  const common = useTranslations("common");
  // The list has no question counts, so the panel also loads the campaign itself.
  const detail = useOrganizationCampaigns(selection ? String(selection.id) : undefined, selection?.assignmentId ? String(selection.assignmentId) : null, !selection);
  const matches = (campaign: OrganizationCampaign) => !!selection && campaign.id === selection.id && (!selection.assignmentId || campaign.assignmentId === selection.assignmentId);
  const current = detail.campaigns.find(matches) ?? campaigns.find(matches);
  const last = useRef<OrganizationCampaign | null>(null);
  if (current) last.current = current;
  const shown = selection ? current : last.current; // keeps the content while the panel closes
  // Cached data must not expose invitation actions while fresh details are loading or unavailable.
  const ready = !detail.loading && !detail.error;
  const changed = async () => { await Promise.all([detail.reload(), onChanged()]); };

  return <Dialog open={!!selection} onClose={onClose} className="relative z-50">
    <DialogBackdrop transition className="fixed inset-0 bg-slate-900/30 transition-opacity duration-200 data-[closed]:opacity-0 motion-reduce:transition-none" />
    <div className="fixed inset-0 flex justify-end">
      <DialogPanel transition className="flex h-full w-full flex-col bg-white shadow-2xl transition duration-200 ease-out data-[closed]:translate-x-8 data-[closed]:opacity-0 motion-reduce:transition-none sm:w-[32.5rem]">
        {shown && ready ? <CampaignContent key={shown.assignmentId} campaign={shown} onClose={onClose} onChanged={changed} />
          : <div className="flex flex-1 flex-col p-6">
            <div className="flex items-center justify-between gap-3">
              <DialogTitle as="h2" className="break-words text-lg font-bold text-slate-950">{shown?.name ?? t("campaign")}</DialogTitle>
              <button type="button" onClick={onClose} aria-label={common("closeModal")} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X aria-hidden="true" className="h-5 w-5" /></button>
            </div>
            <div className="mt-4">{detail.loading ? <p role="status" className="text-slate-500">{loadingText("loadingDetail")}</p> : <>
              <Notice tone="error">{errors(detail.error ?? "campaignLoadDetail")}</Notice>
              <button type="button" className={headerButton} onClick={() => void changed()}>{t("retry")}</button>
            </>}</div>
          </div>}
      </DialogPanel>
    </div>
  </Dialog>;
}
