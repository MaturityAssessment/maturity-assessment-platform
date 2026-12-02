"use client";

import { useTranslations, useFormatter } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { invitationStatusLabel } from "../dashboardAssessments";
import type { CampaignParticipant } from "@/api/types";

export default function CampaignAssignments({ onChanged }: { onChanged: () => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const [assignments, setAssignments] = useState<CampaignParticipant[]>([]);
  const [requestedId, setRequestedId] = useState<number | null>(null);
  useEffect(() => { const id = Number(new URLSearchParams(window.location.search).get("campaignAssignmentId")); if (Number.isSafeInteger(id) && id > 0) setRequestedId(id); }, []);
  useEffect(() => { if (requestedId && assignments.some(a => a.id === requestedId)) document.getElementById(`campaign-assignment-${requestedId}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [assignments, requestedId]);
  const [error, setError] = useState<RequestErrorKey | null>(null); const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(async () => {
    try { const result = await apiClient.get<CampaignParticipant[]>("/api/v1/campaign-assignments"); setAssignments(result.data); }
    catch (e) { setError(requestErrorKey(e, "campaignAssignmentsFailed")); }
  }, []);
  useEffect(() => { void load(); const refresh = () => void load(); window.addEventListener("focus", refresh); return () => window.removeEventListener("focus", refresh); }, [load]);
  const decide = async (assignment: CampaignParticipant, accept: boolean) => {
    setBusy(assignment.id); setError(null);
    try {
      const result = await apiClient.post<CampaignParticipant>(`/api/v1/campaign-assignments/${assignment.id}/${accept ? "accept" : "decline"}`);
      await load(); onChanged();
      if (accept && result.data.assessmentId) router.push(`/assessment?draftId=${result.data.assessmentId}&campaignId=${assignment.campaignId}&assignmentId=${assignment.id}`);
    } catch (e) { setError(requestErrorKey(e, "campaignDecisionFailed")); } finally { setBusy(null); }
  };
  if (!assignments.length && !error) return null;
  return <section aria-label={t("dashboard.campaignAssignments")} className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-semibold">{t("dashboard.campaignAssignments")}</h2>
    <p className="text-sm text-slate-600">{t("dashboard.campaignDescription")}</p>
    <ul className="divide-y">{assignments.map(a => <li key={a.id} id={`campaign-assignment-${a.id}`} className={`flex flex-wrap items-center justify-between gap-3 py-3 ${requestedId === a.id ? "rounded bg-indigo-50 px-3 ring-1 ring-indigo-300" : ""}`}><div><strong>{a.campaignName}</strong><p className="text-sm text-slate-600">{a.displayName || a.organizationName || a.email} · {a.recipientRejected ? t("dashboard.recipientRejected") : invitationStatusLabel(a.invitationStatus, t)} · {t("dashboard.deadline", { date: a.endsAt && Number.isFinite(Date.parse(a.endsAt)) ? format.dateTime(new Date(a.endsAt), { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, dateStyle: "short", timeStyle: "medium" }) : t("models.unavailable") })}</p></div>
      {!a.recipientRejected && a.invitationStatus === "PENDING" && <div className="flex gap-4"><button disabled={busy !== null} className="text-indigo-700 underline disabled:opacity-50" onClick={() => void decide(a, true)}>{busy === a.id ? t("dashboard.working") : a.mode === "SHARED_ORGANIZATION" ? t("dashboard.acceptOrganization") : t("dashboard.startAssessment")}</button><button disabled={busy !== null} className="text-slate-600 underline" onClick={() => void decide(a, false)}>{t("common.actions.decline")}</button></div>}</li>)}</ul>
    {error && <p role="alert" className="text-sm text-red-700">{t(`errors.${error}`)}</p>}
  </section>;
}
