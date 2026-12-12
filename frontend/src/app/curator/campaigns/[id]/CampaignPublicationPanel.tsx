"use client";
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import type { CampaignDetail } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { headerButton, primaryButton } from "@/app/organization/components/OrganizationShell";
import PublicCampaignReportView, { type PublicCampaignReport } from "@/components/campaigns/PublicCampaignReportView";

export default function CampaignPublicationPanel({ campaign }: { campaign: CampaignDetail }) {
  const t = useTranslations("participation");
  const [report, setReport] = useState<PublicCampaignReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const eligible = Boolean(campaign.finalizedAt) || campaign.kind === "LEGACY_ARCHIVE";
  const preview = async () => {
    setBusy(true); setError(false);
    try { const response = await apiClient.get<PublicCampaignReport>(`/api/v1/campaigns/${campaign.id}/publication-preview`); setReport(response.data); setOpen(true); }
    catch { setError(true); } finally { setBusy(false); }
  };
  const publish = async () => {
    setBusy(true); setError(false);
    try { const response = await apiClient.post<PublicCampaignReport>(`/api/v1/campaigns/${campaign.id}/publication`, { revision: campaign.managementRevision }); setReport(response.data); setOpen(false); }
    catch { setError(true); } finally { setBusy(false); }
  };
  return <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="campaign-publication">
    <h2 id="campaign-publication" className="text-lg font-bold text-slate-950">{t("campaignReport")}</h2><p className="mt-2 text-sm text-slate-600">{t(eligible ? "publicationHelp" : "finalizeBeforePublishing")}</p>
    <div className="mt-4 flex flex-wrap gap-3"><button type="button" className={headerButton} disabled={!eligible || busy} onClick={() => void preview()}>{t("reviewPublication")}</button>{report?.publishedAt && <Link className={primaryButton} href={`/reports/campaigns/${campaign.id}`}>{t("viewReport")}</Link>}</div>
    {report?.publishedAt && <p role="status" className="mt-3 text-sm text-emerald-800">{t("reportPublished")}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{t("publicationFailed")}</p>}
    <Modal className="max-h-[calc(100dvh-2rem)] overflow-y-auto" isOpen={open} onClose={() => { if (!busy) setOpen(false); }} closeButtonDisabled={busy} title={t("reviewPublication")} maxWidth="4xl" footer={<div className="flex flex-wrap justify-end gap-3"><button className={headerButton} disabled={busy} onClick={() => setOpen(false)}>{t("close")}</button>{!report?.publishedAt && <button className={primaryButton} disabled={busy || !report} onClick={() => void publish()}>{t("publishReport")}</button>}</div>}>
      <p className="mb-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t("publicationVisibility")}</p>{error && <p role="alert" className="mb-3 text-sm text-red-700">{t("publicationFailed")}</p>}{report && <PublicCampaignReportView report={report} />}
    </Modal>
  </section>;
}
