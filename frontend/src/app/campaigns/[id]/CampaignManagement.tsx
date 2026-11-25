"use client";
import { useEffect, useState } from "react";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { CampaignDetail, CampaignParticipant, MaturityModel } from "@/api/types";
import CampaignProfileEditor, { type CampaignProfileSelection } from "../CampaignProfileEditor";
import { isCampaignExpired, parseParticipantEmails, toCampaignEndIso, toLocalDateTimeInput } from "../campaignForm";

export default function CampaignManagement({ campaign, onChanged }: { campaign: CampaignDetail; onChanged: () => Promise<void> }) {
  const [profile, setProfile] = useState<CampaignProfileSelection>(campaign.targetProfile ? { customProfile: campaign.targetProfile } : null);
  const [model, setModel] = useState<MaturityModel | null>(null);
  useEffect(() => { void apiClient.get<MaturityModel>(`/api/v1/maturity-model/${campaign.maturityModelId}`).then(r => setModel(r.data)).catch(e => setError(organizationError(e))); }, [campaign.maturityModelId]);
  const [deadline, setDeadline] = useState(toLocalDateTimeInput(new Date(campaign.endsAt)));
  const [emails, setEmails] = useState(""); const [organizations, setOrganizations] = useState<{id: number; name: string}[]>([]);
  const [ids, setIds] = useState<number[]>([]); const [preview, setPreview] = useState<CampaignParticipant[] | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => { if (campaign.mode === "SHARED_ORGANIZATION") void apiClient.get<{id: number; name: string}[]>("/api/v1/auth/organizations").then(r => setOrganizations(r.data)).catch(e => setError(organizationError(e))); }, [campaign.mode]);
  const targets = () => {
    const parsed = parseParticipantEmails(emails);
    if (campaign.mode !== "SHARED_ORGANIZATION" && (parsed.invalidEmails.length || parsed.duplicateEmails.length)) throw new Error("Enter valid, unique email addresses.");
    return { participantEmails: campaign.mode === "INDIVIDUAL" ? parsed.emails : [], organizationIds: campaign.mode === "SHARED_ORGANIZATION" ? ids : [] };
  };
  const run = async (operation: () => Promise<void>) => { setBusy(true); setError(""); try { await operation(); } catch (e) { setError(e instanceof Error && !('response' in e) ? e.message : organizationError(e)); } finally { setBusy(false); } };
  return <details className="mb-6 rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold text-indigo-700">Manage deadline, assignments and target profile</summary><div className="mt-4 grid gap-6 lg:grid-cols-2">
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run(async () => { const endsAt = toCampaignEndIso(deadline); if (!endsAt || Date.parse(endsAt) <= Math.max(Date.now(), Date.parse(campaign.endsAt))) throw new Error("Choose a future deadline later than the current deadline."); await apiClient.patch(`/api/v1/campaigns/${campaign.id}/deadline`, { endsAt }); await onChanged(); }); }}>
      <label className="grid gap-1 text-sm">Extend deadline<input type="datetime-local" className="rounded border p-2" required value={deadline} onChange={e => setDeadline(e.target.value)} /></label><button className="rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy}>Extend deadline</button><p className="text-xs text-slate-600">Expired drafts reopen with their existing assessment IDs. Contributors acquire new edit sessions. Returned work can be corrected after expiry.</p>
    </form>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void run(async () => { const payload = targets(); if (!preview) { const result = await apiClient.post<CampaignParticipant[]>(`/api/v1/campaigns/${campaign.id}/assignments/preview`, payload); setPreview(result.data); } else { await apiClient.post(`/api/v1/campaigns/${campaign.id}/assignments`, payload); setPreview(null); setEmails(""); setIds([]); await onChanged(); } }); }}>
      <p className="font-medium">Add assignment requests</p>{campaign.mode === "SHARED_ORGANIZATION" ? <div className="max-h-40 overflow-y-auto rounded border p-2">{organizations.filter(o => !campaign.participants.some(a => a.organizationId === o.id)).map(o => <label className="flex gap-2 py-1 text-sm" key={o.id}><input type="checkbox" disabled={busy} checked={ids.includes(o.id)} onChange={e => { setIds(current => e.target.checked ? [...current, o.id] : current.filter(id => id !== o.id)); setPreview(null); }} />{o.name}</label>)}</div> : <label className="grid gap-1 text-sm">Participant emails<textarea className="rounded border p-2" rows={3} value={emails} onChange={e => { setEmails(e.target.value); setPreview(null); }} /></label>}
      {preview && <div role="status" className="rounded bg-indigo-50 p-3 text-sm">{preview.length} new assignments:<ul>{preview.map((a, i) => <li key={i}>{a.organizationName || a.email}</li>)}</ul></div>}
      <button className="rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy || isCampaignExpired(campaign.endsAt)}>{preview ? "Send assignment requests" : "Preview assignments"}</button>{isCampaignExpired(campaign.endsAt) && <p className="text-xs text-slate-600">Extend the deadline before requesting new assignments.</p>}
    </form>
  </div><form className="mt-5 space-y-3" onSubmit={e => { e.preventDefault(); void run(async () => { await apiClient.put(`/api/v1/campaigns/${campaign.id}/profile`, { revision: campaign.profileRevision, selection: profile }); await onChanged(); }); }}>
    <CampaignProfileEditor model={model} value={profile} onChange={setProfile} disabled={busy || campaign.profileLocked} />
    <button disabled={busy || campaign.profileLocked} className="rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-50">Save campaign profile for all drafts</button>
    {campaign.profileLocked && <p className="text-xs text-slate-600">Profile locked: an assessment has already been submitted.</p>}
  </form>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}</details>;
}
