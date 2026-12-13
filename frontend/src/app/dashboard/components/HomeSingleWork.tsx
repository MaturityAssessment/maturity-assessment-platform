"use client";

import AssessmentCampaignContext from "@/components/assessment/AssessmentCampaignContext";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { formatRelativeDate } from "../dashboardAssessments";
import type { HomeModule } from "../homeWork";
import { modelLabel, nextStepCopy, useShortDate, type HomeWorkView } from "./HomeWorkCards";
import { Avatar, homeCardClass, ModuleChip, primaryButtonClass, ProgressBar, StageChip } from "./HomePrimitives";

/** Approach B: one piece of work, its next step on top and every module below. */
export default function HomeSingleWork({ view, userId, detailsLoading }: { view: HomeWorkView; userId?: number; detailsLoading: boolean }) {
  return (
    <div className="min-w-0 space-y-4">
      <NextStepCard view={view} loading={detailsLoading && !view.detail} />
      {view.detail && (view.item.stage === "answering" || view.item.stage === "changes") && <ModuleTable view={view} userId={userId} />}
    </div>
  );
}

function NextStepCard({ view, loading }: { view: HomeWorkView; loading: boolean }) {
  const t = useTranslations("dashboard.home");
  const tAll = useTranslations();
  const format = useFormatter();
  const shortDate = useShortDate();
  const { item, step } = view;
  const { assessment, stage } = item;
  const copy = nextStepCopy(view, t);
  const updated = assessment.updatedAt ?? assessment.createdAt;
  const elapsed = Date.now() - new Date(updated).getTime();

  const title = step.kind === "practice"
    ? [step.next.practiceCode, step.next.practiceName].filter(Boolean).join(" · ")
    : copy.value;
  const trail = step.kind === "practice" ? `${view.name} › ${step.next.moduleName}` : view.name;
  const note = stage === "review" ? t("submittedOn", { date: shortDate(updated) })
    : stage === "results" ? t("evaluatedOn", { date: shortDate(updated) })
    : elapsed < 60_000 ? t("savedJustNow")
    : t("savedAgo", { time: formatRelativeDate(updated, tAll, format) });

  return (
    <section aria-labelledby="home-next-title" data-help-tour="dashboard-ongoing-work" className={`${homeCardClass} border-indigo-200 p-5 shadow-sm sm:p-6`}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-indigo-700">{copy.label}</p>
          {loading ? (
            <span className="mt-2 block h-7 w-2/3 animate-pulse rounded bg-slate-100" aria-hidden="true" />
          ) : (
            <h1 id="home-next-title" className="mt-1 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{title}</h1>
          )}
          <p className="mt-1 text-sm text-slate-600">{trail}</p>
          <AssessmentCampaignContext assessment={assessment} />
          {step.kind === "practice" && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <ProgressBar value={step.next.total - step.next.left} total={step.next.total} className="w-full max-w-xs" />
              <span className="shrink-0 text-sm text-slate-600">{t("practicesLeft", { count: step.next.left, total: step.next.total })}</span>
            </div>
          )}
          {step.kind !== "practice" && <div className="mt-3"><StageChip stage={stage} /></div>}
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
          <Link href={step.href} className={`${primaryButtonClass} min-h-11 px-5`}>{copy.action}</Link>
          <p className="text-center text-xs text-slate-500 sm:text-right">{note}</p>
        </div>
      </div>
    </section>
  );
}

function ModuleTable({ view, userId }: { view: HomeWorkView; userId?: number }) {
  const t = useTranslations("dashboard.home");
  const detail = view.detail!;
  const shared = true;
  const done = detail.modules.filter(module => module.state === "done").length;
  const meta = [modelLabel(view.model, t, view.name), t("modulesDone", { count: done, total: detail.modules.length })].filter(Boolean).join(" · ");

  return (
    <section aria-labelledby="home-modules-title" className={`${homeCardClass} overflow-hidden`}>
      <div className="flex items-start justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <h2 id="home-modules-title" className="font-semibold text-slate-950">{view.name}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{meta}</p>
        </div>
        <StageChip stage={view.item.stage} />
      </div>
      <table className="w-full table-fixed text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500">
          <tr>
            <th scope="col" className="px-5 py-2.5">{t("moduleColumn")}</th>
            {shared && <th scope="col" className="hidden w-[24%] px-3 py-2.5 md:table-cell">{t(view.item.assessment.moduleAssignmentsEnabled ? "assignedPeopleColumn" : "contributorsColumn")}</th>}
            <th scope="col" className="hidden w-[26%] px-3 py-2.5 sm:table-cell">{t("practicesColumn")}</th>
            <th scope="col" className="w-36 px-5 py-2.5 text-right">{t("statusColumn")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {detail.modules.map(module => <ModuleRow key={module.id} module={module} shared={shared} strict={view.item.assessment.moduleAssignmentsEnabled === true} userId={userId} />)}
        </tbody>
      </table>
    </section>
  );
}

function ModuleRow({ module, shared, strict, userId }: { module: HomeModule; shared: boolean; strict: boolean; userId?: number }) {
  const t = useTranslations("dashboard.home");
  const people = strict ? module.assignees : module.contributors ?? [];
  const names = people.map(person => person.id === userId ? t("you") : person.name.trim().split(/\s+/)[0]);
  return (
    <tr className={module.mine && shared ? "bg-indigo-50/50" : ""}>
      <td className="px-5 py-3">
        <span className={`block truncate ${module.mine && shared ? "font-semibold text-slate-950" : "text-slate-800"}`} title={module.name}>{module.name}</span>
        <span className="text-xs text-slate-500 sm:hidden">{module.answered}/{module.total}</span>
      </td>
      {shared && (
        <td className="hidden px-3 py-3 md:table-cell">
          {people.length ? (
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex shrink-0">{people.slice(0, 2).map((person, index) => <span key={person.id} className={index ? "-ml-1" : ""}><Avatar id={person.id} name={person.name} /></span>)}</span>
              <span className="truncate text-slate-700" title={names.join(", ")}>{names.join(", ")}</span>
            </span>
          ) : (
            <span className="flex items-center gap-2 text-slate-500">
              {strict && <span className="h-6 w-6 shrink-0 rounded-full border border-dashed border-amber-500" aria-hidden="true" />}
              {t(strict ? "noOneYet" : "noSavedContributors")}
            </span>
          )}
        </td>
      )}
      <td className="hidden px-3 py-3 sm:table-cell">
        <span className="flex items-center gap-2.5">
          <ProgressBar value={module.answered} total={module.total} tone={module.state === "done" ? "green" : "indigo"} track="bg-slate-200" className="w-full max-w-32" />
          <span className="shrink-0 text-xs tabular-nums text-slate-600">{module.answered}/{module.total}</span>
        </span>
      </td>
      <td className="px-5 py-3 text-right"><ModuleChip state={module.state} /></td>
    </tr>
  );
}
