"use client";
import { useTranslations } from "next-intl";

import type { Dimension, Module } from "@/api/types";
import { cn } from "@/lib/utils";
import { Check, ChevronRight, ClipboardList, Flag, List, LockKeyhole } from "lucide-react";
import AssessmentCompletionNotice from "./AssessmentCompletionNotice";
import type { AssessmentNavigationModule, AssessmentNavigationPractice } from "./AssessmentNavigationMenu";
import AssessmentNextBar, { type AssessmentNextAction } from "./AssessmentNextBar";
import { initials } from "./assessmentTeam";
import type { ModuleAnswerers } from "./assessmentWorkspace";

type NextTarget = { name: string; detail?: string; onOpen: () => void };

interface AssessmentModuleOverviewProps {
  dimension: Pick<Dimension, "name">;
  module: Pick<Module, "name" | "description">;
  moduleNumber: number;
  moduleCount: number;
  navigationModules: AssessmentNavigationModule[];
  activeModuleKey: string;
  /** Shared assessments: who answers this module. */
  answerers?: ModuleAnswerers | null;
  viewerName?: string;
  evidenceCount?: number;
  /** The next module, offered once this one is complete. */
  nextModule?: NextTarget | null;
  /** The viewer's next practice elsewhere, offered when this module is locked or someone else's. */
  yourNext?: NextTarget | null;
  readOnly?: boolean;
  /** Reviewers keep their own bar. */
  showNextBar?: boolean;
  onOverview: () => void;
  onPracticeSelect: (practiceKey: string) => void;
  /** Small screens: opens the contents drawer. */
  onOpenContents?: () => void;
}

/**
 * A module's landing page: a cover that only modules have, then its practices as a path.
 * Continue in the bar skips straight to the practice to work on.
 */
export default function AssessmentModuleOverview({
  dimension,
  module,
  moduleNumber,
  moduleCount,
  navigationModules,
  activeModuleKey,
  answerers,
  viewerName,
  evidenceCount,
  nextModule,
  yourNext,
  readOnly,
  showNextBar = true,
  onOverview,
  onPracticeSelect,
  onOpenContents,
}: AssessmentModuleOverviewProps) {
  const ta = useTranslations("assessment");
  const navigationModule = navigationModules.find(item => item.key === activeModuleKey);
  const locked = navigationModule?.locked ?? false;
  const practices = navigationModule?.practices ?? [];
  const evaluating = Boolean(navigationModule?.reviewProgress);
  const reading = readOnly ?? Boolean(answerers && !answerers.mine);
  const complete = practices.length > 0 && practices.every(practice => practice.isRequiredComplete && practice.outstandingFlaggedCount === 0);
  const target = locked ? undefined
    : practices.find(practice => practice.outstandingFlaggedCount > 0)
      ?? practices.find(practice => !practice.isRequiredComplete);
  const done = navigationModule?.completedPracticeCount ?? 0;
  const total = navigationModule?.totalPractices ?? practices.length;

  const facts = [
    answerers && <AnswerersFact key="who" answerers={answerers} viewerName={viewerName} />,
    navigationModule && <span key="questions">{ta("workspace.questionCount", { count: navigationModule.totalQuestions })}</span>,
    evidenceCount !== undefined && <span key="evidence">{ta("workspace.evidenceCount", { count: evidenceCount })}</span>,
  ].filter(Boolean);

  const bar = !showNextBar ? null : nextBarFor();

  function nextBarFor() {
    const next = (target: NextTarget, label: string): { label: string; title: string; detail?: string; action: AssessmentNextAction } => ({
      label, title: target.name, detail: target.detail, action: { label: ta("workspace.continue"), onClick: target.onOpen },
    });
    const overview: AssessmentNextAction = { label: ta("backOverviewShort"), onClick: onOverview, icon: "overview" };
    if (locked || reading) {
      return yourNext ? next(yourNext, ta("workspace.yourNextPractice"))
        : { label: locked ? ta("workspace.lockedLabel") : ta("workspace.reading"), title: module.name, action: overview };
    }
    if (target) {
      const started = target.answeredCount > 0;
      return {
        label: started ? ta("workspace.continueWhereLeft") : ta("workspace.startWith"),
        title: target.name,
        detail: target.outstandingFlaggedCount > 0 ? ta("changesLeft", { count: target.outstandingFlaggedCount })
          : ta("workspace.answeredOf", { answered: target.answeredCount, total: target.totalEnabledQuestions }),
        action: { label: started ? ta("workspace.continue") : ta("workspace.start"), onClick: () => onPracticeSelect(target.key) } as AssessmentNextAction,
      };
    }
    return {
      label: ta("workspace.moduleComplete"),
      title: ta("workspace.moduleCompleteTitle"),
      action: nextModule ? { label: ta("workspace.nextModule"), hint: nextModule.name, onClick: nextModule.onOpen } as AssessmentNextAction : overview,
    };
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-300 hover:scrollbar-thumb-slate-400">
        <section aria-labelledby="module-heading" data-help-tour="assessment-module-overview" className="border-b border-portal-100 bg-portal-50">
          <div className="mx-auto flex max-w-[980px] items-center gap-7 px-4 pb-5 pt-5 sm:px-10 sm:pb-[30px] sm:pt-8">
            <ModuleTile number={moduleNumber} className="hidden sm:flex" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-3">
                <ModuleTile number={moduleNumber} className="sm:hidden" small />
                <p className="text-[13px] font-semibold text-portal-700">
                  {dimension.name}<span className="hidden sm:inline"> · </span><br className="sm:hidden" />
                  <span className="font-normal text-slate-600 sm:font-semibold sm:text-portal-700">{ta("workspace.modulePosition", { number: moduleNumber, total: moduleCount })}</span>
                </p>
              </div>
              <h1 id="module-heading" className="mt-3.5 text-[23px] font-extrabold leading-tight tracking-tight text-slate-950 sm:mt-1 sm:text-[30px]">
                {module.name}
              </h1>
              <p className="mt-2 max-w-[620px] whitespace-pre-wrap break-words text-sm leading-6 text-slate-600 sm:text-[15px]">
                {module.description?.trim() || ta("moduleDescription", { name: module.name })}
              </p>
              {facts.length > 0 && (
                <p className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600">
                  {facts.map((fact, index) => (
                    <span key={index} className="inline-flex items-center gap-2.5">
                      {index > 0 && <span aria-hidden="true" className="text-portal-300">·</span>}{fact}
                    </span>
                  ))}
                </p>
              )}
              <div className="mt-3.5 flex items-center gap-2.5 sm:hidden">
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-portal-100" aria-hidden="true">
                  <span className={cn("block h-full rounded-full", complete ? "bg-emerald-600" : "bg-portal-600")} style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                </span>
                <span className="whitespace-nowrap text-[13px] font-semibold text-slate-900">{evaluating ? navigationModule?.reviewProgress : ta("workspace.practicesDone", { done, total })}</span>
              </div>
            </div>
            <ProgressRing done={done} total={total} complete={complete} caption={evaluating ? navigationModule?.reviewProgress : undefined} />
          </div>
        </section>

        <div className="mx-auto max-w-[980px] px-4 pb-8 pt-5 sm:px-10 sm:pt-6">
          {onOpenContents && (
            <button type="button" onClick={onOpenContents}
              data-help-tour="assessment-navigation"
              className="mb-4 inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 lg:hidden">
              <List className="size-4" aria-hidden="true" />{ta("workspace.allPractices")}
            </button>
          )}
          {locked && (
            <div role="status" className="mb-5 flex items-start gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-4 sm:px-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600" aria-hidden="true"><LockKeyhole className="size-4" /></span>
              <div className="min-w-0 text-sm leading-6 text-slate-600">
                <p className="text-[15px] font-bold text-slate-900">{ta("moduleLocked")}</p>
                <p className="mt-0.5">{ta("prerequisitesHelp")}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">{navigationModule?.missingPrerequisites?.map((name, index) => <li key={`${index}-${name}`}>{name}</li>)}</ul>
                <p className="mt-2">{ta("moduleRetained")}</p>
              </div>
            </div>
          )}
          {complete && !locked && !reading && !evaluating && (
            <div role="status" className="mb-5 flex items-center gap-3.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 sm:px-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white" aria-hidden="true"><Check className="size-[18px] stroke-[3]" /></span>
              <div>
                <p className="text-[15px] font-bold text-emerald-950">{ta("workspace.moduleCompleteTitle")}</p>
                <p className="mt-0.5 text-[13px] text-emerald-800">{ta("workspace.moduleCompleteHelp")}</p>
              </div>
            </div>
          )}

          <section aria-labelledby="module-practices-heading" data-help-tour="assessment-module-path">
            <h2 id="module-practices-heading" className="mb-3.5 text-[15px] font-bold text-slate-900">{ta("workspace.practicesInOrder")}</h2>
            {practices.length > 0 ? (
              <ol className="list-none">
                {practices.map((practice, index) => (
                  <PathStep key={practice.key} practice={practice} index={index} last={index === practices.length - 1}
                    current={practice.key === target?.key} locked={locked} onSelect={() => onPracticeSelect(practice.key)} />
                ))}
              </ol>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
                <ClipboardList className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-slate-700">{ta("noPractices")}</p>
                <p className="mt-1 text-xs text-slate-500">{ta("noPracticesHelp")}</p>
              </div>
            )}
          </section>
        </div>
      </main>
      {bar && <AssessmentNextBar {...bar} />}
    </div>
  );
}

function PathStep({ practice, index, last, current, locked, onSelect }: {
  practice: AssessmentNavigationPractice;
  index: number;
  last: boolean;
  current: boolean;
  locked: boolean;
  onSelect: () => void;
}) {
  const ta = useTranslations("assessment");
  const flagged = practice.outstandingFlaggedCount > 0;
  const done = practice.isRequiredComplete && !flagged;
  const status = practice.reviewProgress
    ? <span className="whitespace-nowrap text-[13px] text-slate-500">{practice.reviewProgress}</span>
    : flagged
      ? <span className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold text-orange-700"><Flag className="size-3.5" aria-hidden="true" />{ta("changesLeft", { count: practice.outstandingFlaggedCount })}</span>
      : done
        ? <span className="whitespace-nowrap text-[13px] font-semibold text-emerald-800">{ta("workspace.practiceDone")}</span>
        : practice.answeredCount > 0
          ? <span className="whitespace-nowrap rounded-full bg-portal-50 px-2.5 py-0.5 text-xs font-semibold text-portal-800">{ta("workspace.answeredOf", { answered: practice.answeredCount, total: practice.totalEnabledQuestions })}</span>
          : <span className="whitespace-nowrap text-[13px] text-slate-500">{ta("workspace.questionCount", { count: practice.totalEnabledQuestions })}</span>;

  return (
    <li className="flex gap-3 sm:gap-[18px]">
      <div aria-hidden="true" className="flex flex-col items-center pt-3.5">
        <span className={cn("flex size-[30px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold tabular-nums",
          locked ? "border-2 border-slate-200 bg-white text-slate-400"
            : done ? "bg-emerald-600 text-white"
              : flagged ? "border-2 border-orange-400 bg-orange-50 text-orange-700"
                : current ? "bg-portal-600 text-white shadow-[0_0_0_5px_rgb(var(--portal-100))]"
                  : "border-2 border-slate-300 bg-white text-slate-600")}>
          {done && !locked ? <Check className="size-[15px] stroke-[3]" /> : index + 1}
        </span>
        {!last && <span className={cn("-mb-1.5 mt-1.5 w-0.5 flex-1", done ? "bg-emerald-300" : "bg-slate-200")} />}
      </div>
      <button type="button" onClick={onSelect} disabled={locked}
        className={cn("group mb-3 flex min-w-0 flex-1 items-center gap-3.5 rounded-xl border bg-white px-3.5 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 disabled:cursor-not-allowed disabled:opacity-60 sm:px-[18px] sm:py-3.5",
          current ? "border-portal-200 shadow-[0_4px_14px_rgba(49,46,129,0.10)]" : "border-slate-200 hover:border-slate-300 hover:shadow-sm")}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-slate-900 group-hover:text-portal-800 sm:text-[15px]">{practice.name}</span>
          {practice.description?.trim() && (
            <span title={practice.description} className="mt-0.5 hidden truncate text-[13px] leading-5 text-slate-500 sm:block">{practice.description}</span>
          )}
          {!practice.reviewProgress && practice.warningIssues && <AssessmentCompletionNotice issues={practice.warningIssues} className="mt-1" />}
          <span className="mt-1.5 block sm:hidden">{status}</span>
        </span>
        <span className="hidden shrink-0 items-center gap-2 sm:flex">
          {status}
          <ChevronRight className="size-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-portal-600" aria-hidden="true" />
        </span>
      </button>
    </li>
  );
}

function ModuleTile({ number, small = false, className }: { number: number; small?: boolean; className?: string }) {
  const ta = useTranslations("assessment");
  return (
    <div aria-hidden="true" className={cn("shrink-0 flex-col items-center justify-center bg-portal-900 text-center text-white",
      small ? "flex size-[52px] rounded-xl" : "size-16 rounded-[14px]", className)}>
      <span className="block text-[11px] font-semibold text-portal-200">{ta("workspace.moduleTile")}</span>
      <span className={cn("block font-extrabold leading-none", small ? "text-xl" : "text-[26px]")}>{number}</span>
    </div>
  );
}

function ProgressRing({ done, total, complete, caption }: { done: number; total: number; complete: boolean; caption?: string }) {
  const ta = useTranslations("assessment");
  const size = 104;
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const arc = total > 0 ? (circumference * done) / total : 0;
  return (
    <div role="img" aria-label={caption ?? ta("workspace.ringLabel", { done, total })} className="relative hidden size-[104px] shrink-0 sm:block">
      <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-portal-100" />
        {arc > 0 && (
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${arc} ${circumference}`} className={complete ? "stroke-emerald-600" : "stroke-portal-600"} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-extrabold leading-none tabular-nums text-slate-950">{done}/{total}</span>
        <span className="mt-1 text-xs text-slate-500">{ta("workspace.ringUnit")}</span>
      </div>
    </div>
  );
}

function AnswerersFact({ answerers, viewerName }: { answerers: ModuleAnswerers; viewerName?: string }) {
  const ta = useTranslations("assessment");
  const names = answerers.others.join(", ");
  const label = answerers.mine
    ? answerers.others.length ? ta("workspace.youAndOthersAnswer", { names }) : ta("workspace.youAnswer")
    : answerers.others.length ? ta("workspace.othersAnswer", { names, count: answerers.others.length }) : ta("workspace.noOneAnswers");
  const person = answerers.mine ? viewerName : answerers.others[0];
  return (
    <span className="inline-flex items-center gap-2">
      {person && (
        <span aria-hidden="true" className="inline-flex size-[26px] items-center justify-center rounded-full bg-portal-100 text-[11px] font-bold text-portal-900 ring-2 ring-portal-50">
          {initials({ name: person, email: "" })}
        </span>
      )}
      {label}
    </span>
  );
}
