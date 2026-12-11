"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { CollaborationPerson } from "@/app/assessment/sharedAssessments";
import { initials, type HomeModule, type HomeModuleState, type HomeStage } from "../homeWork";

export const homeCardClass = "rounded-xl border border-slate-200 bg-white";
export const primaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
export const softButtonClass =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-60";
export const secondaryButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-60";
export const textButtonClass =
  "rounded text-sm font-semibold text-indigo-700 hover:text-indigo-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-50";

const STAGE_STYLE: Record<HomeStage, string> = {
  answering: "bg-indigo-50 text-indigo-800",
  changes: "bg-amber-100 text-amber-900",
  review: "bg-sky-100 text-sky-900",
  results: "bg-green-100 text-green-800",
};
const STAGE_LABEL = { answering: "stageAnswering", changes: "stageChanges", review: "stageReview", results: "stageResults" } as const;

export function StageChip({ stage }: { stage: HomeStage }) {
  const t = useTranslations("dashboard.home");
  return <Chip className={STAGE_STYLE[stage]}>{t(STAGE_LABEL[stage])}</Chip>;
}

const MODULE_STYLE: Record<HomeModuleState, string> = {
  done: "bg-green-100 text-green-800",
  progress: "bg-indigo-50 text-indigo-800",
  todo: "bg-slate-100 text-slate-600",
  unassigned: "bg-amber-100 text-amber-900",
};
const MODULE_LABEL = { done: "moduleDone", progress: "moduleProgress", todo: "moduleTodo", unassigned: "moduleUnassigned" } as const;

export function ModuleChip({ state }: { state: HomeModuleState }) {
  const t = useTranslations("dashboard.home");
  return <Chip className={MODULE_STYLE[state]}>{t(MODULE_LABEL[state])}</Chip>;
}

function Chip({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

const AVATAR_STYLES = [
  "bg-indigo-100 text-indigo-800",
  "bg-emerald-100 text-emerald-800",
  "bg-amber-100 text-amber-800",
  "bg-pink-100 text-pink-800",
  "bg-sky-100 text-sky-800",
];

export function avatarStyle(id: number) {
  return AVATAR_STYLES[Math.abs(id) % AVATAR_STYLES.length];
}

export function Avatar({ id, name, size = "sm" }: { id: number; name: string; size?: "sm" | "md" }) {
  const box = size === "md" ? "h-7 w-7 text-[11px]" : "h-6 w-6 text-[10px]";
  return (
    <span title={name} className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ring-2 ring-white ${box} ${avatarStyle(id)}`}>
      {initials(name)}
    </span>
  );
}

/** Overlapping avatars of everyone answering, without repeats. */
export function AvatarStack({ people, max = 4 }: { people: CollaborationPerson[]; max?: number }) {
  if (!people.length) return null;
  const shown = people.slice(0, max);
  return (
    <span className="flex items-center" aria-label={people.map(person => person.name).join(", ")}>
      {shown.map((person, index) => (
        <span key={person.id} className={index ? "-ml-1" : ""} aria-hidden="true"><Avatar id={person.id} name={person.name} /></span>
      ))}
      {people.length > max && <span className="-ml-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-100 px-1 text-[10px] font-bold text-slate-600 ring-2 ring-white" aria-hidden="true">+{people.length - max}</span>}
    </span>
  );
}

export function uniquePeople(modules: HomeModule[], strict = true) {
  const people = new Map<number, CollaborationPerson>();
  for (const entry of modules) for (const person of strict ? entry.assignees : entry.contributors ?? []) people.set(person.id, person);
  return [...people.values()];
}

export function ProgressBar({ value, total, tone = "indigo", track = "bg-indigo-100", className = "" }: {
  value: number; total: number; tone?: "indigo" | "green" | "sky"; track?: string; className?: string;
}) {
  const percent = total > 0 ? Math.round(Math.min(1, value / total) * 100) : 0;
  const fill = tone === "green" ? "bg-green-500" : tone === "sky" ? "bg-sky-400" : "bg-indigo-600";
  return (
    <span className={`block h-1.5 overflow-hidden rounded-full ${track} ${className}`} aria-hidden="true">
      <span className={`block h-full rounded-full ${fill}`} style={{ width: `${percent}%` }} />
    </span>
  );
}

const SEGMENT_STYLE: Record<HomeModuleState, string> = {
  done: "bg-indigo-600",
  progress: "bg-indigo-300",
  todo: "bg-slate-200",
  unassigned: "bg-amber-500",
};

/** One segment per module, coloured by where it stands. */
export function ModuleSegments({ modules }: { modules: HomeModule[] }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {modules.map(module => <span key={module.id} title={module.name} className={`h-1.5 min-w-0 flex-1 rounded-full ${SEGMENT_STYLE[module.state]}`} />)}
    </span>
  );
}
