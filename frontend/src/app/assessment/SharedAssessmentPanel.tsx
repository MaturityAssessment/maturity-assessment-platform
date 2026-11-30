"use client";
import { useEffect, useRef, useState } from "react";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { AssessmentResponse, MaturityModel, UserDTO } from "@/api/types";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import type useSharedAssessment from "./useSharedAssessment";

const input = "rounded border border-slate-300 bg-white p-2 text-sm";
const button = "rounded bg-indigo-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50";
export default function SharedAssessmentPanel({ assessment, model, user, activePractice, shared, onRefresh, onSubmit, beforeConvert, onConversionFinished, submitting }: {
  assessment: AssessmentResponse; model: MaturityModel; user: UserDTO | null;
  activePractice: AssessmentPracticeStep | null; shared: ReturnType<typeof useSharedAssessment>;
  onRefresh: (assessment: AssessmentResponse) => void; onSubmit: () => void;
  beforeConvert: () => Promise<boolean>; submitting: boolean;
  onConversionFinished: () => void;
}) {
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [name, setName] = useState(assessment.name || ""); const [context, setContext] = useState(assessment.context || "");
  const [referenceDate, setReferenceDate] = useState(assessment.referenceDate || "");
  const baseline = useRef({ name: assessment.name || "", context: assessment.context || "", referenceDate: assessment.referenceDate || "", revision: assessment.metadataRevision });
  const [email, setEmail] = useState(""); const [organizationId, setOrganizationId] = useState("");
  const [organizations, setOrganizations] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => { if (assessment.permissions?.canManage) void apiClient.get<{ id: number; name: string }[]>("/api/v1/auth/organizations").then(r => setOrganizations(r.data)).catch(() => {}); }, [assessment.permissions?.canManage]);
  useEffect(() => {
    if (name !== baseline.current.name || context !== baseline.current.context || referenceDate !== baseline.current.referenceDate) return;
    setName(assessment.name || ""); setContext(assessment.context || ""); setReferenceDate(assessment.referenceDate || "");
    baseline.current = { name: assessment.name || "", context: assessment.context || "", referenceDate: assessment.referenceDate || "", revision: assessment.metadataRevision };
  }, [assessment.name, assessment.context, assessment.referenceDate, assessment.metadataRevision, name, context, referenceDate]);
  const editable = assessment.status === "CHANGES_REQUESTED" || assessment.status === "DRAFT" && (!assessment.campaignEndsAt || Date.parse(assessment.campaignEndsAt) > Date.now());
  const canConvert = !assessment.shared && !assessment.campaignId && assessment.status === "DRAFT" && user?.organizationAdministrator && user.organizationId === assessment.assessedOrganizationId;
  if (!assessment.shared && !canConvert) return null;
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await action(); if (assessment.shared) await shared.refresh(); }
    catch (e) { setError(organizationError(e)); } finally { setBusy(false); }
  };
  const base = `/api/v1/assessments/${assessment.id}`;
  const occupied = shared.state?.practices.find(p => p.practiceId === activePractice?.practice.id);
  const assigned = activePractice && assessment.permissions?.assignedModuleIds.includes(activePractice.module.id!);
  const assignedNames = model.dimensions.flatMap(d => d.modules).filter(m => assessment.permissions?.assignedModuleIds.includes(m.id!)).map(m => m.name);
  return <section aria-label="Assessment collaboration" className="shrink-0 border-b border-indigo-200 bg-indigo-50 px-5 py-3 text-sm">
    {!assessment.shared ? <button className={button} disabled={busy} onClick={() => {
      if (!window.confirm("Convert this draft to shared work for your organization? Its saved answers and evidence will be kept. Modules need explicit assignments before anyone can edit.")) return;
      void run(async () => {
        try {
          if (!await beforeConvert()) throw new Error("Save the current draft before converting it.");
          const response = await apiClient.post<AssessmentResponse>(`${base}/convert-to-shared`); onRefresh(response.data);
        } finally { onConversionFinished(); }
      });
    }}>Make this a shared assessment</button> : <>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><strong>{assessment.name || `Shared assessment #${assessment.id}`}</strong><span className="ml-2 text-slate-600">{assessment.assessedOrganizationName} · {assessment.permissions?.canManage ? "Organization administrator" : assessment.permissions?.canEditResponses ? "Contributor" : "Read access"}</span></div>
        <div className="flex flex-wrap items-center gap-3">
          {shared.hasRecovery && <button className="text-red-700 underline" onClick={() => void shared.discardRecovery()}>Discard retained unsaved work</button>}
          {assessment.permissions?.canSubmit && <button className={button} disabled={busy || submitting} onClick={onSubmit}>{assessment.status === "CHANGES_REQUESTED" ? "Resubmit saved assessment" : "Submit saved assessment"}</button>}
        </div>
      </div>
      {assignedNames.length > 0 && <p className="mt-2 text-xs text-indigo-900">Your assigned modules: {assignedNames.join(", ")}.</p>}
      {activePractice && editable && !assigned && <p className="mt-2 text-slate-600">Reading this practice. A host organization administrator must assign you to its module before you can edit.</p>}
      {activePractice && occupied && (!user || occupied.editorId !== user.id) && !shared.canEditPractice && <p role="status" className="mt-2 text-amber-900"><strong>{occupied.editorName} is editing this practice.</strong>{editable && assigned ? " You can read it now. It opens for you when they move on." : ""}</p>}
      {activePractice && editable && assigned && !occupied && !shared.lease && shared.busy && <p role="status" className="mt-2 text-slate-600">Opening this practice for editing...</p>}
      {shared.suspended && <p role="status" className="mt-2 text-amber-900"><strong>You stopped editing this practice here.</strong> It was opened in another tab or window, or your editing session ended.{shared.hasRecovery && " Your unsaved changes are kept in this tab."} <button className="font-medium text-indigo-800 underline" onClick={shared.editHere}>Edit here</button></p>}
      {shared.idleNotice === "away" && <p role="status" className="mt-2 text-amber-900"><strong>Paused while you were away.</strong> Your answers are saved and others can edit this practice. It reopens for you when you return.</p>}
      {shared.idleNotice === "back" && shared.canEditPractice && <p role="status" className="mt-2 text-slate-700">Welcome back. Your answers were saved while you were away, and this practice is open for you again.</p>}
      {shared.lease && shared.lease.practiceId !== activePractice?.practice.id && <p role="status" className="mt-2">Your previous practice is being saved and released. Resolve any save error before editing another.</p>}
      {shared.error && !shared.suspended && <p role="alert" className="mt-2 text-red-800">{shared.error}{editable && assigned && shared.canRetryAcquire && <> <button className="font-medium text-indigo-800 underline" onClick={shared.editHere}>Try again</button></>}</p>}
      {assessment.permissions?.canManage && <details className="mt-2"><summary className="cursor-pointer font-medium text-indigo-900">Manage details, collaborators and module assignments</summary>
        <div className="mt-4 max-h-[45vh] space-y-5 overflow-y-auto rounded bg-white p-4">
          <form className="flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); void run(async () => {
            const result = await apiClient.put<AssessmentResponse>(`${base}/shared-details`, { revision: baseline.current.revision, name, context,
              referenceDate, profilingAnswers: assessment.profiling?.answers });
            baseline.current = { name, context, referenceDate, revision: result.data.metadataRevision }; onRefresh(result.data);
          }); }}><label className="grid gap-1">Name<input className={input} maxLength={255} value={name} onChange={e => setName(e.target.value)} /></label>
            <label className="grid min-w-64 flex-1 gap-1">Context<textarea className={input} maxLength={10000} value={context} onChange={e => setContext(e.target.value)} /></label><label className="grid gap-1">Reference date<input className={input} type="date" required value={referenceDate} onChange={e => setReferenceDate(e.target.value)} /></label><button className={`${button} self-end`} disabled={busy || !editable}>Save details</button></form>
          {baseline.current.revision !== assessment.metadataRevision && <p role="alert" className="text-amber-800">Assessment details changed while you were editing. <button className="underline" onClick={() => { setName(assessment.name || ""); setContext(assessment.context || ""); setReferenceDate(assessment.referenceDate || ""); baseline.current = { name: assessment.name || "", context: assessment.context || "", referenceDate: assessment.referenceDate || "", revision: assessment.metadataRevision }; }}>Load current details</button> before retrying.</p>}
          <div className="grid gap-4 md:grid-cols-2"><form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void run(async () => { await apiClient.post(`${base}/collaboration-invitations`, { email }); setEmail(""); }); }}>
            <label className="grid gap-1">Invite an individual<input className={input} type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><button className={button} disabled={busy || !editable}>Invite</button></form>
            <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void run(async () => { await apiClient.post(`${base}/collaboration-invitations`, { organizationId: Number(organizationId) }); }); }}>
              <label className="grid gap-1">Invite an organization<select className={input} required value={organizationId} onChange={e => setOrganizationId(e.target.value)}><option value="">Choose organization</option>{organizations.filter(o => o.id !== assessment.assessedOrganizationId).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label><button className={button} disabled={busy || !editable}>Invite organization</button></form></div>
          <p className="text-xs text-slate-600">Individuals accept on their Dashboard. An invited organization administrator accepts for its members. Accepted invitations grant reading access; module assignments grant editing authority.</p>
          <ul className="divide-y">{shared.state?.invitations.map(invite => <li className="flex items-center justify-between gap-3 py-2" key={invite.id}><span>{invite.email || invite.organizationName} · {invite.status}</span>{["PENDING", "ACCEPTED"].includes(invite.status) && <button className="text-red-700 underline" disabled={busy} onClick={() => void run(() => apiClient.post(`${base}/collaboration-invitations/${invite.id}/revoke`))}>Revoke grant</button>}</li>)}</ul>
          <div className="grid gap-4 md:grid-cols-2">{model.dimensions.flatMap(d => d.modules.filter(m => m.visible !== false).map(m => {
            const assignedPeople = shared.state?.assignments.find(a => a.moduleId === m.id)?.people || [];
            const selected = assignedPeople.map(person => person.id);
            const eligibleIds = new Set(shared.state?.eligiblePeople.map(person => person.id));
            const activeSelected = selected.filter(id => eligibleIds.has(id));
            const inactivePeople = assignedPeople.filter(person => !eligibleIds.has(person.id));
            return <fieldset key={m.id} className="rounded border p-3"><legend className="px-1 font-medium">{d.name} / {m.name}</legend><p className="mb-2 text-xs text-slate-600">Unassigned modules are read-only, including for administrators.</p>
              {shared.state?.eligiblePeople.map(person => <label key={person.id} className="flex gap-2 py-1"><input type="checkbox" disabled={busy || !editable} checked={selected.includes(person.id)} onChange={e => void run(() => apiClient.put(`${base}/modules/${m.id}/assignees`, { userIds: e.target.checked ? [...activeSelected, person.id] : activeSelected.filter(id => id !== person.id) }))} /><span>{person.name || person.email} <span className="text-xs text-slate-500">{person.organizationName}</span></span></label>)}
              {inactivePeople.length > 0 && <p className="mt-2 text-xs text-amber-800">{inactivePeople.map(person => person.name || person.email).join(", ")} no longer have reading access. Changes remove these inactive assignments. <button disabled={busy || !editable} className="underline" onClick={() => void run(() => apiClient.put(`${base}/modules/${m.id}/assignees`, { userIds: activeSelected }))}>Remove inactive assignments</button></p>}
            </fieldset>;
          }))}</div>
        </div>
      </details>}
      {shared.state && shared.state.practices.length > 0 && <p className="mt-2 text-xs text-slate-600" role="status">Active editors: {shared.state.practices.map(p => `${p.editorName} (${model.dimensions.flatMap(d => d.modules).flatMap(m => m.practices).find(item => item.id === p.practiceId)?.name || "practice"})`).join("; ")}</p>}
    </>}
    {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
  </section>;
}
