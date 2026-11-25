"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import type { CollaborationInvitation } from "@/app/assessment/sharedAssessments";

export default function SharedAssessmentActions({ administrator, models, onChanged }: { administrator: boolean; models: MaturityModelSummary[]; onChanged: () => void }) {
  const router = useRouter(); const [invitations, setInvitations] = useState<CollaborationInvitation[]>([]);
  const [modelId, setModelId] = useState(""); const [name, setName] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = () => { void apiClient.get<CollaborationInvitation[]>("/api/v1/assessments/collaboration-invitations").then(r => setInvitations(r.data)).catch(e => setError(organizationError(e))); };
    load(); window.addEventListener("focus", load); return () => window.removeEventListener("focus", load);
  }, []);
  const decide = async (id: number, accept: boolean) => {
    setBusy(true); setError("");
    try { await apiClient.post(`/api/v1/assessments/collaboration-invitations/${id}/${accept ? "accept" : "decline"}`); setInvitations(current => current.filter(i => i.id !== id)); onChanged(); }
    catch (e) { setError(organizationError(e)); } finally { setBusy(false); }
  };
  return <section aria-label="Shared assessments" className="space-y-3 rounded-xl border bg-white p-5">
    {administrator && <details><summary className="cursor-pointer font-semibold text-indigo-700">Start a shared assessment for your organization</summary><form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError("");
      try { const result = await apiClient.post<AssessmentResponse>("/api/v1/assessments/shared", { maturityModelId: Number(modelId), name }); router.push(`/assessment?draftId=${result.data.id}`); }
      catch (e) { setError(organizationError(e)); } finally { setBusy(false); }
    }}><label className="grid gap-1 text-sm">Model version<select className="rounded border p-2" required value={modelId} onChange={e => setModelId(e.target.value)}><option value="">Choose a model</option>{models.filter(m => m.isActive).map(m => <option value={m.id} key={m.id}>{m.name} · v{m.version}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Assessment name<input className="rounded border p-2" maxLength={255} value={name} onChange={e => setName(e.target.value)} /></label><button disabled={busy} className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Create shared assessment</button></form></details>}
    {invitations.length > 0 && <div><h2 className="font-semibold">Collaboration invitations</h2><ul className="divide-y">{invitations.map(invite => <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={invite.id}><span>{invite.assessmentName || `Assessment #${invite.assessmentId}`} {invite.organizationName && `· For ${invite.organizationName}`} · {invite.status}</span>{invite.status === "PENDING" && <div className="flex gap-4"><button disabled={busy} className="text-indigo-700 underline" onClick={() => void decide(invite.id, true)}>Accept</button><button disabled={busy} className="text-slate-600 underline" onClick={() => void decide(invite.id, false)}>Decline</button></div>}</li>)}</ul></div>}
    {!administrator && invitations.length === 0 && <p className="text-sm text-slate-600">Your organization and collaboration assessments appear below. Organization administrators start shared work and assign modules.</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
}
