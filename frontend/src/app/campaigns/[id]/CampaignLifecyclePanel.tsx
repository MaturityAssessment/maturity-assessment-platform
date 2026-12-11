"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import type { CampaignDetail } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { headerButton, primaryButton } from "@/app/organization/components/OrganizationShell";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
interface ReviewTarget { assignmentId: number; organizationName: string; assessmentStatus: "DRAFT" | "PENDING_REVIEW" | "CHANGES_REQUESTED" | "COMPLETED" | null; assessmentId: number | null; unresolved: boolean; fileCount: number; blockers: string[] }
interface Preview { previewId: string; impactDigest: string; revision: number; targets: ReviewTarget[] }
export default function CampaignLifecyclePanel({ campaign, onChanged }: { campaign: CampaignDetail; onChanged: () => Promise<void> }) {
  const t = useTranslations("campaigns"), common = useTranslations("common"), errors = useTranslations("errors");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [cleanup, setCleanup] = useState(false);
  const [key, setKey] = useState("");
  const [dispositions, setDispositions] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const [done, setDone] = useState(false);
  const review = async (clean: boolean) => {
    setBusy(true); setError(null); setDone(false);
    try {
      const response = await apiClient.post<Preview>(`/api/v1/campaigns/${campaign.id}/${clean ? "cleanup-preview" : "finalization-preview"}`);
      setCleanup(clean); setPreview(response.data); setKey(crypto.randomUUID()); setDispositions({});
    } catch (failure) { setError(requestErrorKey(failure, "campaignPreview")); }
    finally { setBusy(false); }
  };
  const confirm = async () => {
    if (!preview) return;
    setBusy(true); setError(null);
    try {
      await apiClient.post(`/api/v1/campaigns/${campaign.id}/${cleanup ? "cleanup" : "finalize"}`, cleanup
        ? { previewId: preview.previewId, impactDigest: preview.impactDigest, operationKey: key }
        : { revision: preview.revision, impactDigest: preview.impactDigest, incompleteDispositions: dispositions, operationKey: key });
      await onChanged(); setPreview(null); setDone(true);
    } catch (failure) { setError(requestErrorKey(failure, "campaignSend")); }
    finally { setBusy(false); }
  };
  if (campaign.kind === "LEGACY_ARCHIVE") return null;
  return <section className="p-5 sm:p-7">
    <h2 className="font-bold">{t(campaign.finalizedAt ? "cleanupTitle" : "finalizationTitle")}</h2>
    <p className="mt-2 max-w-2xl text-sm text-slate-600">{t(campaign.finalizedAt ? "cleanupHelp" : "finalizationHelp")}</p>
    <button type="button" className={`${headerButton} mt-4`} disabled={busy} onClick={() => void review(Boolean(campaign.finalizedAt))}>{t(campaign.finalizedAt ? "reviewCleanup" : "reviewFinalization")}</button>
    {done && <p role="status" className="mt-3 text-emerald-800">{t("reviewCompleted")}</p>}
    {error && !preview && <p role="alert" className="mt-3 text-red-700">{errors(error)}</p>}
    <Modal isOpen={Boolean(preview)} onClose={() => { if (!busy) setPreview(null); }} title={t(cleanup ? "cleanupTitle" : "finalizationTitle")} maxWidth="xl" closeButtonDisabled={busy}
      footer={<div className="flex flex-wrap justify-end gap-3"><button type="button" className={headerButton} disabled={busy} onClick={() => setPreview(null)}>{common("actions.cancel")}</button><button type="button" className={primaryButton} disabled={busy || (!cleanup && preview?.targets.some(row => row.unresolved && !dispositions[row.assignmentId]))} onClick={() => void confirm()}>{t(cleanup ? "confirmCleanup" : "confirmFinalization")}</button></div>}>
      <p className="text-sm text-slate-600">{t(cleanup ? "cleanupHelp" : "finalizationHelp")}</p>
      <ul className="mt-4 space-y-3">{preview?.targets.map(row => <li key={row.assignmentId} className="rounded-lg border p-3">
        <p className="font-semibold">{row.organizationName}</p>
        <p className="text-sm text-slate-600">{row.assessmentStatus ? t(`lifecycle${row.assessmentStatus}`) : t("stageWaitingShared")}</p>
        {cleanup && <p className="text-sm">{t("cleanupFiles", { count: row.fileCount })} · {t(row.blockers.length ? "cleanupBlocked" : row.assessmentId ? "cleanupEligible" : "cleanupNoWork")}</p>}
        {row.blockers.map(blocker => <p key={blocker} className="text-sm text-amber-900">{t(blocker === "UNRESOLVED_REVIEW" ? "cleanupUnresolved" : "cleanupRetainedReference")}</p>)}
        {!cleanup && row.unresolved && <label className="mt-2 block text-sm">{t("reviewDisposition")}<select className="mt-1 min-h-11 w-full rounded border p-2" value={dispositions[row.assignmentId] ?? ""} onChange={event => setDispositions(current => ({ ...current, [row.assignmentId]: event.target.value }))}>
          <option value="">{t("chooseDisposition")}</option><option value="INCOMPLETE">{t("dispositionIncomplete")}</option><option value="UNAVAILABLE">{t("dispositionUnavailable")}</option>
        </select></label>}
      </li>)}</ul>
      {preview?.targets.length === 0 && <p className="mt-4 text-slate-600">{t("noCleanupCandidates")}</p>}
      {error && <p role="alert" className="mt-3 text-red-700">{errors(error)}</p>}
    </Modal>
  </section>;
}
