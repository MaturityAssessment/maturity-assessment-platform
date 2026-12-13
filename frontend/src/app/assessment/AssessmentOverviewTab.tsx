"use client";

import AssessmentCampaignContext from "@/components/assessment/AssessmentCampaignContext";
import { useEffect, useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Flag, LockKeyhole, Target, UserPlus } from "lucide-react";
import apiClient from "@/api/axios";
import type { AssessmentLogPage, AssessmentProfiling, AssessmentResponse, MaturityModel } from "@/api/types";
import { cn } from "@/lib/utils";
import AssessmentCompletionNotice from "./AssessmentCompletionNotice";
import type { AssessmentTranslator } from "./assessmentMessages";
import type { AssessmentCompletionIssues } from "./assessmentFlowUtils";
import type { AssessmentStage, DashboardDimension, DashboardModule } from "./assessmentDashboard";
import { formatCalendarDate } from "./assessmentDates";
import { summarizeTeamActivity, type TeamActivityItem } from "./assessmentLogs";
import type { AssessmentPracticeStep } from "./AssessmentStep";
import { initials } from "./assessmentTeam";
import type { CollaborationPerson } from "./sharedAssessments";

const card = "rounded-xl border border-slate-200 bg-white shadow-sm";
const primaryButton = "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-portal-action px-4 text-sm font-semibold text-white transition hover:bg-portal-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60";
const textAction = "shrink-0 rounded text-sm font-semibold text-portal-action hover:text-portal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300";

/** Who answers a module, and who is in it right now, on team assessments. */
export type ModuleTeam = { assignees: CollaborationPerson[]; activeEditorName?: string };

export type OverviewAction =
  | { kind: "assign"; moduleNames: string[]; onAssign: () => void }
  | { kind: "ready"; answered: number; total: number; team: boolean; busy: boolean; label: string; onClick: () => void }
  | { kind: "changes"; note?: string | null; changed: number; total: number; resubmit?: { label: string; busy: boolean; onClick: () => void } }
  | { kind: "review" }
  | { kind: "results"; onOpen: () => void };

export type OverviewProgress = { answered: number; total: number; issues: AssessmentCompletionIssues; modules: { name: string; href: string }[]; submitLine?: string };

export default function AssessmentOverviewTab({
  title,
  dimensions,
  stage,
  moduleHref,
  team,
  viewerId,
  myModuleIds,
  lockedModules,
  actions,
  sidebarContent,
  progress,
  target,
  activity,
  about,
}: {
  title: string;
  dimensions: DashboardDimension[];
  stage: AssessmentStage;
  /** Absent while module pages cannot open, such as after results are ready. */
  moduleHref?: (module: DashboardModule) => string;
  /** Present on team assessments. */
  team?: Map<number, ModuleTeam> | null;
  viewerId?: number;
  myModuleIds?: ReadonlySet<number>;
  lockedModules?: ReadonlySet<DashboardModule["module"]>;
  actions: OverviewAction[];
  sidebarContent?: ReactNode;
  progress?: OverviewProgress | null;
  target?: { profiling?: AssessmentProfiling | null; campaignOwned: boolean; onEdit?: () => void } | null;
  activity?: { assessmentId: number; campaignId?: string; model: MaturityModel; refreshKey: string } | null;
  about: { rows: [string, string][]; context?: string; onEdit?: () => void; campaign?: AssessmentResponse };
}) {
  const ta = useTranslations("assessment");
  const changes = stage === "changes";
  const hasTop = actions.length > 0 || Boolean(sidebarContent) || Boolean(progress);

  return (
    <main id="assessment-panel-overview" role="tabpanel" aria-labelledby="assessment-tab-overview"
      className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
      <h1 className="sr-only">{title}</h1>
      {/* Phones read: what needs you, the dimensions, then details. Wide screens put both side groups in the right column. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_1fr] lg:gap-x-6">
        {hasTop && (
          <div data-help-tour="assessment-dashboard-progress" className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-1">
            {actions.map(action => <ActionCard key={action.kind} action={action} />)}
            {sidebarContent}
            {progress && <ProgressCard progress={progress} />}
          </div>
        )}
        <section data-help-tour="assessment-dashboard-dimensions" aria-labelledby="assessment-dimensions-title"
          className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <h2 id="assessment-dimensions-title" className="-mb-1 text-[13px] font-semibold text-slate-500">{ta("dimensionsHeading")}</h2>
          {dimensions.length === 0 ? (
            <div className={cn(card, "px-6 py-10 text-center")}>
              <p className="font-semibold text-slate-900">{ta("noDimensions")}</p>
              <p className="mt-1 text-sm text-slate-500">{ta("noDimensionsHelp")}</p>
            </div>
          ) : dimensions.map(dimension => (
            <DimensionCard key={dimension.key} dimension={dimension} changes={changes} moduleHref={moduleHref}
              team={team} viewerId={viewerId} myModuleIds={myModuleIds} lockedModules={lockedModules} />
          ))}
        </section>
        <div data-help-tour={hasTop ? undefined : "assessment-dashboard-progress"}
          className={cn("flex min-w-0 flex-col gap-4 self-start lg:col-start-2", hasTop ? "lg:row-start-2" : "lg:row-span-2 lg:row-start-1")}>
          {target && <TargetCard {...target} />}
          {activity && <TeamActivityCard key={activity.refreshKey} {...activity} />}
          <AboutCard {...about} />
        </div>
      </div>
    </main>
  );
}

function DimensionCard({ dimension, changes, moduleHref, team, viewerId, myModuleIds, lockedModules }: {
  dimension: DashboardDimension;
  changes: boolean;
  moduleHref?: (module: DashboardModule) => string;
  team?: Map<number, ModuleTeam> | null;
  viewerId?: number;
  myModuleIds?: ReadonlySet<number>;
  lockedModules?: ReadonlySet<DashboardModule["module"]>;
}) {
  const ta = useTranslations("assessment");
  const description = dimension.dimension.description?.trim();
  const headingId = `assessment-dimension-${dimension.key}`;
  return (
    <section aria-labelledby={headingId} className={cn(card, "overflow-hidden")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3 pt-3.5 sm:px-[18px]">
        <div className="min-w-0 flex-[1_1_240px]">
          <h3 id={headingId} className="text-base font-bold text-slate-950">{dimension.dimension.name}</h3>
          {description && <p title={description} className="mt-0.5 truncate text-[13px] text-slate-500">{description}</p>}
        </div>
        {changes ? dimension.changesLeft > 0 && (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-900">
            {ta("toChange", { count: dimension.changesLeft })}
          </span>
        ) : (
          <div className="flex w-full shrink-0 items-center gap-2.5 sm:w-[200px]">
            <Bar value={dimension.answeredPractices} total={dimension.totalPractices} />
            <span className="whitespace-nowrap text-xs tabular-nums text-slate-500">
              {ta("countOf", { count: dimension.answeredPractices, total: dimension.totalPractices })}
            </span>
          </div>
        )}
      </div>
      <ul>
        {dimension.modules.map(module => (
          <ModuleRow key={module.key} module={module} changes={changes} href={moduleHref?.(module)}
            team={team && module.module.id != null ? team.get(module.module.id) ?? { assignees: [] } : null}
            viewerId={viewerId} mine={module.module.id != null && Boolean(myModuleIds?.has(module.module.id))}
            locked={Boolean(lockedModules?.has(module.module))} />
        ))}
      </ul>
    </section>
  );
}

function ModuleRow({ module, changes, href, team, viewerId, mine, locked }: {
  module: DashboardModule;
  changes: boolean;
  href?: string;
  team: ModuleTeam | null;
  viewerId?: number;
  mine: boolean;
  locked: boolean;
}) {
  const ta = useTranslations("assessment");
  const unassigned = Boolean(team && team.assignees.length === 0);
  const status = changes && module.changesLeft > 0 ? <FlagDot /> : locked ? <LockDot /> : <StatusDot module={module} unassigned={unassigned} />;
  const right = changes
    ? module.changesLeft > 0
      ? <span className="font-semibold text-orange-700">{ta("toChange", { count: module.changesLeft })}</span>
      : module.changesMade > 0 ? <span className="font-semibold text-emerald-700">{ta("changed")}</span> : null
    : <span className="tabular-nums text-slate-500">{module.answeredPractices}/{module.totalPractices}</span>;
  const state = locked ? ta("moduleLocked") : changes ? null
    : module.answeredPractices === module.totalPractices ? ta("moduleDone")
      : module.answeredPractices === 0 ? ta("notStarted") : ta("inProgress");
  const content = (
    <>
      {status}
      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
        <span className={cn("block min-w-0 text-sm text-slate-950 sm:flex-1", mine ? "font-semibold" : "font-medium")}>
          {module.module.name}
          {state && <span className="sr-only">, {state}</span>}
        </span>
        {team && <span className="mt-0.5 block sm:mt-0 sm:w-[230px] sm:shrink-0"><WhoCell team={team} viewerId={viewerId} /></span>}
      </span>
      <span className="w-[84px] shrink-0 whitespace-nowrap text-right text-xs">{right}</span>
      {href && <ChevronRight className="size-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-portal-action" aria-hidden="true" />}
    </>
  );
  const rowClass = cn("flex min-h-[46px] items-center gap-3 px-4 py-1.5 sm:px-[18px]", mine && "bg-portal-50/60");
  return (
    <li className="border-t border-slate-100">
      {href ? (
        <Link href={href} className={cn(rowClass, "group transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-portal-300", mine && "hover:bg-portal-50")}>
          {content}
        </Link>
      ) : <div className={rowClass}>{content}</div>}
    </li>
  );
}

function WhoCell({ team, viewerId }: { team: ModuleTeam; viewerId?: number }) {
  const ta = useTranslations("assessment");
  if (team.assignees.length === 0) return <span className="text-[13px] font-semibold text-amber-800">{ta("noOneYet")}</span>;
  const people = [...team.assignees].sort((a, b) => Number(b.id === viewerId) - Number(a.id === viewerId));
  const first = (person: CollaborationPerson) => person.id === viewerId ? ta("you") : (person.name || person.email).split(" ")[0];
  const label = people.length === 1
    ? people[0].id === viewerId ? ta("you") : people[0].name || people[0].email
    : people.length === 2 ? ta("twoPeople", { first: first(people[0]), second: first(people[1]) })
      : ta("peopleAndMore", { first: first(people[0]), count: people.length - 1 });
  return (
    <span className="flex min-w-0 items-center gap-2 text-[13px] text-slate-600">
      <span className="flex shrink-0 -space-x-1" aria-hidden="true">
        {people.slice(0, 3).map((person, index) => (
          <span key={person.id} style={{ zIndex: 3 - index }} className="relative inline-flex size-[22px] items-center justify-center rounded-full bg-portal-100 text-[10px] font-bold text-portal-950 ring-2 ring-white">
            {initials(person)}
            {team.activeEditorName === person.name && <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full border border-white bg-emerald-500" />}
          </span>
        ))}
      </span>
      <span className="truncate">{label}</span>
      {team.activeEditorName && <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-emerald-700">{ta("liveNow")}</span>}
    </span>
  );
}

function StatusDot({ module, unassigned }: { module: DashboardModule; unassigned: boolean }) {
  if (module.answeredPractices === module.totalPractices) {
    return <span aria-hidden="true" className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check className="size-2.5" strokeWidth={3.5} /></span>;
  }
  if (module.answeredPractices === 0) {
    return <span aria-hidden="true" className={cn("size-4 shrink-0 rounded-full border-2", unassigned ? "border-dashed border-amber-600" : "border-slate-300")} />;
  }
  const circumference = 2 * Math.PI * 6;
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 -rotate-90">
      <circle cx="8" cy="8" r="6" fill="none" strokeWidth="2.5" className="stroke-portal-100" />
      <circle cx="8" cy="8" r="6" fill="none" strokeWidth="2.5" className="stroke-portal-600"
        strokeDasharray={`${(circumference * module.answeredPractices) / module.totalPractices} ${circumference}`} />
    </svg>
  );
}

function FlagDot() {
  return <span aria-hidden="true" className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700"><Flag className="size-2.5" strokeWidth={2.5} /></span>;
}

function LockDot() {
  return <span aria-hidden="true" className="inline-flex size-4 shrink-0 items-center justify-center text-slate-400"><LockKeyhole className="size-3.5" /></span>;
}

function Bar({ value, total, tone = "portal" }: { value: number; total: number; tone?: "portal" | "orange" }) {
  const percent = total === 0 ? 0 : Math.round((value / total) * 100);
  return (
    <span aria-hidden="true" className={cn("h-1.5 flex-1 overflow-hidden rounded-full", tone === "orange" ? "bg-orange-100" : "bg-portal-100")}>
      <span className={cn("block h-full rounded-full", tone === "orange" ? "bg-orange-600" : "bg-portal-600")} style={{ width: `${percent}%` }} />
    </span>
  );
}

function ActionCard({ action }: { action: OverviewAction }) {
  const ta = useTranslations("assessment");
  if (action.kind === "assign") {
    const [first] = action.moduleNames;
    return (
      <section aria-labelledby="assessment-needs-you" className="rounded-xl border border-amber-300 bg-amber-50 p-4">
        <h2 id="assessment-needs-you" className="text-[15px] font-bold text-amber-950">{ta("needsYou")}</h2>
        <p className="mt-1.5 text-sm leading-6 text-amber-950">
          {action.moduleNames.length === 1
            ? ta.rich("moduleHasNoOne", { name: first, strong: chunks => <strong>{chunks}</strong> })
            : ta.rich("modulesHaveNoOne", { count: action.moduleNames.length, strong: chunks => <strong>{chunks}</strong> })}
        </p>
        <button type="button" onClick={action.onAssign} className={cn(primaryButton, "mt-3")}>
          <UserPlus className="size-4" aria-hidden="true" /> {ta("assignPeople")}
        </button>
      </section>
    );
  }
  if (action.kind === "ready") {
    return (
      <section aria-labelledby="assessment-ready" className="rounded-xl border border-portal-200 bg-white p-[18px] shadow-[0_0_0_3px_rgb(var(--portal-50))]">
        <span className="inline-flex size-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-800"><Check className="size-5" strokeWidth={2.5} aria-hidden="true" /></span>
        <h2 id="assessment-ready" className="mt-2.5 text-[17px] font-bold text-slate-950">
          {action.answered === action.total ? ta("allPracticesAnswered", { count: action.total }) : ta("requiredAnswered")}
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-600">{action.team ? ta("readyTeamHelp") : ta("readyHelp")}</p>
        <button type="button" onClick={action.onClick} disabled={action.busy} className={cn(primaryButton, "mt-3.5")}>
          <span aria-live="polite">{action.busy ? ta("preparingReview") : action.label}</span>
          {!action.busy && <ArrowRight className="size-4" aria-hidden="true" />}
        </button>
      </section>
    );
  }
  if (action.kind === "changes") {
    const left = action.total - action.changed;
    return (
      <section aria-labelledby="assessment-reviewer-note" className="rounded-xl border border-orange-300 bg-white p-4 shadow-sm">
        <h2 id="assessment-reviewer-note" className="text-[15px] font-bold text-slate-950">{action.note?.trim() ? ta("evaluatorNote") : ta("changesRequestedTitle")}</h2>
        {action.note?.trim() && (
          <blockquote className="mt-2.5 whitespace-pre-wrap rounded-lg bg-orange-50 px-3 py-2.5 text-sm leading-6 text-orange-950">{action.note}</blockquote>
        )}
        {action.total > 0 && (
          <div className="mt-3.5 flex items-center gap-2.5">
            <Bar value={action.changed} total={action.total} tone="orange" />
            <span className="whitespace-nowrap text-[13px] text-slate-600">{ta("changedOf", { count: action.changed, total: action.total })}</span>
          </div>
        )}
        {left > 0 ? (
          <p className="mt-2.5 text-[13px] leading-5 text-slate-600">{ta("changesThenSubmit", { count: action.total })}</p>
        ) : action.resubmit && (
          <button type="button" onClick={action.resubmit.onClick} disabled={action.resubmit.busy} className={cn(primaryButton, "mt-3.5")}>
            <span aria-live="polite">{action.resubmit.busy ? ta("preparingReview") : action.resubmit.label}</span>
            {!action.resubmit.busy && <ArrowRight className="size-4" aria-hidden="true" />}
          </button>
        )}
      </section>
    );
  }
  if (action.kind === "review") {
    return (
      <section aria-labelledby="assessment-with-reviewer" className={cn(card, "p-4")}>
        <h2 id="assessment-with-reviewer" className="text-[15px] font-bold text-slate-950">{ta("withReviewerTitle")}</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-600">{ta("withReviewerHelp")}</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="assessment-results-ready" className={cn(card, "p-4")}>
      <h2 id="assessment-results-ready" className="text-[15px] font-bold text-slate-950">{ta("resultsReadyTitle")}</h2>
      <p className="mt-1.5 text-sm leading-6 text-slate-600">{ta("resultsReadyHelp")}</p>
      <button type="button" onClick={action.onOpen} className={cn(primaryButton, "mt-3")}>
        {ta("seeResults")} <ArrowRight className="size-4" aria-hidden="true" />
      </button>
    </section>
  );
}

function ProgressCard({ progress }: { progress: OverviewProgress }) {
  const ta = useTranslations("assessment");
  return (
    <section aria-labelledby="assessment-progress" className={cn(card, "p-4")}>
      <h2 id="assessment-progress" className="text-sm font-bold text-slate-950">{ta("progress")}</h2>
      <p className="mt-3 text-[26px] font-bold tabular-nums tracking-tight text-slate-950">
        {progress.answered}
        <span className="text-[15px] font-medium tracking-normal text-slate-500"> {ta("ofPracticesAnswered", { total: progress.total })}</span>
      </p>
      <div className="mt-2.5 flex"><Bar value={progress.answered} total={progress.total} /></div>
      <AssessmentCompletionNotice issues={progress.issues} modules={progress.modules} className="mt-3 rounded-lg bg-amber-50 px-3 py-2" />
      {progress.submitLine && <p className="mt-3 text-[13px] leading-5 text-slate-600">{progress.submitLine}</p>}
    </section>
  );
}

function TargetCard({ profiling, campaignOwned, onEdit }: { profiling?: AssessmentProfiling | null; campaignOwned: boolean; onEdit?: () => void }) {
  const ta = useTranslations("assessment");
  const complete = Boolean(profiling?.complete);
  const started = Object.keys(profiling?.answers ?? {}).length > 0;
  return (
    <section aria-labelledby="assessment-target" className={cn(card, "flex items-center gap-2.5 px-4 py-3.5")}>
      <span className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-[10px]", complete ? "bg-portal-50 text-portal-700" : "bg-slate-100 text-slate-600")}>
        <Target className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="assessment-target" className="text-sm font-bold text-slate-950">{ta("profile")}</h2>
        <p className="mt-px text-[13px] text-slate-500">
          {complete ? profiling?.profileName || ta("noProfileApplies") : started ? ta("profileInProgress") : ta("targetNotSet")}
          {campaignOwned && <> · {ta("targetFromCampaign")}</>}
        </p>
      </div>
      {onEdit && <button type="button" onClick={onEdit} className={textAction}>{complete ? ta("edit") : started ? ta("continueSetup") : ta("setTarget")}</button>}
    </section>
  );
}

function TeamActivityCard({ assessmentId, campaignId, model }: { assessmentId: number; campaignId?: string; model: MaturityModel }) {
  const ta = useTranslations("assessment");
  const format = useFormatter();
  const [items, setItems] = useState<TeamActivityItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    const url = campaignId ? `/api/v1/campaign-response/${campaignId}/logs` : `/api/v1/assessments/${assessmentId}/logs`;
    apiClient.get<AssessmentLogPage>(url, { params: { page: 0, category: "ALL" }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setItems(summarizeTeamActivity(ta, data.entries, model)); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [assessmentId, campaignId, model, ta, attempt]);

  if (!failed && items?.length === 0) return null;
  const now = new Date();
  return (
    <section aria-labelledby="assessment-team-activity" aria-busy={!items && !failed} className={cn(card, "px-4 pb-1.5 pt-3.5")}>
      <h2 id="assessment-team-activity" className="text-sm font-bold text-slate-950">{ta("teamActivity")}</h2>
      {failed ? (
        <p className="py-2.5 text-[13px] text-slate-600">
          {ta("activityUnavailable")}{" "}
          <button type="button" onClick={() => setAttempt(value => value + 1)} className={textAction}>{ta("tryAgain")}</button>
        </p>
      ) : !items ? (
        <p className="py-2.5 text-[13px] text-slate-500">{ta("loadingActivity")}</p>
      ) : (
        <ul className="mt-2">
          {items.map(item => (
            <li key={item.id} className="border-t border-slate-100 py-2.5 text-[13px] leading-5 text-slate-700">
              {item.text}
              <time dateTime={item.occurredAt} className="block text-xs text-slate-500">{format.relativeTime(new Date(item.occurredAt), now)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AboutCard({ rows, context, onEdit, campaign }: { rows: [string, string][]; context?: string; onEdit?: () => void; campaign?: AssessmentResponse }) {
  const ta = useTranslations("assessment");
  return (
    <section aria-labelledby="assessment-about" className={cn(card, "px-4 pb-1.5 pt-3.5")}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 id="assessment-about" className="text-sm font-bold text-slate-950">{ta("about")}</h2>
        {onEdit && <button type="button" onClick={onEdit} className={textAction}>{ta("edit")}</button>}
      </div>
      {campaign?.campaignId && <AssessmentCampaignContext assessment={campaign} />}
      <dl className="mt-2">
        {rows.filter(([label]) => !campaign?.campaignId || (label !== ta("campaign") && label !== ta("closes"))).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-t border-slate-100 py-2 text-[13px]">
            <dt className="shrink-0 text-slate-500">{label}</dt>
            <dd className="min-w-0 text-right font-medium text-slate-950">{value}</dd>
          </div>
        ))}
      </dl>
      {context && <p className="line-clamp-3 border-t border-slate-100 py-2 text-[13px] leading-5 text-slate-600" title={context}>{context}</p>}
    </section>
  );
}

/** Rows for the About card; empty facts are left out. */
export function aboutRows(ta: AssessmentTranslator, format: ReturnType<typeof useFormatter>,
  assessment: AssessmentResponse, model: MaturityModel, referenceDate?: string): [string, string][] {
  const rows: [string, string | null | undefined][] = [
    [ta("model"), model.name],
    [ta("organization"), assessment.assessedOrganizationName],
    [ta("createdBy"), assessment.creator?.name],
    [ta("campaign"), assessment.campaignName],
    [ta("closes"), assessment.campaignEndsAt ? format.dateTime(new Date(assessment.campaignEndsAt), { day: "numeric", month: "short", year: "numeric" }) : null],
    [ta("referenceDate"), referenceDate ? formatCalendarDate(format, referenceDate) : null],
  ];
  return rows.filter((row): row is [string, string] => Boolean(row[1]));
}

export function continueLabel(step: AssessmentPracticeStep) {
  return step.practice.code ? `${step.practice.code} · ${step.practice.name}` : step.practice.name;
}
