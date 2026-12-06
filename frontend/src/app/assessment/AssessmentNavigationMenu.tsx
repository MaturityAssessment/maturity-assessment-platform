"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";
import { Check, ChevronDown, ChevronRight, Flag, LockKeyhole } from "lucide-react";
import {
  getAssessmentCompletionIssueLabel,
  getAssessmentPracticeRailState,
  type AssessmentCompletionIssues,
} from "./assessmentFlowUtils";
import { getContentsPracticeState, type ContentsPracticeState } from "./assessmentWorkspace";

export type AssessmentNavigationPractice = AssessmentCompletionIssues & {
  warningIssues?: AssessmentCompletionIssues;
  reviewProgress?: string;
  key: string;
  name: string;
  description?: string;
  order: number;
  answeredCount: number;
  totalEnabledQuestions: number;
  isRequiredComplete: boolean;
  isFullyAnswered: boolean;
  outstandingFlaggedCount: number;
};

export type AssessmentNavigationModule = AssessmentCompletionIssues & {
  locked?: boolean;
  missingPrerequisites?: string[];
  warningIssues?: AssessmentCompletionIssues;
  reviewProgress?: string;
  /** Shared assessments: the viewer answers this module. */
  mine?: boolean;
  key: string;
  name: string;
  number: number;
  answeredCount: number;
  totalQuestions: number;
  completedPracticeCount: number;
  totalPractices: number;
  isRequiredComplete: boolean;
  isFullyAnswered: boolean;
  outstandingFlaggedCount: number;
  practices: AssessmentNavigationPractice[];
};

export type AssessmentNavigationGroup = {
  key: string;
  name: string;
  modules: AssessmentNavigationModule[];
};

interface AssessmentNavigationMenuProps {
  groups: AssessmentNavigationGroup[];
  activeModuleKey: string;
  activePracticeKey: string | null;
  /** Practice keys a teammate is answering now, with their name. */
  liveEditors?: ReadonlyMap<string, string>;
  onModuleSelect: (moduleKey: string) => void;
  onPracticeSelect: (practiceKey: string) => void;
}

/**
 * The assessment's contents: areas, their modules and, under an open module, its practices.
 * Modules are quiet text rows; practices carry the status dots.
 */
export default function AssessmentNavigationMenu({
  groups,
  activeModuleKey,
  activePracticeKey,
  liveEditors,
  onModuleSelect,
  onPracticeSelect,
}: AssessmentNavigationMenuProps) {
  const ta = useTranslations("assessment");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(activeModuleKey ? [activeModuleKey] : []));

  useEffect(() => {
    if (!activeModuleKey) return;
    setExpanded(current => current.has(activeModuleKey) ? current : new Set([...current, activeModuleKey]));
  }, [activeModuleKey]);

  if (groups.every(group => group.modules.length === 0)) {
    return <p className="px-2.5 py-3 text-sm text-slate-500">{ta("noModules")}</p>;
  }

  const toggle = (key: string) => setExpanded(current => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  return (
    <div data-help-tour="assessment-navigation">
      {groups.map(group => (
        <section key={group.key} aria-label={group.name}>
          <p className="mx-2.5 mb-1 mt-3.5 text-xs text-slate-500">{group.name}</p>
          <ul className="flex flex-col gap-px">
            {group.modules.map(module => {
              const open = expanded.has(module.key) && !module.locked;
              const live = module.practices.map(practice => liveEditors?.get(practice.key)).find(Boolean);
              return (
                <li key={module.key}>
                  <ModuleRow module={module} open={open} current={module.key === activeModuleKey && activePracticeKey === null}
                    liveEditor={live} onToggle={() => toggle(module.key)} onSelect={() => onModuleSelect(module.key)} />
                  {open && (
                    module.practices.length > 0 ? (
                      <ol className="mb-2 ml-[22px] mt-0.5 flex flex-col gap-px">
                        {module.practices.map((practice, index) => (
                          <li key={practice.key}>
                            <PracticeRow practice={practice} index={index} practices={module.practices}
                              activePracticeKey={module.key === activeModuleKey ? activePracticeKey : null}
                              liveEditor={liveEditors?.get(practice.key)} onSelect={() => onPracticeSelect(practice.key)} />
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mb-2 ml-[22px] px-2.5 py-1.5 text-xs text-slate-500">{ta("moduleNoPractices")}</p>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ModuleRow({ module, open, current, liveEditor, onToggle, onSelect }: {
  module: AssessmentNavigationModule;
  open: boolean;
  current: boolean;
  liveEditor?: string;
  onToggle: () => void;
  onSelect: () => void;
}) {
  const ta = useTranslations("assessment");
  const completionIssue = module.reviewProgress ? "" : module.warningIssues && getAssessmentCompletionIssueLabel(ta, module.warningIssues);
  const status = module.locked
    ? ta("completeFirst", { names: (module.missingPrerequisites ?? []).join(", ") })
    : module.totalPractices === 0
      ? ta("noPracticesShort")
      : module.outstandingFlaggedCount > 0
        ? ta("changesLeft", { count: module.outstandingFlaggedCount })
        : completionIssue
          ? completionIssue
          : module.isFullyAnswered
            ? ta("allAnswered")
            : module.isRequiredComplete
              ? ta("requiredComplete")
              : ta("practiceProgress", { count: module.completedPracticeCount, total: module.totalPractices });
  const count = module.reviewProgress ?? `${module.completedPracticeCount}/${module.totalPractices}`;

  return (
    <div className={cn("group flex items-start rounded-md transition-colors", current ? "bg-slate-100" : "hover:bg-slate-50")}>
      {module.locked ? (
        <span className="flex size-8 shrink-0 items-center justify-center text-slate-400" aria-hidden="true">
          <LockKeyhole className="size-3.5" />
        </span>
      ) : (
        <button type="button" onClick={onToggle} aria-expanded={open}
          aria-label={ta(open ? "workspace.hidePractices" : "workspace.showPractices", { name: module.name })}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
          {open ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronRight className="size-3.5" aria-hidden="true" />}
        </button>
      )}
      <button type="button" onClick={onSelect} aria-current={current ? "page" : undefined} title={module.locked ? status : module.name}
        aria-label={ta("moduleNavigationLabel", { number: module.number, name: module.name, progress: module.reviewProgress ? `${module.reviewProgress}, ` : "", status })}
        className="flex min-w-0 flex-1 items-start gap-2 rounded-md py-1.5 pr-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400">
        <span className={cn("line-clamp-2 min-w-0 flex-1 text-[13px] leading-[1.4]",
          open || current ? "font-semibold text-slate-900" : "font-medium text-slate-600",
          module.locked && "text-slate-500")}>
          {module.name}
        </span>
        <span className="mt-px flex shrink-0 items-center gap-2 text-xs" aria-hidden="true">
          {liveEditor ? (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <span className="size-[7px] rounded-full bg-emerald-500" />{liveEditor.split(" ")[0]}
            </span>
          ) : module.mine ? <span className="text-portal-700">{ta("you")}</span> : null}
          {module.outstandingFlaggedCount > 0 && !module.reviewProgress
            ? <span className="inline-flex items-center gap-1 font-semibold text-orange-700"><Flag className="size-3" />{module.outstandingFlaggedCount}</span>
            : <span className={cn("tabular-nums", completionIssue ? "font-medium text-amber-700" : "text-slate-500")}>
                {module.locked ? ta("workspace.locked") : count}
              </span>}
        </span>
      </button>
    </div>
  );
}

function PracticeRow({ practice, index, practices, activePracticeKey, liveEditor, onSelect }: {
  practice: AssessmentNavigationPractice;
  index: number;
  practices: AssessmentNavigationPractice[];
  activePracticeKey: string | null;
  liveEditor?: string;
  onSelect: () => void;
}) {
  const ta = useTranslations("assessment");
  const activeIndex = practices.findIndex(item => item.key === activePracticeKey);
  const railState = getAssessmentPracticeRailState(index, activeIndex, practice.isRequiredComplete);
  const completionIssue = practice.reviewProgress ? "" : practice.warningIssues && getAssessmentCompletionIssueLabel(ta, practice.warningIssues);
  const active = railState === "current";
  const behindIncomplete = railState === "behind-incomplete" && Boolean(completionIssue || practice.reviewProgress);
  const progressLabel = practice.reviewProgress || ta("answered", { answered: practice.answeredCount, total: practice.totalEnabledQuestions });
  const supportingLabel = practice.outstandingFlaggedCount > 0
    ? ta("changesLeft", { count: practice.outstandingFlaggedCount })
    : completionIssue
      ? active ? ta("currentStatus", { status: completionIssue }) : completionIssue
      : active
        ? ta("currentStatus", { status: progressLabel })
        : railState === "completed"
          ? practice.isFullyAnswered ? ta("allAnswered") : ta("requiredCompleteShort")
          : behindIncomplete
            ? ta("incompleteStatus", { status: progressLabel })
            : progressLabel;
  const progressState = getContentsPracticeState({ ...practice, hasWarning: Boolean(completionIssue) }, { live: Boolean(liveEditor) });
  // The open practice shows as in progress until it is done.
  const state = active && (progressState === "todo" || progressState === "warning") ? "started" : progressState;
  const label = liveEditor ? `${practice.name}, ${supportingLabel} · ${ta("workspace.answeringNow", { name: liveEditor })}` : `${practice.name}, ${supportingLabel}`;

  return (
    <button type="button" onClick={onSelect} aria-current={active ? "step" : undefined} aria-label={label}
      title={liveEditor ? ta("workspace.answeringNow", { name: liveEditor }) : practice.name}
      className={cn("flex w-full min-w-0 items-start gap-[9px] rounded-md px-2.5 py-1.5 text-left text-[13px] leading-[1.4] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400",
        active ? "bg-portal-50 font-semibold text-portal-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900")}>
      <span className="mt-0.5 flex">
        <PracticeDot state={state} />
      </span>
      <span className="line-clamp-2 min-w-0 flex-1">{practice.name}</span>
      {active && !practice.isRequiredComplete && practice.totalEnabledQuestions > 0 && (
        <span className="shrink-0 text-xs font-semibold tabular-nums text-portal-700" aria-hidden="true">
          {practice.reviewProgress ?? `${practice.answeredCount}/${practice.totalEnabledQuestions}`}
        </span>
      )}
    </button>
  );
}

export function PracticeDot({ state, className }: { state: ContentsPracticeState; className?: string }) {
  const base = cn("flex size-3.5 shrink-0 items-center justify-center rounded-full", className);
  switch (state) {
    case "done":
      return <span aria-hidden="true" className={cn(base, "bg-emerald-600 text-white")}><Check className="size-[9px] stroke-[3.5]" /></span>;
    case "flagged":
      return <span aria-hidden="true" className={cn(base, "text-orange-600")}><Flag className="size-3" /></span>;
    case "live":
      return <span aria-hidden="true" className={cn(base, "border-2 border-emerald-500")}><span className="size-[5px] rounded-full bg-emerald-500" /></span>;
    case "warning":
      return <span aria-hidden="true" className={cn(base, "border-2 border-amber-500")}><span className="size-[5px] rounded-full bg-amber-500" /></span>;
    case "started":
      return <span aria-hidden="true" className={cn(base, "border-2 border-portal-500")}><span className="size-[5px] rounded-full bg-portal-500" /></span>;
    case "locked":
      return <span aria-hidden="true" className={cn(base, "text-slate-400")}><LockKeyhole className="size-3" /></span>;
    default:
      return <span aria-hidden="true" className={cn(base, "border-[1.5px] border-slate-300")} />;
  }
}
