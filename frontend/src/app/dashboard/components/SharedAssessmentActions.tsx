"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { invitationStatusLabel } from "../dashboardAssessments";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";

export default function SharedAssessmentActions({ administrator, models, onChanged }: { administrator: boolean; models: MaturityModelSummary[]; onChanged: () => void }) {
  const t = useTranslations();
  const router = useRouter(); const [invitations, setInvitations] = useState<CollaborationInvitation[]>([]);
  const [modelId, setModelId] = useState(""); const [name, setName] = useState(""); const [error, setError] = useState<RequestErrorKey | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = () => { void apiClient.get<CollaborationInvitation[]>("/api/v1/assessments/collaboration-invitations").then(r => setInvitations(r.data)).catch(e => setError(requestErrorKey(e, "collaborationLoadFailed"))); };
    load(); window.addEventListener("focus", load); return () => window.removeEventListener("focus", load);
  }, []);
  const decide = async (id: number, accept: boolean) => {
    setBusy(true); setError(null);
    try { await apiClient.post(`/api/v1/assessments/collaboration-invitations/${id}/${accept ? "accept" : "decline"}`); setInvitations(current => current.filter(i => i.id !== id)); onChanged(); }
    catch (e) { setError(requestErrorKey(e, "collaborationDecisionFailed")); } finally { setBusy(false); }
  };
  return <section aria-label={t("dashboard.sharedTitle")} className="space-y-3 rounded-xl border bg-white p-5">
    {administrator && <details><summary className="cursor-pointer font-semibold text-indigo-700">{t("dashboard.startShared")}</summary><form noValidate className="mt-4 flex flex-wrap items-end gap-3" onSubmit={async e => {
      e.preventDefault();
      if (!modelId) { setError("sharedModelRequired"); return; }
      setBusy(true); setError(null);
      try { const result = await apiClient.post<AssessmentResponse>("/api/v1/assessments/shared", { maturityModelId: Number(modelId), name }); router.push(`/assessment?draftId=${result.data.id}`); }
      catch (e) { setError(requestErrorKey(e, "sharedCreateFailed")); } finally { setBusy(false); }
    }}><label className="grid min-w-0 max-w-full gap-1 text-sm">{t("dashboard.modelVersion")}<select className="min-w-0 max-w-full rounded border p-2" required value={modelId} onChange={e => setModelId(e.target.value)}><option value="">{t("dashboard.chooseModel")}</option>{models.filter(m => m.isActive).map(m => <option value={m.id} key={m.id}>{m.name} · v{m.version}</option>)}</select></label>
      <label className="grid min-w-0 max-w-full gap-1 text-sm">{t("dashboard.assessmentName")}<input className="min-w-0 max-w-full rounded border p-2" maxLength={255} value={name} onChange={e => setName(e.target.value)} /></label><button disabled={busy} className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t("dashboard.createShared")}</button></form></details>}
    {invitations.length > 0 && <div><h2 className="font-semibold">{t("dashboard.collaborationInvitations")}</h2><ul className="divide-y">{invitations.map(invite => <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={invite.id}><span>{invite.assessmentName || t("dashboard.assessmentId", { id: invite.assessmentId })} {invite.organizationName && <>· {t("dashboard.forOrganization", { name: invite.organizationName })}</>} · {invitationStatusLabel(invite.status, t)}</span>{invite.status === "PENDING" && <div className="flex gap-4"><button disabled={busy} className="text-indigo-700 underline" onClick={() => void decide(invite.id, true)}>{t("common.actions.accept")}</button><button disabled={busy} className="text-slate-600 underline" onClick={() => void decide(invite.id, false)}>{t("common.actions.decline")}</button></div>}</li>)}</ul></div>}
    {!administrator && invitations.length === 0 && <p className="text-sm text-slate-600">{t("dashboard.sharedDescription")}</p>}
    {error && <p role="alert" className="text-sm text-red-700">{t(`errors.${error}`)}</p>}
  </section>;
}
