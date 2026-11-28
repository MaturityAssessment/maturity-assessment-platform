"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { CampaignParticipant } from "@/api/types";

export default function CampaignAssignments({ onChanged }: { onChanged: () => void }) {
  const router = useRouter();
  const [assignments, setAssignments] = useState<CampaignParticipant[]>([]);
  const [requestedId, setRequestedId] = useState<number | null>(null);
  useEffect(() => { const id = Number(new URLSearchParams(window.location.search).get("campaignAssignmentId")); if (Number.isSafeInteger(id) && id > 0) setRequestedId(id); }, []);
  useEffect(() => { if (requestedId && assignments.some(a => a.id === requestedId)) document.getElementById(`campaign-assignment-${requestedId}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [assignments, requestedId]);
  const [error, setError] = useState(""); const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(async () => {
    try { const result = await apiClient.get<CampaignParticipant[]>("/api/v1/campaign-assignments"); setAssignments(result.data); }
    catch (e) { setError(organizationError(e)); }
  }, []);
  useEffect(() => { void load(); const refresh = () => void load(); window.addEventListener("focus", refresh); return () => window.removeEventListener("focus", refresh); }, [load]);
  const decide = async (assignment: CampaignParticipant, accept: boolean) => {
    setBusy(assignment.id); setError("");
    try {
      const result = await apiClient.post<CampaignParticipant>(`/api/v1/campaign-assignments/${assignment.id}/${accept ? "accept" : "decline"}`);
      await load(); onChanged();
      if (accept && result.data.assessmentId) router.push(`/assessment?draftId=${result.data.assessmentId}&campaignId=${assignment.campaignId}&assignmentId=${assignment.id}`);
    } catch (e) { setError(organizationError(e)); } finally { setBusy(null); }
  };
  if (!assignments.length && !error) return null;
  return <section aria-label="Campaign assignments" className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-semibold">Campaign assignments</h2>
    <p className="text-sm text-slate-600">Accepting starts a fresh assessment. Organization administrators control their organization&apos;s shared work.</p>
    <ul className="divide-y">{assignments.map(a => <li key={a.id} id={`campaign-assignment-${a.id}`} className={`flex flex-wrap items-center justify-between gap-3 py-3 ${requestedId === a.id ? "rounded bg-indigo-50 px-3 ring-1 ring-indigo-300" : ""}`}><div><strong>{a.campaignName}</strong><p className="text-sm text-slate-600">{a.displayName || a.organizationName || a.email} · {a.recipientRejected ? "Account rejected — invitation cannot be accepted" : a.invitationStatus} · Deadline {a.endsAt && new Date(a.endsAt).toLocaleString()}</p></div>
      {!a.recipientRejected && a.invitationStatus === "PENDING" && <div className="flex gap-4"><button disabled={busy !== null} className="text-indigo-700 underline disabled:opacity-50" onClick={() => void decide(a, true)}>{busy === a.id ? "Working…" : a.mode === "SHARED_ORGANIZATION" ? "Accept for organization" : "Start assessment"}</button><button disabled={busy !== null} className="text-slate-600 underline" onClick={() => void decide(a, false)}>Decline</button></div>}</li>)}</ul>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
}
