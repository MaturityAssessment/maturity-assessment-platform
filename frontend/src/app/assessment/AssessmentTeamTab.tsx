"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import apiClient from "@/api/axios";
import { organizationError } from "@/api/organizations";
import type { AssessmentResponse, MaturityModel, UserDTO } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import type { CollaborationPerson, CollaborationState } from "./sharedAssessments";
import {
  buildTeamModules, canConvertToShared, groupByOrganization, initials, isSharedWorkEditable, keepPeopleWithModules,
  moduleCounts, personLabel, rankPeople, searchPeople, teamPeople, visibleModules, visiblePeople, type TeamModule, type PeopleSelection,
} from "./assessmentTeam";

const primary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50";
const secondary = "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50";
const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";
const QUICK_FILTER_SIZE = 6;

type Props = {
  assessment: AssessmentResponse;
  model: MaturityModel;
  user: UserDTO | null;
  state: CollaborationState | null;
  sharedError: string | null;
  practiceSteps: AssessmentPracticeStep[];
  /** Practice keys whose questions are answered. */
  answeredPracticeKeys: ReadonlySet<string>;
  practiceHref: (step: AssessmentPracticeStep) => string;
  onRefresh: (assessment?: AssessmentResponse) => Promise<void> | void;
  onSubmit: () => void;
  submitting: boolean;
  beforeConvert: () => Promise<boolean>;
  onConversionFinished: () => void;
};

export default function AssessmentTeamTab(props: Props) {
  const { assessment } = props;
  return <div id="assessment-panel-team" role="tabpanel" aria-labelledby="assessment-tab-team" className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10">
    {assessment.shared ? <TeamWorkspace {...props} /> : canConvertToShared(assessment, props.user) ? <ConvertToShared {...props} /> : null}
  </div>;
}

function ConvertToShared({ assessment, beforeConvert, onConversionFinished, onRefresh }: Props) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const convert = async () => {
    if (!window.confirm("Turn this draft into shared work for your organization? Its saved answers and evidence are kept. Nobody can edit a module until you give it to someone.")) return;
    setBusy(true); setError("");
    try {
      if (!await beforeConvert()) throw new Error("Save the current draft before sharing it.");
      const response = await apiClient.post<AssessmentResponse>(`/api/v1/assessments/${assessment.id}/convert-to-shared`);
      await onRefresh(response.data);
    } catch (e) { setError(e instanceof Error && e.message.startsWith("Save") ? e.message : organizationError(e)); }
    finally { setBusy(false); onConversionFinished(); }
  };
  return <section aria-labelledby="team-convert-title" className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6">
    <h1 id="team-convert-title" className="text-2xl font-bold text-slate-900">Answer this assessment as a team</h1>
    <p className="mt-2 text-slate-600">Invite colleagues or partner organizations and give each module to the people who know it best. Everyone on the team can read the whole assessment; only the people a module is given to can change its answers. You review and submit for the team.</p>
    <button type="button" className={cn(primary, "mt-5")} disabled={busy} onClick={() => void convert()}>{busy ? "Sharing..." : "Work on this as a team"}</button>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </section>;
}

function TeamWorkspace({ assessment, model, user, state, sharedError, practiceSteps, answeredPracticeKeys, practiceHref, onRefresh, onSubmit, submitting }: Props) {
  const admin = Boolean(assessment.permissions?.canManage);
  const editable = isSharedWorkEditable(assessment);
  const canAssign = admin && editable;
  const base = `/api/v1/assessments/${assessment.id}`;
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<PeopleSelection>(null);
  const [inviteOpen, setInviteOpen] = useState(false); const [detailsOpen, setDetailsOpen] = useState(false);

  const modules = useMemo(() => buildTeamModules(model.dimensions.flatMap(dimension => dimension.modules.filter(module => module.visible !== false).map(module => {
    const steps = practiceSteps.filter(step => step.module.id === module.id);
    return { moduleId: module.id!, name: module.name, dimensionName: dimension.name, practiceIds: steps.map(step => step.practice.id!),
      answeredPractices: steps.filter(step => answeredPracticeKeys.has(step.key)).length };
  })), state, admin), [model, practiceSteps, answeredPracticeKeys, state, admin]);
  const people = useMemo(() => teamPeople(state, admin), [state, admin]);
  const counts = useMemo(() => moduleCounts(modules), [modules]);
  const online = new Set(state?.practices.map(practice => practice.editorId));
  const shownPeople = visiblePeople(people, selected);
  const unassigned = modules.filter(module => module.assignees.length === 0);
  const mine = modules.filter(module => module.assignees.some(person => person.id === user?.id));

  const run = async (action?: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await action?.(); await onRefresh(); } catch (e) { setError(organizationError(e)); } finally { setBusy(false); }
  };
  const setAssignees = (module: TeamModule, ids: number[]) => run(() => apiClient.put(`${base}/modules/${module.moduleId}/assignees`, { userIds: ids }));
  const toggle = (module: TeamModule, personId: number) => {
    const ids = module.assignees.map(person => person.id);
    void setAssignees(module, ids.includes(personId) ? ids.filter(id => id !== personId) : [...ids, personId]);
  };

  const nextStep = practiceSteps.find(step => mine.some(module => module.moduleId === step.module.id) && !answeredPracticeKeys.has(step.key))
    ?? practiceSteps.find(step => mine.some(module => module.moduleId === step.module.id));

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-[1_1_320px]">
        <h1 className="text-2xl font-bold text-slate-900">Who answers which module</h1>
        <p className="mt-1 text-slate-600">{admin ? "Give each module to the people who will answer it." : "Who answers each module."} Everyone on the team can read the whole assessment.</p>
      </div>
      {admin && editable && <button type="button" className={primary} onClick={() => setInviteOpen(true)}>Invite people</button>}
    </div>

    {!admin && mine.length > 0 && <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-indigo-200 bg-white px-5 py-4">
      <p className="min-w-0 flex-[1_1_260px]"><strong>You answer {mine.map(module => module.name).join(", ")}.</strong>{" "}
        <span className="text-slate-600">{mine.reduce((sum, module) => sum + module.answeredPractices, 0)} of {mine.reduce((sum, module) => sum + module.totalPractices, 0)} practices answered.</span></p>
      {nextStep && editable && <Link href={practiceHref(nextStep)} className={primary}>Continue your part</Link>}
    </div>}

    {state && unassigned.length > 0 && <p role="status" className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-orange-950">
      <strong>{unassigned.length === 1 ? "1 module has nobody assigned:" : `${unassigned.length} modules have nobody assigned:`}</strong>{" "}
      {unassigned.map(module => module.name).join(", ")}. {admin ? "Nobody can answer them until you assign someone." : "An administrator needs to assign them."}
    </p>}
    {(error || sharedError) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {error || sharedError}{" "}<button type="button" className="font-semibold underline" disabled={busy} onClick={() => void run()}>Try again</button>
    </div>}

    {!state ? !(error || sharedError) && <p role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">Loading the team...</p> : <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="View" className="hidden rounded-lg bg-slate-200 p-0.5 sm:inline-flex">
          {([["grid", "Grid"], ["list", "List"]] as const).map(([option, label]) => <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}
            className={cn("min-h-9 rounded-md px-3.5 text-sm", view === option ? "bg-white font-bold text-slate-900 shadow-sm" : "font-medium text-slate-700")}>{label}</button>)}
        </div>
        <PeopleFilter people={people} counts={counts} viewerId={user?.id} online={online} selected={selected} onChange={setSelected} />
        <span className="text-sm text-slate-600">{selected !== null ? `Showing ${shownPeople.length} of ${people.length} people` : `${people.length} ${people.length === 1 ? "person" : "people"}`}</span>
        {admin && <button type="button" onClick={() => setSelected(keepPeopleWithModules(people, selected, counts))}
          className="min-h-10 rounded-full border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 hover:bg-slate-50">Only people with modules</button>}
        {selected !== null && <button type="button" onClick={() => setSelected(null)} className="min-h-10 px-2 text-sm font-semibold text-indigo-700 hover:text-indigo-900">Clear filters</button>}
      </div>

      {view === "grid" && <div className="hidden sm:block">
        <AssignmentGrid modules={modules} people={shownPeople} counts={counts} online={online} viewerId={user?.id} canAssign={canAssign} busy={busy} onToggle={toggle} />
      </div>}
      <div className={cn(view === "grid" && "sm:hidden")}>
        <AssignmentList modules={visibleModules(modules, selected)} people={people} counts={counts} canAssign={canAssign} busy={busy}
          onAssign={(module, personId) => void setAssignees(module, [...module.assignees.map(person => person.id), personId])}
          onRemove={(module, personId) => void setAssignees(module, module.assignees.map(person => person.id).filter(id => id !== personId))} />
      </div>
    </>}

    {state && admin && <AccessSection assessment={assessment} state={state} admin={admin && editable} busy={busy}
      onRevoke={(id, label) => { if (window.confirm(`Remove access for ${label}? Their module assignments are removed too.`)) void run(() => apiClient.post(`${base}/collaboration-invitations/${id}/revoke`)); }} />}

    <section aria-labelledby="team-about-title" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm">
      <h2 id="team-about-title" className="font-semibold text-slate-600">About</h2>
      {assessment.campaignName && <span><strong>{assessment.campaignName}</strong> campaign</span>}
      {assessment.campaignEndsAt && <span>Closes <strong>{formatDate(assessment.campaignEndsAt)}</strong></span>}
      {assessment.referenceDate && <span>Reference date {formatDate(assessment.referenceDate)}</span>}
      {assessment.context && <span className="min-w-0 basis-full text-slate-600 sm:basis-auto">{assessment.context}</span>}
      <span className="flex-1" />
      {admin && editable && <button type="button" className={secondary} onClick={() => setDetailsOpen(true)}>Edit details</button>}
    </section>

    {assessment.permissions?.canSubmit ? <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4">
      <p className="min-w-0 flex-[1_1_320px] text-sm text-slate-700"><strong className="text-slate-900">Submitting.</strong> You submit the latest saved answers for the whole team. People who are still editing are told before their work closes.</p>
      <button type="button" className={secondary} disabled={submitting} onClick={onSubmit}>{assessment.status === "CHANGES_REQUESTED" ? "Resubmit for the team" : "Submit for the team"}</button>
    </section> : <p className="text-sm text-slate-600">An organization administrator reviews the answers and submits for the team.</p>}

    {inviteOpen && <InviteDialog assessment={assessment} onClose={() => setInviteOpen(false)} onInvited={() => void onRefresh()} />}
    {detailsOpen && <DetailsDialog assessment={assessment} onClose={() => setDetailsOpen(false)} onSaved={updated => { setDetailsOpen(false); void onRefresh(updated); }} />}
  </div>;
}

function Avatar({ person, online, size = "md", className }: { person: CollaborationPerson; online?: boolean; size?: "sm" | "md"; className?: string }) {
  return <span aria-hidden="true" className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-950",
    size === "sm" ? "size-7 text-[11px]" : "size-8 text-xs", className)}>
    {initials(person)}
    {online && <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-emerald-500" />}
  </span>;
}

function PeopleFilter({ people, counts, viewerId, online, selected, onChange }: {
  people: CollaborationPerson[]; counts: Map<number, number>; viewerId?: number; online: Set<number>;
  selected: PeopleSelection; onChange: (ids: PeopleSelection) => void;
}) {
  const [open, setOpen] = useState(false); const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const ranked = rankPeople(people, counts, viewerId);
  const quick = ranked.slice(0, QUICK_FILTER_SIZE);
  const toggle = (id: number) => {
    const next = selected?.includes(id) ? selected.filter(value => value !== id) : [...(selected ?? []), id];
    onChange(next.length ? next : null);
  };
  const label = (person: CollaborationPerson) => person.id === viewerId ? `${personLabel(person)} (you)` : personLabel(person);
  return <div ref={ref} className="relative flex items-center">
    <div role="group" aria-label="Filter by people" className="flex items-center pl-1.5">
      {quick.map((person, index) => <button key={person.id} type="button" aria-pressed={Boolean(selected?.includes(person.id))} title={label(person)}
        aria-label={`Show ${label(person)}`} onClick={() => toggle(person.id)} style={{ zIndex: QUICK_FILTER_SIZE - index }}
        className={cn("-ml-1.5 rounded-full p-0.5", Boolean(selected?.includes(person.id)) ? "bg-indigo-600" : "bg-white")}>
        <Avatar person={person} online={online.has(person.id)} className="size-9" />
      </button>)}
      {people.length > quick.length && <button type="button" aria-expanded={open} aria-label="Choose people" onClick={() => { setOpen(value => !value); setQuery(""); }}
        className="-ml-1.5 inline-flex size-10 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-900">+{people.length - quick.length}</button>}
      {people.length <= quick.length && people.length > 1 && <button type="button" aria-expanded={open} onClick={() => { setOpen(value => !value); setQuery(""); }}
        className="ml-2 min-h-10 px-1 text-sm font-semibold text-indigo-700">Choose</button>}
    </div>
    {open && <div className="absolute left-0 top-full z-30 mt-2 w-[min(400px,calc(100vw-2rem))] rounded-xl border border-slate-300 bg-white p-3 shadow-xl">
      <label htmlFor="team-people-search" className="mb-1.5 block text-sm text-slate-600">Show people</label>
      <input id="team-people-search" autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or organization" className={field} />
      <div className="mt-2 max-h-72 overflow-y-auto">
        {groupByOrganization(searchPeople(ranked, query)).map(group => <div key={group.organization}>
          <div className="px-2 pb-0.5 pt-2 text-xs font-bold text-slate-600">{group.organization}</div>
          {group.members.map(person => <label key={person.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 hover:bg-slate-50">
            <input type="checkbox" className="size-4 accent-indigo-600" checked={Boolean(selected?.includes(person.id))} onChange={() => toggle(person.id)} />
            <Avatar person={person} size="sm" />
            <span className="min-w-0 flex-1 truncate">{label(person)}</span>
            <span className="text-xs text-slate-600">{moduleLabel(counts.get(person.id) ?? 0)}</span>
          </label>)}
        </div>)}
        {searchPeople(people, query).length === 0 && <p className="p-2 text-sm text-slate-600">Nobody matches.</p>}
      </div>
    </div>}
  </div>;
}

function AssignmentGrid({ modules, people, counts, online, viewerId, canAssign, busy, onToggle }: {
  modules: TeamModule[]; people: CollaborationPerson[]; counts: Map<number, number>; online: Set<number>; viewerId?: number;
  canAssign: boolean; busy: boolean; onToggle: (module: TeamModule, personId: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ left: false, right: false });
  useEffect(() => {
    const element = scroller.current; if (!element) return;
    const measure = () => setOverflow({ left: element.scrollLeft > 0, right: element.scrollLeft + element.clientWidth < element.scrollWidth - 1 });
    measure(); element.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure); observer.observe(element);
    return () => { element.removeEventListener("scroll", measure); observer.disconnect(); };
  }, [people.length]);
  const scroll = (direction: number) => scroller.current?.scrollBy({ left: direction * 320, behavior: "smooth" });
  const scrolling = overflow.left || overflow.right;
  const sticky = cn("sticky left-0 z-10 bg-white", scrolling && "shadow-[6px_0_8px_-6px_rgba(15,23,42,0.25)]");
  if (people.length === 0) return <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">Nobody matches the filter.</p>;
  return <div>
    <div className="relative">
      <div ref={scroller} className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full border-collapse">
          <thead><tr>
            <th scope="col" className={cn(sticky, "min-w-60 border-b border-slate-200 px-5 py-3.5 text-left text-sm font-semibold text-slate-600")}>Module</th>
            {people.map(person => <th key={person.id} scope="col" className="w-[104px] min-w-[104px] border-b border-slate-200 px-1.5 py-3 align-bottom font-normal">
              <div className="flex flex-col items-center gap-1 text-center">
                <Avatar person={person} online={online.has(person.id)} />
                <span title={personLabel(person)} className="line-clamp-2 break-words text-[13px] font-bold leading-tight text-slate-900">{person.id === viewerId ? "You" : personLabel(person)}</span>
                <span className="text-xs leading-tight text-slate-600">{moduleLabel(counts.get(person.id) ?? 0)}</span>
              </div>
            </th>)}
            <th scope="col" className="w-44 border-b border-slate-200 px-5 py-3.5 text-left text-sm font-semibold text-slate-600">Progress</th>
          </tr></thead>
          <tbody>{modules.map(module => <tr key={module.moduleId} className="border-t border-slate-100">
            <th scope="row" className={cn(sticky, "px-5 py-2.5 text-left font-semibold text-slate-900")}>
              {module.name}<ModuleNote module={module} />
            </th>
            {people.map(person => {
              const on = module.assignees.some(assignee => assignee.id === person.id);
              const name = personLabel(person);
              return <td key={person.id} className={cn("p-1 text-center", person.id === viewerId && "bg-slate-50")}>
                {canAssign ? <button type="button" role="checkbox" aria-checked={on} disabled={busy} onClick={() => onToggle(module, person.id)}
                  aria-label={`${on ? "Remove" : "Assign"} ${name} ${on ? "from" : "to"} ${module.name}`}
                  className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-indigo-50 disabled:cursor-wait">
                  <span aria-hidden="true" className={cn("flex size-6 items-center justify-center rounded-md text-sm font-bold text-white", on ? "bg-indigo-600" : "border-2 border-slate-400 bg-white")}>{on && "✓"}</span>
                </button> : on ? <span role="img" aria-label={`${name} answers ${module.name}`} className="font-bold text-indigo-700">✓</span> : null}
              </td>;
            })}
            <td className="whitespace-nowrap px-5 py-2.5 text-sm text-slate-700"><Progress module={module} /></td>
          </tr>)}</tbody>
        </table>
      </div>
      {overflow.right && <div aria-hidden="true" className="pointer-events-none absolute inset-y-px right-px w-14 rounded-r-2xl bg-gradient-to-r from-white/0 to-white" />}
    </div>
    {scrolling && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600">
      <span>Scroll sideways for all {people.length} people. Module names stay in place. Pick people above to narrow the grid.</span>
      <span className="flex gap-1.5">
        <button type="button" aria-label="Scroll to earlier people" disabled={!overflow.left} onClick={() => scroll(-1)} className={cn(secondary, "size-9 px-0")}><ChevronLeft className="size-4" /></button>
        <button type="button" aria-label="Scroll to more people" disabled={!overflow.right} onClick={() => scroll(1)} className={cn(secondary, "size-9 px-0")}><ChevronRight className="size-4" /></button>
      </span>
    </div>}
  </div>;
}

function AssignmentList({ modules, people, counts, canAssign, busy, onAssign, onRemove }: {
  modules: TeamModule[]; people: CollaborationPerson[]; counts: Map<number, number>; canAssign: boolean; busy: boolean;
  onAssign: (module: TeamModule, personId: number) => void; onRemove: (module: TeamModule, personId: number) => void;
}) {
  const [picking, setPicking] = useState<number | null>(null); const [query, setQuery] = useState("");
  if (modules.length === 0) return <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">None of the selected people have modules yet.</p>;
  return <ul className="rounded-2xl border border-slate-200 bg-white">
    {modules.map((module, index) => {
      const candidates = searchPeople(people.filter(person => !module.assignees.some(assignee => assignee.id === person.id)), query);
      const open = picking === module.moduleId;
      return <li key={module.moduleId} className={cn("px-4 py-3 sm:px-5", index > 0 && "border-t border-slate-100")}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <div className="min-w-0 flex-[1_1_220px]">
            <div className="font-semibold text-slate-900">{module.name}</div>
            <div className="text-[13px] text-slate-600">{module.dimensionName} · {module.answeredPractices} of {module.totalPractices} practices</div>
            <ModuleNote module={module} hideProgress />
          </div>
          <ul aria-label={`People who answer ${module.name}`} className="flex flex-[2_1_260px] flex-wrap gap-1.5">
            {[...module.assignees, ...module.inactiveAssignees].map(person => {
              const inactive = module.inactiveAssignees.includes(person);
              return <li key={person.id} className={cn("inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-sm", inactive ? "border border-dashed border-slate-300 text-slate-600" : "bg-slate-100")}>
                <Avatar person={person} size="sm" />{personLabel(person)}{inactive && " (no access)"}
                {canAssign && !inactive && <button type="button" disabled={busy} onClick={() => onRemove(module, person.id)} aria-label={`Remove ${personLabel(person)} from ${module.name}`}
                  className="-mr-1.5 inline-flex size-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200"><X className="size-3.5" /></button>}
              </li>;
            })}
            {canAssign && <li><button type="button" aria-expanded={open} onClick={() => { setPicking(open ? null : module.moduleId); setQuery(""); }}
              className={cn("min-h-9 rounded-full border border-dashed px-3 text-sm font-semibold", module.assignees.length ? "border-slate-400 text-slate-700" : "border-orange-400 text-orange-800")}>+ Assign</button></li>}
          </ul>
        </div>
        {open && <div className="mt-2.5 max-w-md rounded-xl border border-slate-300 p-2.5 shadow-lg">
          <label htmlFor={`assign-${module.moduleId}`} className="mb-1.5 block text-[13px] text-slate-600">Give {module.name} to</label>
          <input id={`assign-${module.moduleId}`} autoFocus value={query} onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === "Escape") setPicking(null); }} placeholder="Search name or organization" className={field} />
          {candidates.slice(0, 5).map(person => <button key={person.id} type="button" disabled={busy} onClick={() => { onAssign(module, person.id); setPicking(null); }}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-slate-50">
            <Avatar person={person} size="sm" /><span className="min-w-0 flex-1 truncate">{personLabel(person)}</span>
            <span className="text-xs text-slate-600">{person.organizationName} · {moduleLabel(counts.get(person.id) ?? 0)}</span>
          </button>)}
          <p className="px-2 pt-1.5 text-[13px] text-slate-600">{candidates.length > 5 ? `${candidates.length - 5} more. Type to narrow the list.` : candidates.length === 0 ? "Nobody matches. Invite them first." : ""}</p>
        </div>}
      </li>;
    })}
  </ul>;
}

function ModuleNote({ module, hideProgress }: { module: TeamModule; hideProgress?: boolean }) {
  const [text, tone] = module.assignees.length === 0 ? ["Nobody can edit this yet", "text-orange-700"]
    : module.activeEditorName ? [`${module.activeEditorName} is answering now`, "text-amber-800"]
    : module.totalPractices > 0 && module.answeredPractices === module.totalPractices ? ["✓ All answered", "text-emerald-700"]
    : hideProgress ? ["", ""] : [`${module.totalPractices} ${module.totalPractices === 1 ? "practice" : "practices"}`, "text-slate-600"];
  return text ? <div className={cn("text-[13px] font-normal", tone)}>{text}</div> : null;
}

function Progress({ module }: { module: TeamModule }) {
  const percent = module.totalPractices ? Math.round(module.answeredPractices / module.totalPractices * 100) : 0;
  return <div className="flex items-center gap-2.5">
    <div aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-teal-600" style={{ width: `${percent}%` }} /></div>
    {module.answeredPractices} of {module.totalPractices}
  </div>;
}

function AccessSection({ assessment, state, admin, busy, onRevoke }: {
  assessment: AssessmentResponse; state: CollaborationState | null; admin: boolean; busy: boolean; onRevoke: (id: number, label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const invitations = (state?.invitations ?? []).filter(invite => invite.status === "PENDING" || invite.status === "ACCEPTED");
  const waiting = invitations.filter(invite => invite.status === "PENDING").length;
  const members = (organization?: string) => state?.eligiblePeople.filter(person => person.organizationName === organization).length ?? 0;
  const rows: { key: string; name: string; note: string; waiting?: boolean; action?: ReactNode }[] = [
    { key: "own", name: assessment.assessedOrganizationName || "Your organization", note: `${members(assessment.assessedOrganizationName)} ${members(assessment.assessedOrganizationName) === 1 ? "member" : "members"} · assessed organization` },
    ...invitations.map(invite => {
      const name = invite.organizationName ? `${invite.organizationName} (invited organization)` : invite.email || "Invited person";
      const pending = invite.status === "PENDING";
      return { key: String(invite.id), name, waiting: pending,
        note: pending ? "Invitation waiting for a reply" : invite.organizationName ? `${members(invite.organizationName)} ${members(invite.organizationName) === 1 ? "member" : "members"} can read` : "Invited individually · can read",
        action: admin && <button type="button" disabled={busy} onClick={() => onRevoke(invite.id, invite.organizationName || invite.email || "this invitation")}
          className="min-h-10 px-3 text-sm font-semibold text-red-700 hover:text-red-900">{pending ? "Cancel invitation" : "Remove access"}</button> };
    }),
  ];
  return <section aria-labelledby="team-access-title" className="rounded-2xl border border-slate-200 bg-white">
    <h2 id="team-access-title">
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-14 w-full items-center gap-3 px-5 text-left text-base font-bold text-slate-900">
        <span className="flex-1">People with access <span className="text-sm font-normal text-slate-600">· {invitations.length + 1} {invitations.length ? "grants" : "grant"}{waiting ? ` · ${waiting} waiting` : ""}</span></span>
        <span aria-hidden="true" className="text-sm font-normal text-slate-500">{open ? "Hide ▴" : "Show ▾"}</span>
      </button>
    </h2>
    {open && <ul className="pb-2">{rows.map(row => <li key={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 px-5 py-2.5">
      <div className="min-w-0 flex-[1_1_240px]"><div className="font-semibold">{row.name}</div><div className={cn("text-[13px]", row.waiting ? "text-amber-800" : "text-slate-600")}>{row.note}</div></div>
      {row.action}
    </li>)}</ul>}
  </section>;
}

function InviteDialog({ assessment, onClose, onInvited }: { assessment: AssessmentResponse; onClose: () => void; onInvited: () => void }) {
  const [email, setEmail] = useState(""); const [organizationId, setOrganizationId] = useState("");
  const [organizations, setOrganizations] = useState<{ id: number; name: string }[]>([]);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  useEffect(() => { void apiClient.get<{ id: number; name: string }[]>("/api/v1/auth/organizations").then(response => setOrganizations(response.data)).catch(() => {}); }, []);
  const send = async (body: object, done: string) => {
    setBusy(true); setMessage(null);
    try { await apiClient.post(`/api/v1/assessments/${assessment.id}/collaboration-invitations`, body); setMessage({ error: false, text: done }); onInvited(); }
    catch (e) { setMessage({ error: true, text: organizationError(e) }); } finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} title="Invite people" maxWidth="lg">
    <div className="flex flex-col gap-5">
      <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void send({ email }, `Invitation sent to ${email}.`).then(() => setEmail("")); }}>
        <label htmlFor="team-invite-email" className="font-semibold">A person, by email</label>
        <div className="flex flex-wrap gap-2"><input id="team-invite-email" type="email" required value={email} onChange={event => setEmail(event.target.value)} className={cn(field, "flex-1")} />
          <button className={primary} disabled={busy}>Invite</button></div>
        <p className="text-[13px] text-slate-600">They accept from their Dashboard and need an account.</p>
      </form>
      <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void send({ organizationId: Number(organizationId) }, "Invitation sent to the organization."); }}>
        <label htmlFor="team-invite-org" className="font-semibold">A partner organization</label>
        <div className="flex flex-wrap gap-2"><select id="team-invite-org" required value={organizationId} onChange={event => setOrganizationId(event.target.value)} className={cn(field, "flex-1")}>
          <option value="">Choose organization</option>
          {organizations.filter(organization => organization.id !== assessment.assessedOrganizationId).map(organization => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
        </select><button className={primary} disabled={busy}>Invite</button></div>
        <p className="text-[13px] text-slate-600">Its administrator accepts for all its members.</p>
      </form>
      <p className="text-[13px] text-slate-600">Invited people can read the whole assessment. Give them modules on the Team tab once they accept.</p>
      {message && <p role={message.error ? "alert" : "status"} className={cn("text-sm", message.error ? "text-red-700" : "text-emerald-700")}>{message.text}</p>}
    </div>
  </Modal>;
}

function DetailsDialog({ assessment, onClose, onSaved }: { assessment: AssessmentResponse; onClose: () => void; onSaved: (assessment: AssessmentResponse) => void }) {
  const [name, setName] = useState(assessment.name || ""); const [context, setContext] = useState(assessment.context || "");
  const [referenceDate, setReferenceDate] = useState(assessment.referenceDate || "");
  const revision = useRef(assessment.metadataRevision);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const save = async () => {
    setBusy(true); setError("");
    try {
      const response = await apiClient.put<AssessmentResponse>(`/api/v1/assessments/${assessment.id}/shared-details`,
        { revision: revision.current, name, context, referenceDate, profilingAnswers: assessment.profiling?.answers });
      onSaved(response.data);
    } catch (e) {
      setError(revision.current !== assessment.metadataRevision ? "Someone changed these details while you were editing. Close this dialog and open it again to see the latest version." : organizationError(e));
    } finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} title="Assessment details" maxWidth="lg">
    <form className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      <label className="flex flex-col gap-1.5 font-semibold">Name<input className={cn(field, "font-normal")} maxLength={255} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="flex flex-col gap-1.5 font-semibold">Context<textarea className={cn(field, "min-h-24 py-2 font-normal")} maxLength={10000} value={context} onChange={event => setContext(event.target.value)} /></label>
      <label className="flex flex-col gap-1.5 font-semibold">Reference date<input className={cn(field, "font-normal")} type="date" required value={referenceDate} onChange={event => setReferenceDate(event.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={secondary} onClick={onClose}>Cancel</button><button className={primary} disabled={busy}>{busy ? "Saving..." : "Save details"}</button></div>
    </form>
  </Modal>;
}

function moduleLabel(count: number) { return count === 0 ? "no modules" : `${count} ${count === 1 ? "module" : "modules"}`; }
function formatDate(value: string) { return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); }
