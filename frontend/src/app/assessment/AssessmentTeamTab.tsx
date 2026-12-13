"use client";
import { useFormatter, useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import type { AssessmentResponse, MaturityModel, UserDTO } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { formatAssessmentTimestamp, formatCalendarDate } from "./assessmentDates";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { buildTeamModules, contributorPeople, contributedModules, isSharedWorkEditable, personLabel, type TeamModule } from "./assessmentTeam";
import { canEditModule, type CollaborationState } from "./sharedAssessments";

const primary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50";
const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";
type Props = {
  assessment: AssessmentResponse; model: MaturityModel; user: UserDTO | null;
  state: CollaborationState | null; sharedError: string | null; practiceSteps: AssessmentPracticeStep[];
  answeredPracticeKeys: ReadonlySet<string>; practiceHref: (step: AssessmentPracticeStep) => string;
  onRefresh: (assessment?: AssessmentResponse) => Promise<void> | void; onReview: () => void; submitting: boolean;
};

export default function AssessmentTeamTab(props: Props) {
  return <div id="assessment-panel-team" role="tabpanel" aria-labelledby="assessment-tab-team" className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10"><TeamWorkspace {...props} /></div>;
}
function TeamWorkspace({ assessment, model, state, sharedError, practiceSteps, answeredPracticeKeys, practiceHref, onRefresh, onReview, submitting }: Props) {
  const ta = useTranslations("assessment"), errors = useTranslations("errors");
  const format = useFormatter();
  const admin = Boolean(assessment.permissions?.canManage), editable = isSharedWorkEditable(assessment);
  const strict = assessment.moduleAssignmentsEnabled === true;
  const [inviteOpen, setInviteOpen] = useState(false), [detailsOpen, setDetailsOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false), [assigning, setAssigning] = useState<TeamModule | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<RequestErrorKey | null>(null);
  const modules = useMemo(() => buildTeamModules(model.dimensions.flatMap(d => d.modules.filter(m => m.visible !== false).map(m => {
    const steps = practiceSteps.filter(step => step.module.id === m.id);
    return { moduleId: m.id!, name: m.name, dimensionName: d.name, practiceIds: steps.map(s => s.practice.id!), answeredPractices: steps.filter(s => answeredPracticeKeys.has(s.key)).length };
  })), state, admin), [model, practiceSteps, answeredPracticeKeys, state, admin]);
  const people = contributorPeople(modules);
  const mine = modules.filter(m => canEditModule(assessment, m.moduleId));
  const next = practiceSteps.find(s => mine.some(m => m.moduleId === s.module.id) && !answeredPracticeKeys.has(s.key)) ?? practiceSteps.find(s => mine.some(m => m.moduleId === s.module.id));
  const run = async (action: () => Promise<unknown>) => { setBusy(true); setError(null); try { await action(); await onRefresh(); } catch(e) { setError(requestErrorKey(e, "sharedOperation")); } finally { setBusy(false); } };
  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold text-slate-900">{ta("teamHeading")}</h1><p className="mt-1 text-slate-600">{ta(strict ? "strictEditingHelp" : "openEditingHelp")}</p></div>
      {admin && editable && state && <div className="flex flex-wrap gap-2"><button className={secondary} onClick={() => setModeOpen(true)}>{ta(strict ? "disableAssignments" : "enableAssignments")}</button><button className={primary} onClick={() => setInviteOpen(true)}>{ta("invitePeople")}</button></div>}
    </div>
    {strict && state && modules.every(m => !m.assignees.length) && <p role="status" className="rounded-xl border border-orange-300 bg-orange-50 p-4">{ta(admin ? "emptyAssignmentSetup" : "strictNoAssignments")}</p>}
    {strict && mine.length > 0 && <p>{ta("yourModules", { names: mine.map(m => m.name).join(", ") })}</p>}
    {next && editable && <div><Link href={practiceHref(next)} className={primary}>{ta("continuePart")}</Link></div>}
    {(error || sharedError) && <p role="alert" className="text-red-700">{error ? errors(error) : sharedError} <button className={secondary} onClick={() => void run(async () => {})}>{ta("tryAgain")}</button></p>}
    {!state ? !(error || sharedError) && <p role="status">{ta("loadingTeam")}</p> : <>
      <label className="flex max-w-md flex-col gap-1 text-sm font-semibold">{ta("filterContributors")}<select className={field} value={selected ?? ""} onChange={e => setSelected(e.target.value ? Number(e.target.value) : null)}><option value="">{ta("allContributors")}</option>{people.map(p => <option key={p.userId} value={p.userId}>{p.name || ta("formerContributor")}</option>)}</select></label>
      <div className="rounded-xl border border-slate-200 bg-white">
        <div aria-hidden className={cn("hidden gap-4 border-b p-4 font-semibold md:grid", strict ? "md:grid-cols-5" : "md:grid-cols-4")}><span>{ta("module")}</span><span>{ta("progress")}</span>{strict && <span>{ta("assignedPeopleHeading")}</span>}<span>{ta("workedOnModule")}</span><span>{ta("editingNow")}</span></div>
        <ul>{contributedModules(modules, selected).map(m => <li key={m.moduleId} className={cn("grid gap-3 border-b border-slate-100 p-4 last:border-b-0", strict ? "md:grid-cols-5" : "md:grid-cols-4")}>
          <div><h2 className="font-bold">{m.name}</h2><p className="text-sm text-slate-600">{m.dimensionName}</p></div>
          <p>{ta("countProgress", { count: m.answeredPractices, total: m.totalPractices })}</p>
          {strict && <div><p className="text-sm font-semibold md:sr-only">{ta("assignedPeopleHeading")}</p><p>{[...m.assignees, ...m.inactiveAssignees].map(p => personLabel(p)).join(", ") || ta("nobodyCanEdit")}</p>{admin && editable && <button className={secondary} onClick={() => setAssigning(m)}>{ta("editAssignees", { module: m.name })}</button>}</div>}
          <div><p className="text-sm font-semibold md:sr-only">{ta("workedOnModule")}</p>{m.contributors.length ? <ul>{m.contributors.map(p => <li key={p.userId} className="mb-1 text-sm"><span>{p.name || ta("formerContributor")}{p.accountDeleted && ` · ${ta("deletedContributor")}`}</span><span className="block text-slate-600">{p.organizationName}</span><span className="block text-slate-600">{ta("contributionDates", { first: formatDate(format,p.firstContributedAt), last: formatDate(format,p.lastContributedAt) })}</span></li>)}</ul> : <p className="text-sm text-slate-600">{ta("noSavedContributions")}</p>}{m.historicalAttributionIncomplete && <p className="mt-2 text-sm text-slate-600">{ta("incompleteContributions")}</p>}</div>
          <div><p className="text-sm font-semibold md:sr-only">{ta("editingNow")}</p><p>{m.activeEditorName || "—"}</p></div>
        </li>)}</ul>
        {contributedModules(modules,selected).length === 0 && <p className="p-4">{ta("noContributorMatches")}</p>}
      </div>
    </>}
    {state && admin && <AccessSection assessment={assessment} state={state} admin={editable} busy={busy} onRevoke={(id,label) => { if(window.confirm(ta("removeAccessConfirm", { name: label }))) void run(() => apiClient.post(`/api/v1/assessments/${assessment.id}/collaboration-invitations/${id}/revoke`)); }} />}
    <section className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4"><h2 className="font-semibold">{ta("about")}</h2>{assessment.context && <p>{assessment.context}</p>}{assessment.referenceDate && <p>{ta("teamReferenceDate", { date: formatDate(format,assessment.referenceDate) })}</p>}{admin && editable && <button className={secondary} onClick={() => setDetailsOpen(true)}>{ta("editDetails")}</button>}</section>
    {assessment.permissions?.canSubmit ? <section className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4"><p className="flex-1">{ta("teamSubmitHelp")}</p><button className={secondary} disabled={submitting} onClick={onReview}>{ta(assessment.status === "CHANGES_REQUESTED" ? "reviewAndResubmit" : "reviewAndSubmit")}</button></section> : <p className="text-sm text-slate-600">{ta("teamSubmitAdmin")}</p>}
    {inviteOpen && <InviteDialog assessment={assessment} onClose={() => setInviteOpen(false)} onInvited={() => void onRefresh()} />}
    {detailsOpen && <DetailsDialog assessment={assessment} onClose={() => setDetailsOpen(false)} onSaved={a => { setDetailsOpen(false); void onRefresh(a); }} />}
    {modeOpen && state && <CollaborationDialog assessment={assessment} state={state} onClose={() => setModeOpen(false)} onRefresh={onRefresh} />}
    {assigning && state && <CollaborationDialog assessment={assessment} state={state} module={assigning} onClose={() => setAssigning(null)} onRefresh={onRefresh} />}
  </div>;
}

/** Draft selection and its expected state survive polling and stale saves. */
function CollaborationDialog({ assessment, state, module, onClose, onRefresh }: { assessment: AssessmentResponse; state: CollaborationState; module?: TeamModule; onClose: () => void; onRefresh: Props["onRefresh"] }) {
  const ta = useTranslations("assessment"), errors = useTranslations("errors");
  const [ids,setIds] = useState(module?.assignees.map(p => p.id) ?? []);
  const [expected,setExpected] = useState(state.collaborationRevision);
  const [busy,setBusy] = useState(false), [stale,setStale] = useState(false), [error,setError] = useState<RequestErrorKey | null>(null);
  const enabled = useRef(!assessment.moduleAssignmentsEnabled).current;
  const currentIds = state.assignments.find(a => a.moduleId === module?.moduleId)?.people.map(p => p.id) ?? [];
  const changed = stale || state.collaborationRevision !== expected;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const base = `/api/v1/assessments/${assessment.id}`;
      if(module) await apiClient.put(`${base}/modules/${module.moduleId}/assignees`, { userIds: ids, revision: expected });
      else await apiClient.put(`${base}/module-assignment-mode`, { enabled, revision: expected });
      await onRefresh(); onClose();
    } catch(e) { const key=requestErrorKey(e,"sharedOperation"); setError(key); if(key === "collaborationStale") { setStale(true); try { await onRefresh(); } catch { /* Keep the draft and stale state until refresh succeeds. */ } } }
    finally { setBusy(false); }
  };
  return <Modal isOpen title={module ? ta("editAssignees",{ module: module.name }) : ta(enabled ? "enableAssignments" : "disableAssignments")} onClose={onClose} closeButtonDisabled={busy} maxWidth="lg">
    <form className="space-y-4" onSubmit={e => { e.preventDefault(); void save(); }}>
      <p>{ta(module ? "selectAssigneesHelp" : enabled ? "enableAssignmentsConfirm" : "disableAssignmentsConfirm")}</p>
      {module && <fieldset className="max-h-72 overflow-auto"><legend className="font-semibold">{ta("assignedPeopleHeading")}</legend>{state.eligiblePeople.map(p => <label key={p.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={ids.includes(p.id)} disabled={busy} onChange={e => setIds(current => e.target.checked ? [...current,p.id] : current.filter(id => id !== p.id))} /><span>{personLabel(p)}<span className="block text-sm text-slate-600">{p.organizationName}</span></span></label>)}</fieldset>}
      {changed && <div role="status" className="rounded-lg bg-amber-50 p-3"><p>{ta("reviewCollaborationChanges")}</p>{module && <p>{ta("currentAssignees",{ names: state.eligiblePeople.filter(p => currentIds.includes(p.id)).map(personLabel).join(", ") || ta("nobodyCanEdit") })}</p>}<button type="button" className={secondary} onClick={() => {setExpected(state.collaborationRevision);setStale(false);setError(null);}}>{ta("reviewedTeamChanges")}</button></div>}
      {error && <p role="alert" className="text-red-700">{errors(error)}</p>}
      <div className="flex justify-end gap-2"><button type="button" disabled={busy} className={secondary} onClick={onClose}>{ta("cancel")}</button><button className={primary} disabled={busy || changed || Boolean(module && !state.moduleAssignmentsEnabled)}>{busy ? ta("saving") : ta("saveTeamChanges")}</button></div>
    </form>
  </Modal>;
}

function AccessSection({ assessment, state, admin, busy, onRevoke }: {
  assessment: AssessmentResponse; state: CollaborationState | null; admin: boolean; busy: boolean; onRevoke: (id: number, label: string) => void;
}) {
  const ta = useTranslations("assessment");
  const [open, setOpen] = useState(false);
  const invitations = (state?.invitations ?? []).filter(invite => invite.status === "PENDING" || invite.status === "ACCEPTED");
  const waiting = invitations.filter(invite => invite.status === "PENDING").length;
  const members = (organization?: string) => state?.eligiblePeople.filter(person => person.organizationName === organization).length ?? 0;
  const rows: { key: string; name: string; note: string; waiting?: boolean; action?: ReactNode }[] = [
    { key: "own", name: assessment.assessedOrganizationName || ta("yourOrganization"), note: ta("ownMembers", { count: members(assessment.assessedOrganizationName) }) },
    ...invitations.map(invite => {
      const name = invite.organizationName ? ta("invitedOrganization", { name: invite.organizationName }) : invite.email || ta("invitedPerson");
      const pending = invite.status === "PENDING";
      return { key: String(invite.id), name, waiting: pending,
        note: pending ? ta("invitationWaiting") : invite.organizationName ? ta("membersCanRead", { count: members(invite.organizationName) }) : ta("invitedCanRead"),
        action: admin && <button type="button" disabled={busy} onClick={() => onRevoke(invite.id, invite.organizationName || invite.email || ta("invitationFallback"))}
          className="min-h-10 px-3 text-sm font-semibold text-red-700 hover:text-red-900">{pending ? ta("cancelInvitation") : ta("removeAccess")}</button> };
    }),
  ];
  return <section aria-labelledby="team-access-title" className="rounded-2xl border border-slate-200 bg-white">
    <h2 id="team-access-title">
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-14 w-full items-center gap-3 px-5 text-left text-base font-bold text-slate-900">
        <span className="flex-1">{ta("peopleAccess")} <span className="text-sm font-normal text-slate-600">· {ta("grantCount", { count: invitations.length + 1, waiting })}</span></span>
        <span aria-hidden="true" className="text-sm font-normal text-slate-500">{open ? ta("hide") : ta("show")}</span>
      </button>
    </h2>
    {open && <ul className="pb-2">{rows.map(row => <li key={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 px-5 py-2.5">
      <div className="min-w-0 flex-[1_1_240px]"><div className="font-semibold">{row.name}</div><div className={cn("text-[13px]", row.waiting ? "text-amber-800" : "text-slate-600")}>{row.note}</div></div>
      {row.action}
    </li>)}</ul>}
  </section>;
}

function InviteDialog({ assessment, onClose, onInvited }: { assessment: AssessmentResponse; onClose: () => void; onInvited: () => void }) {
  const ta = useTranslations("assessment");
  const errors = useTranslations("errors");
  const [email, setEmail] = useState(""); const [organizationId, setOrganizationId] = useState("");
  const [organizations, setOrganizations] = useState<{ id: number; name: string }[]>([]);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState<({ error: true; key: RequestErrorKey } | { error: false; key: "invitationSentEmail" | "organizationInvited"; values?: Record<string, string> }) | null>(null);
  useEffect(() => { void apiClient.get<{ id: number; name: string }[]>("/api/v1/auth/organizations").then(response => setOrganizations(response.data)).catch(() => {}); }, []);
  const send = async (body: object, done: { key: "invitationSentEmail" | "organizationInvited"; values?: Record<string, string> }) => {
    setBusy(true); setMessage(null);
    try { await apiClient.post(`/api/v1/assessments/${assessment.id}/collaboration-invitations`, body); setMessage({ error: false, ...done }); onInvited(); }
    catch (e) { setMessage({ error: true, key: requestErrorKey(e, "sharedOperation") }); } finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} title={ta("invitePeople")} maxWidth="lg">
    <div className="flex flex-col gap-5">
      <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void send({ email }, { key: "invitationSentEmail", values: { email } }).then(() => setEmail("")); }}>
        <label htmlFor="team-invite-email" className="font-semibold">{ta("inviteByEmail")}</label>
        <div className="flex flex-wrap gap-2"><input id="team-invite-email" type="email" required value={email} onChange={event => setEmail(event.target.value)} className={cn(field, "flex-1")} />
          <button className={primary} disabled={busy}>{ta("invite")}</button></div>
        <p className="text-[13px] text-slate-600">{ta("inviteAccountHelp")}</p>
      </form>
      <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void send({ organizationId: Number(organizationId) }, { key: "organizationInvited" }); }}>
        <label htmlFor="team-invite-org" className="font-semibold">{ta("partnerOrganization")}</label>
        <div className="flex flex-wrap gap-2"><select id="team-invite-org" required value={organizationId} onChange={event => setOrganizationId(event.target.value)} className={cn(field, "flex-1")}>
          <option value="">{ta("chooseOrganization")}</option>
          {organizations.filter(organization => organization.id !== assessment.assessedOrganizationId).map(organization => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
        </select><button className={primary} disabled={busy}>{ta("invite")}</button></div>
        <p className="text-[13px] text-slate-600">{ta("organizationInviteHelp")}</p>
      </form>
      <p className="text-[13px] text-slate-600">{ta("inviteAccessHelp")}</p>
      {message && <p role={message.error ? "alert" : "status"} className={cn("text-sm", message.error ? "text-red-700" : "text-emerald-700")}>{message.error ? errors(message.key) : ta(message.key, message.values)}</p>}
    </div>
  </Modal>;
}

export function DetailsDialog({ assessment, onClose, onSaved }: { assessment: AssessmentResponse; onClose: () => void; onSaved: (assessment: AssessmentResponse) => void }) {
  const ta = useTranslations("assessment");
  const errors = useTranslations("errors");
  const [name, setName] = useState(assessment.name || ""); const [context, setContext] = useState(assessment.context || "");
  const [referenceDate, setReferenceDate] = useState(assessment.referenceDate || "");
  const revision = useRef(assessment.metadataRevision);
  const nameInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<RequestErrorKey | null>(null);
  useEffect(() => { if (!busy && (error === "assessmentNameExists" || error === "assessmentNameInvalid")) nameInput.current?.focus(); }, [busy,error]);
  const save = async () => {
    if (busy) return;
    if (!name.trim()) { setError("assessmentNameInvalid"); nameInput.current?.focus(); return; }
    setBusy(true); setError(null);
    try {
      const response = await apiClient.put<AssessmentResponse>(`/api/v1/assessments/${assessment.id}/details`,
        { revision: revision.current, name: name.trim(), context, referenceDate, profilingAnswers: assessment.profiling?.answers });
      onSaved(response.data);
    } catch (e) {
      setError(revision.current !== assessment.metadataRevision ? "sharedDetailsStale" : requestErrorKey(e, "sharedOperation"));
    } finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} closeButtonDisabled={busy} title={ta("assessmentDetails")} maxWidth="lg">
    <form className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      <label className="flex flex-col gap-1.5 font-semibold">{ta("name")}<input ref={nameInput} required disabled={busy} aria-invalid={error === "assessmentNameExists" || error === "assessmentNameInvalid"} className={cn(field, "font-normal")} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="flex flex-col gap-1.5 font-semibold">{ta("detailsContext")}<textarea className={cn(field, "min-h-24 py-2 font-normal")} maxLength={10000} value={context} onChange={event => setContext(event.target.value)} /></label>
      <label className="flex flex-col gap-1.5 font-semibold">{ta("referenceDate")}<input className={cn(field, "font-normal")} type="date" required value={referenceDate} onChange={event => setReferenceDate(event.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-red-700">{errors(error)}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={secondary} onClick={onClose}>{ta("cancel")}</button><button className={primary} disabled={busy}>{busy ? ta("saving") : ta("saveDetails")}</button></div>
    </form>
  </Modal>;
}

function formatDate(format: ReturnType<typeof useFormatter>, value: string) { return value.length === 10 ? formatCalendarDate(format, value) : formatAssessmentTimestamp(format, value, false); }
