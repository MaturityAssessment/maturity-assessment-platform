"use client";
import { useEffect, useState } from "react";
import axios from "axios";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import PublicCampaignReportView, { type PublicCampaignReport } from "@/components/campaigns/PublicCampaignReportView";

export default function CampaignReportPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("participation");
  const [report, setReport] = useState<PublicCampaignReport | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(false);
    // Public reads do not attach session tokens or invoke authentication redirects.
    axios.get<PublicCampaignReport>(`${process.env.NEXT_PUBLIC_API_URL ?? ""}/api/v1/public/campaign-reports/${id}`, { signal: controller.signal })
      .then(({ data }) => setReport(data)).catch(failure => { if (!axios.isCancel(failure)) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, attempt]);
  return <main className="mx-auto min-h-screen max-w-4xl bg-white px-5 py-10 sm:px-8">
    {loading ? <p role="status">{t("loading")}</p> : error || !report ? <div role="alert"><p>{t("reportUnavailable")}</p><button className="mt-4 rounded-lg border px-4 py-2 font-semibold" onClick={() => setAttempt(value => value + 1)}>{t("retry")}</button></div> : <><div className="mb-6 flex justify-end print:hidden"><button type="button" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800" onClick={() => window.print()}>{t("printReport")}</button></div><PublicCampaignReportView report={report} /></>}
  </main>;
}
