"use client";
import { useFormatter } from "next-intl";

import type { AssessmentTranslator } from "@/app/assessment/assessmentMessages";
import { useTranslations } from "next-intl";

import apiClient from "@/api/axios";
import type { AssessmentResponse, MaturityModel, UserDTO } from "@/api/types";
import { Modal } from "@/components/ui/modal";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { formatAssessmentTimestamp, formatCalendarDate } from "./assessmentDates";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import {
  buildTeamModules,
  canConvertToShared,
  groupByOrganization,
  initials,
  isSharedWorkEditable,
  keepPeopleWithModules,
  moduleCounts,
  personLabel,
  rankPeople,
  searchPeople,
  teamPeople,
  visibleModules,
  visiblePeople,
  type PeopleSelection,
  type TeamModule,
} from "./assessmentTeam";
import type { CollaborationPerson, CollaborationState } from "./sharedAssessments";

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
  const ta = useTranslations("assessment");
  const errors = useTranslations("errors");
  const [busy, setBusy] = useState(false); const [error, setError] = useState<RequestErrorKey | null>(null);
  const convert = async () => {
    if (!window.confirm(ta("shareConfirm"))) return;
    setBusy(true); setError(null);
    try {
      if (!await beforeConvert()) { setError("sharedSaveBeforeSharing"); return; }
      const response = await apiClient.post<AssessmentResponse>(`/api/v1/assessments/${assessment.id}/convert-to-shared`);
      await onRefresh(response.data);
    } catch (e) { setError(requestErrorKey(e, "sharedOperation")); }
    finally { setBusy(false); onConversionFinished(); }
  };
  return <section aria-labelledby="team-convert-title" className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6">
    <h1 id="team-convert-title" className="text-2xl font-bold text-slate-900">{ta("teamHeading")}</h1>
    <p className="mt-2 text-slate-600">{ta("teamHelp")}</p>
    <button type="button" className={cn(primary, "mt-5")} disabled={busy} onClick={() => void convert()}>{busy ? ta("sharing") : ta("shareWork")}</button>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{errors(error)}</p>}
  </section>;
}

function TeamWorkspace({ assessment, model, user, state, sharedError, practiceSteps, answeredPracticeKeys, practiceHref, onRefresh, onSubmit, submitting }: Props) {
  const format = useFormatter();
  const ta = useTranslations("assessment");
  const errors = useTranslations("errors");
  const admin = Boolean(assessment.permissions?.canManage);
  const editable = isSharedWorkEditable(assessment);
  const canAssign = admin && editable;
  const base = `/api/v1/assessments/${assessment.id}`;
  const [busy, setBusy] = useState(false); const [error, setError] = useState<RequestErrorKey | null>(null);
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
    setBusy(true); setError(null);
    try { await action?.(); await onRefresh(); } catch (e) { setError(requestErrorKey(e, "sharedOperation")); } finally { setBusy(false); }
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
        <h1 className="text-2xl font-bold text-slate-900">{ta("moduleAssignments")}</h1>
        <p className="mt-1 text-slate-600">{admin ? ta("assignModulesHelp") : ta("moduleAssignmentsHelp")} {ta("teamReadHelp")}</p>
      </div>
      {admin && editable && <button type="button" className={primary} onClick={() => setInviteOpen(true)}>{ta("invitePeople")}</button>}
    </div>

    {!admin && mine.length > 0 && <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-indigo-200 bg-white px-5 py-4">
      <p className="min-w-0 flex-[1_1_260px]"><strong>{ta("yourModules", { names: mine.map(module => module.name).join(", ") })}</strong>{" "}
        <span className="text-slate-600">{ta("answeredPractices", { count: mine.reduce((sum, module) => sum + module.answeredPractices, 0), total: mine.reduce((sum, module) => sum + module.totalPractices, 0) })}</span></p>
      {nextStep && editable && <Link href={practiceHref(nextStep)} className={primary}>{ta("continuePart")}</Link>}
    </div>}

    {state && unassigned.length > 0 && <p role="status" className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-orange-950">
      <strong>{ta("unassignedModules", { count: unassigned.length })}</strong>{" "}
      {unassigned.map(module => module.name).join(", ")}. {admin ? ta("unassignedAdminHelp") : ta("unassignedHelp")}
    </p>}
    {(error || sharedError) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {error ? errors(error) : sharedError}{" "}<button type="button" className="font-semibold underline" disabled={busy} onClick={() => void run()}>{ta("tryAgain")}</button>
    </div>}

    {!state ? !(error || sharedError) && <p role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">{ta("loadingTeam")}</p> : <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label={ta("view")} className="hidden rounded-lg bg-slate-200 p-0.5 sm:inline-flex">
          {([["grid", ta("grid")], ["list", ta("list")]] as const).map(([option, label]) => <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}
            className={cn("min-h-9 rounded-md px-3.5 text-sm", view === option ? "bg-white font-bold text-slate-900 shadow-sm" : "font-medium text-slate-700")}>{label}</button>)}
        </div>
        <PeopleFilter people={people} counts={counts} viewerId={user?.id} online={online} selected={selected} onChange={setSelected} />
        <span className="text-sm text-slate-600">{selected !== null ? ta("peopleShown", { shown: shownPeople.length, total: people.length }) : ta("peopleCount", { count: people.length })}</span>
        {admin && <button type="button" onClick={() => setSelected(keepPeopleWithModules(people, selected, counts))}
          className="min-h-10 rounded-full border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 hover:bg-slate-50">{ta("peopleWithModules")}</button>}
        {selected !== null && <button type="button" onClick={() => setSelected(null)} className="min-h-10 px-2 text-sm font-semibold text-indigo-700 hover:text-indigo-900">{ta("clearFilters")}</button>}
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
      onRevoke={(id, label) => { if (window.confirm(ta("removeAccessConfirm", { name: label }))) void run(() => apiClient.post(`${base}/collaboration-invitations/${id}/revoke`)); }} />}

    <section aria-labelledby="team-about-title" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm">
      <h2 id="team-about-title" className="font-semibold text-slate-600">{ta("about")}</h2>
      {assessment.campaignName && <span>{ta("campaignName", { name: assessment.campaignName })}</span>}
      {assessment.campaignEndsAt && <span>{ta("campaignCloses", { date: formatDate(format, assessment.campaignEndsAt) })}</span>}
      {assessment.referenceDate && <span>{ta("teamReferenceDate", { date: formatDate(format, assessment.referenceDate) })}</span>}
      {assessment.context && <span className="min-w-0 basis-full text-slate-600 sm:basis-auto">{assessment.context}</span>}
      <span className="flex-1" />
      {admin && editable && <button type="button" className={secondary} onClick={() => setDetailsOpen(true)}>{ta("editDetails")}</button>}
    </section>

    {assessment.permissions?.canSubmit ? <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4">
      <p className="min-w-0 flex-[1_1_320px] text-sm text-slate-700"><strong className="text-slate-900">{ta("submittingHeading")}</strong> {ta("teamSubmitHelp")}</p>
      <button type="button" className={secondary} disabled={submitting} onClick={onSubmit}>{assessment.status === "CHANGES_REQUESTED" ? ta("resubmitTeam") : ta("submitTeam")}</button>
    </section> : <p className="text-sm text-slate-600">{ta("teamSubmitAdmin")}</p>}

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
  const ta = useTranslations("assessment");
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
  const label = (person: CollaborationPerson) => person.id === viewerId ? ta("personYou", { name: personLabel(person) }) : personLabel(person);
  return <div ref={ref} className="relative flex items-center">
    <div role="group" aria-label={ta("filterPeople")} className="flex items-center pl-1.5">
      {quick.map((person, index) => <button key={person.id} type="button" aria-pressed={Boolean(selected?.includes(person.id))} title={label(person)}
        aria-label={ta("showPerson", { name: label(person) })} onClick={() => toggle(person.id)} style={{ zIndex: QUICK_FILTER_SIZE - index }}
        className={cn("-ml-1.5 rounded-full p-0.5", Boolean(selected?.includes(person.id)) ? "bg-indigo-600" : "bg-white")}>
        <Avatar person={person} online={online.has(person.id)} className="size-9" />
      </button>)}
      {people.length > quick.length && <button type="button" aria-expanded={open} aria-label={ta("choosePeople")} onClick={() => { setOpen(value => !value); setQuery(""); }}
        className="-ml-1.5 inline-flex size-10 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-900">+{people.length - quick.length}</button>}
      {people.length <= quick.length && people.length > 1 && <button type="button" aria-expanded={open} onClick={() => { setOpen(value => !value); setQuery(""); }}
        className="ml-2 min-h-10 px-1 text-sm font-semibold text-indigo-700">{ta("choose")}</button>}
    </div>
    {open && <div className="absolute left-0 top-full z-30 mt-2 w-[min(400px,calc(100vw-2rem))] rounded-xl border border-slate-300 bg-white p-3 shadow-xl">
      <label htmlFor="team-people-search" className="mb-1.5 block text-sm text-slate-600">{ta("showPeople")}</label>
      <input id="team-people-search" autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder={ta("searchPeople")} className={field} />
      <div className="mt-2 max-h-72 overflow-y-auto">
        {groupByOrganization(ta, searchPeople(ranked, query)).map(group => <div key={group.key}>
          <div className="px-2 pb-0.5 pt-2 text-xs font-bold text-slate-600">{group.organization}</div>
          {group.members.map(person => <label key={person.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 hover:bg-slate-50">
            <input type="checkbox" className="size-4 accent-indigo-600" checked={Boolean(selected?.includes(person.id))} onChange={() => toggle(person.id)} />
            <Avatar person={person} size="sm" />
            <span className="min-w-0 flex-1 truncate">{label(person)}</span>
            <span className="text-xs text-slate-600">{moduleLabel(ta, counts.get(person.id) ?? 0)}</span>
          </label>)}
        </div>)}
        {searchPeople(people, query).length === 0 && <p className="p-2 text-sm text-slate-600">{ta("nobodyMatches")}</p>}
      </div>
    </div>}
  </div>;
}

function AssignmentGrid({ modules, people, counts, online, viewerId, canAssign, busy, onToggle }: {
  modules: TeamModule[]; people: CollaborationPerson[]; counts: Map<number, number>; online: Set<number>; viewerId?: number;
  canAssign: boolean; busy: boolean; onToggle: (module: TeamModule, personId: number) => void;
}) {
  const ta = useTranslations("assessment");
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
  if (people.length === 0) return <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">{ta("nobodyMatchesFilter")}</p>;
  return <div>
    <div className="relative">
      <div ref={scroller} className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full border-collapse">
          <thead><tr>
            <th scope="col" className={cn(sticky, "min-w-60 border-b border-slate-200 px-5 py-3.5 text-left text-sm font-semibold text-slate-600")}>{ta("module")}</th>
            {people.map(person => <th key={person.id} scope="col" className="w-[104px] min-w-[104px] border-b border-slate-200 px-1.5 py-3 align-bottom font-normal">
              <div className="flex flex-col items-center gap-1 text-center">
                <Avatar person={person} online={online.has(person.id)} />
                <span title={personLabel(person)} className="line-clamp-2 break-words text-[13px] font-bold leading-tight text-slate-900">{person.id === viewerId ? ta("you") : personLabel(person)}</span>
                <span className="text-xs leading-tight text-slate-600">{moduleLabel(ta, counts.get(person.id) ?? 0)}</span>
              </div>
            </th>)}
            <th scope="col" className="w-44 border-b border-slate-200 px-5 py-3.5 text-left text-sm font-semibold text-slate-600">{ta("progress")}</th>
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
                  aria-label={ta(on ? "removePerson" : "assignPerson", { name, module: module.name })}
                  className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-indigo-50 disabled:cursor-wait">
                  <span aria-hidden="true" className={cn("flex size-6 items-center justify-center rounded-md text-sm font-bold text-white", on ? "bg-indigo-600" : "border-2 border-slate-400 bg-white")}>{on && "✓"}</span>
                </button> : on ? <span role="img" aria-label={ta("personModule", { name, module: module.name })} className="font-bold text-indigo-700">✓</span> : null}
              </td>;
            })}
            <td className="whitespace-nowrap px-5 py-2.5 text-sm text-slate-700"><Progress module={module} /></td>
          </tr>)}</tbody>
        </table>
      </div>
      {overflow.right && <div aria-hidden="true" className="pointer-events-none absolute inset-y-px right-px w-14 rounded-r-2xl bg-gradient-to-r from-white/0 to-white" />}
    </div>
    {scrolling && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600">
      <span>{ta("scrollPeopleHelp", { count: people.length })}</span>
      <span className="flex gap-1.5">
        <button type="button" aria-label={ta("scrollEarlier")} disabled={!overflow.left} onClick={() => scroll(-1)} className={cn(secondary, "size-9 px-0")}><ChevronLeft className="size-4" /></button>
        <button type="button" aria-label={ta("scrollMore")} disabled={!overflow.right} onClick={() => scroll(1)} className={cn(secondary, "size-9 px-0")}><ChevronRight className="size-4" /></button>
      </span>
    </div>}
  </div>;
}

function AssignmentList({ modules, people, counts, canAssign, busy, onAssign, onRemove }: {
  modules: TeamModule[]; people: CollaborationPerson[]; counts: Map<number, number>; canAssign: boolean; busy: boolean;
  onAssign: (module: TeamModule, personId: number) => void; onRemove: (module: TeamModule, personId: number) => void;
}) {
  const ta = useTranslations("assessment");
  const [picking, setPicking] = useState<number | null>(null); const [query, setQuery] = useState("");
  if (modules.length === 0) return <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">{ta("noSelectedAssignments")}</p>;
  return <ul className="rounded-2xl border border-slate-200 bg-white">
    {modules.map((module, index) => {
      const candidates = searchPeople(people.filter(person => !module.assignees.some(assignee => assignee.id === person.id)), query);
      const open = picking === module.moduleId;
      return <li key={module.moduleId} className={cn("px-4 py-3 sm:px-5", index > 0 && "border-t border-slate-100")}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <div className="min-w-0 flex-[1_1_220px]">
            <div className="font-semibold text-slate-900">{module.name}</div>
            <div className="text-[13px] text-slate-600">{module.dimensionName} · {ta("practicesProgress", { count: module.answeredPractices, total: module.totalPractices })}</div>
            <ModuleNote module={module} hideProgress />
          </div>
          <ul aria-label={ta("modulePeople", { name: module.name })} className="flex flex-[2_1_260px] flex-wrap gap-1.5">
            {[...module.assignees, ...module.inactiveAssignees].map(person => {
              const inactive = module.inactiveAssignees.includes(person);
              return <li key={person.id} className={cn("inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-sm", inactive ? "border border-dashed border-slate-300 text-slate-600" : "bg-slate-100")}>
                <Avatar person={person} size="sm" />{personLabel(person)}{inactive && ta("noAccess")}
                {canAssign && !inactive && <button type="button" disabled={busy} onClick={() => onRemove(module, person.id)} aria-label={ta("removePerson", { name: personLabel(person), module: module.name })}
                  className="-mr-1.5 inline-flex size-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200"><X className="size-3.5" /></button>}
              </li>;
            })}
            {canAssign && <li><button type="button" aria-expanded={open} onClick={() => { setPicking(open ? null : module.moduleId); setQuery(""); }}
              className={cn("min-h-9 rounded-full border border-dashed px-3 text-sm font-semibold", module.assignees.length ? "border-slate-400 text-slate-700" : "border-orange-400 text-orange-800")}>{ta("assign")}</button></li>}
          </ul>
        </div>
        {open && <div className="mt-2.5 max-w-md rounded-xl border border-slate-300 p-2.5 shadow-lg">
          <label htmlFor={`assign-${module.moduleId}`} className="mb-1.5 block text-[13px] text-slate-600">{ta("giveModule", { name: module.name })}</label>
          <input id={`assign-${module.moduleId}`} autoFocus value={query} onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === "Escape") setPicking(null); }} placeholder={ta("searchPeople")} className={field} />
          {candidates.slice(0, 5).map(person => <button key={person.id} type="button" disabled={busy} onClick={() => { onAssign(module, person.id); setPicking(null); }}
            className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-slate-50">
            <Avatar person={person} size="sm" /><span className="min-w-0 flex-1 truncate">{personLabel(person)}</span>
            <span className="text-xs text-slate-600">{person.organizationName} · {moduleLabel(ta, counts.get(person.id) ?? 0)}</span>
          </button>)}
          <p className="px-2 pt-1.5 text-[13px] text-slate-600">{candidates.length > 5 ? ta("morePeople", { count: candidates.length - 5 }) : candidates.length === 0 ? ta("inviteFirst") : ""}</p>
        </div>}
      </li>;
    })}
  </ul>;
}

function ModuleNote({ module, hideProgress }: { module: TeamModule; hideProgress?: boolean }) {
  const ta = useTranslations("assessment");
  const [text, tone] = module.assignees.length === 0 ? [ta("nobodyCanEdit"), "text-orange-700"]
    : module.activeEditorName ? [ta("answeringNow", { name: module.activeEditorName }), "text-amber-800"]
    : module.totalPractices > 0 && module.answeredPractices === module.totalPractices ? [ta("allAnsweredCheck"), "text-emerald-700"]
    : hideProgress ? ["", ""] : [ta("practiceCount", { count: module.totalPractices }), "text-slate-600"];
  return text ? <div className={cn("text-[13px] font-normal", tone)}>{text}</div> : null;
}

function Progress({ module }: { module: TeamModule }) {
  const ta = useTranslations("assessment");
  const percent = module.totalPractices ? Math.round(module.answeredPractices / module.totalPractices * 100) : 0;
  return <div className="flex items-center gap-2.5">
    <div aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-teal-600" style={{ width: `${percent}%` }} /></div>
    {ta("countProgress", { count: module.answeredPractices, total: module.totalPractices })}
  </div>;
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
  const [busy, setBusy] = useState(false); const [error, setError] = useState<RequestErrorKey | null>(null);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const response = await apiClient.put<AssessmentResponse>(`/api/v1/assessments/${assessment.id}/shared-details`,
        { revision: revision.current, name, context, referenceDate, profilingAnswers: assessment.profiling?.answers });
      onSaved(response.data);
    } catch (e) {
      setError(revision.current !== assessment.metadataRevision ? "sharedDetailsStale" : requestErrorKey(e, "sharedOperation"));
    } finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} title={ta("assessmentDetails")} maxWidth="lg">
    <form className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      <label className="flex flex-col gap-1.5 font-semibold">{ta("name")}<input className={cn(field, "font-normal")} maxLength={255} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="flex flex-col gap-1.5 font-semibold">{ta("detailsContext")}<textarea className={cn(field, "min-h-24 py-2 font-normal")} maxLength={10000} value={context} onChange={event => setContext(event.target.value)} /></label>
      <label className="flex flex-col gap-1.5 font-semibold">{ta("referenceDate")}<input className={cn(field, "font-normal")} type="date" required value={referenceDate} onChange={event => setReferenceDate(event.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-red-700">{errors(error)}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={secondary} onClick={onClose}>{ta("cancel")}</button><button className={primary} disabled={busy}>{busy ? ta("saving") : ta("saveDetails")}</button></div>
    </form>
  </Modal>;
}

function moduleLabel(ta: AssessmentTranslator, count: number) { return ta("moduleCount", { count }); }
function formatDate(format: ReturnType<typeof useFormatter>, value: string) { return value.length === 10 ? formatCalendarDate(format, value) : formatAssessmentTimestamp(format, value, false); }
