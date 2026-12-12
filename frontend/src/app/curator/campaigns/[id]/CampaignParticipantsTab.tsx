"use client";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import type { CampaignDetail, CampaignParticipant } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { headerButton } from "@/app/organization/components/OrganizationShell";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { CAMPAIGN_STAGES, needsAttention, participantStage, stageLabel, targetName, type CampaignStage } from "../campaignStages";
export type ParticipantFilter = "all" | "removed" | "attention" | CampaignStage;

/** Cards keep roster actions visible on narrow screens. Removed work is a separate view. */
export default function CampaignParticipantsTab({ campaign, ended, filter, onFilter, onShowResults, onChanged }: {
  campaign: CampaignDetail; ended: boolean; filter: ParticipantFilter; onFilter: (filter: ParticipantFilter) => void;
  issuingParticipantId: number | null; copiedParticipantId: number | null; onCopyInvitation: (id: number) => void;
  onShowResults: () => void; onChanged: () => Promise<void>;
}) {
  const t = useTranslations("campaigns"), common = useTranslations("common"), errors = useTranslations("errors");
  const [query, setQuery] = useState("");
  const [review, setReview] = useState<CampaignParticipant | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const readOnly = campaign.kind === "LEGACY_ARCHIVE" || Boolean(campaign.finalizedAt);
  const rows = useMemo(() => campaign.participants.filter(p =>
    (filter === "removed" ? p.included === false : p.included !== false && (filter === "all" || (filter === "attention" ? needsAttention(p, ended) : participantStage(p) === filter)))
    && targetName(p, t).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [campaign.participants, filter, ended, query, t]);
  const action = async () => {
    if (!review) return;
    setBusy(true); setError(null);
    try {
      if (review.included === false) await apiClient.post(`/api/v1/campaigns/${campaign.id}/assignments`, { organizationIds: [review.organizationId], revision: campaign.managementRevision });
      else await apiClient.post(`/api/v1/campaigns/${campaign.id}/assignments/${review.id}/remove`, { revision: campaign.managementRevision });
      await onChanged(); setReview(null);
    } catch (failure) { setError(requestErrorKey(failure, "campaignSend")); }
    finally { setBusy(false); }
  };
  return <section id="campaign-panel-participants" role="tabpanel" aria-labelledby="campaign-tab-participants" className="space-y-4">
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("filterStage")}>
      {(["all", "removed", "attention", ...CAMPAIGN_STAGES] as ParticipantFilter[]).map(id => <button key={id} type="button" className={headerButton} aria-pressed={filter === id} onClick={() => onFilter(id)}>
        {id === "all" ? t("includedOrganizations") : id === "removed" ? t("removedOrganizations") : id === "attention" ? t("needsAttention") : stageLabel(id, "SHARED_ORGANIZATION", ended, t)}
      </button>)}
    </div>
    <label className="block text-sm font-semibold">{t("searchOrganizations")}<input type="search" value={query} onChange={e => setQuery(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border p-3" /></label>
    <div className="grid gap-3 md:grid-cols-2">
      {rows.map(p => <article key={p.id} className="rounded-xl border bg-white p-4">
        <h3 className="break-words font-semibold">{targetName(p, t)} {p.organizationClosed && <span className="text-sm text-slate-500">{t("organizationClosed")}</span>}</h3>
        {campaign.kind === "LEGACY_ARCHIVE" && <p className="text-sm text-slate-500">{t(p.historicalTargetUnresolved ? "unresolvedHistoricalTarget" : "historicalEntry", { id: p.id })}</p>}
        <p className="mt-1 text-sm text-slate-600">{p.included === false ? t("removedOrganizations") : stageLabel(participantStage(p), "SHARED_ORGANIZATION", ended, t)}</p>
        {p.retainedWork && p.invitationStatus === "PENDING" && <p className="mt-2 text-sm text-amber-900">{t("restorationHelp")}</p>}
        {p.cleanedAt && <p className="mt-2 text-sm text-slate-500">{t("cleanedWork")}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {!readOnly && (!p.organizationClosed || p.included !== false) && <button type="button" className={headerButton} onClick={() => { setError(null); setReview(p); }}>{t(p.included === false ? "reinviteOrganization" : "removeOrganization")}</button>}
          {p.included !== false && participantStage(p) === "completed" && <button type="button" className={headerButton} onClick={onShowResults}>{t("seeResult")}</button>}
        </div>
      </article>)}
    </div>
    {!rows.length && <p className="p-6 text-center text-slate-500">{t("noFilteredParticipants")}</p>}
    <Modal isOpen={Boolean(review)} onClose={() => { if (!busy) setReview(null); }} title={t(review?.included === false ? "reinviteOrganization" : "removeOrganization")} maxWidth="md" closeButtonDisabled={busy}
      footer={<div className="flex flex-wrap justify-end gap-3"><button type="button" className={headerButton} disabled={busy} onClick={() => setReview(null)}>{common("actions.cancel")}</button><button type="button" className={headerButton} disabled={busy} onClick={() => void action()}>{t(review?.included === false ? "reinviteOrganization" : "removeOrganization")}</button></div>}>
      <p className="font-semibold">{review && targetName(review, t)}</p>
      <p className="mt-3 text-sm">{t(review?.included === false ? "restorationHelp" : "removalHelp")}</p>
      {error && <p role="alert" className="mt-3 text-red-700">{errors(error)}</p>}
    </Modal>
  </section>;
}
