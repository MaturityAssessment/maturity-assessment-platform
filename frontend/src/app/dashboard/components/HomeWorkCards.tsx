"use client";

import AssessmentCampaignContext from "@/components/assessment/AssessmentCampaignContext";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import type { MaturityModelSummary } from "@/api/types";
import { AssessmentIcon } from "@/components/dashboard/DashboardPrimitives";
import { workHref, type HomeNextStep, type HomeWorkDetail, type HomeWorkItem } from "../homeWork";
import {
  AvatarStack,
  homeCardClass,
  ModuleSegments,
  primaryButtonClass,
  ProgressBar,
  softButtonClass,
  StageChip,
  uniquePeople,
} from "./HomePrimitives";

export type HomeWorkView = {
  item: HomeWorkItem;
  name: string;
  model?: MaturityModelSummary;
  detail?: HomeWorkDetail;
  step: HomeNextStep;
};

type HomeTranslator = ReturnType<typeof useTranslations<"dashboard.home">>;

/** Label, text and action of a next step, the same on every Home layout. */
export function nextStepCopy(view: HomeWorkView, t: HomeTranslator) {
  const { step } = view;
  switch (step.kind) {
    case "practice":
      return { label: t("nextForYou"), value: t("moduleLeft", { module: step.next.moduleName, count: step.next.left, total: step.next.total }), action: t("continue") };
    case "submit": return { label: t("nextForYou"), value: t("stepSubmit"), action: t("review") };
    case "answered": return { label: t("nextForYou"), value: t("stepAnswered"), action: t("open") };
    case "changes": return { label: t("nextForYou"), value: t("stepChanges"), action: t("open") };
    case "team": return { label: t("next"), value: t("stepTeam"), action: t("open") };
    case "review": return { label: t("next"), value: t("stepReview"), action: t("open") };
    case "results": return { label: t("result"), value: view.item.assessment.overallMaturityLevel?.trim() || t("stepResults"), action: t("viewResults") };
    default: return { label: t("next"), value: t("stepOpen"), action: t("open") };
  }
}

/** The model and version; only the version when the assessment is already called after its model. */
export function modelLabel(model: MaturityModelSummary | undefined, t: HomeTranslator, assessmentName?: string) {
  if (!model) return "";
  if (assessmentName === model.name) return model.version != null ? t("version", { version: model.version }) : "";
  return model.version != null ? t("modelVersion", { name: model.name, version: model.version }) : model.name;
}

export function useShortDate() {
  const format = useFormatter();
  return (value?: string) => {
    const date = new Date(value ?? "");
    return Number.isFinite(date.getTime())
      ? format.dateTime(date, { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, day: "numeric", month: "short" })
      : "";
  };
}

/** Approach A: every piece of ongoing work as a card with its one next step. */
export default function HomeWorkCards({ views, total, onNewAssessment, detailsLoading }: {
  views: HomeWorkView[];
  total: number;
  onNewAssessment: () => void;
  detailsLoading: boolean;
}) {
  const t = useTranslations("dashboard.home");
  return (
    <section aria-labelledby="home-ongoing-title" className="min-w-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 id="home-ongoing-title" className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-950">
          {t("ongoingWork")}
          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-indigo-100 px-2 text-xs font-bold text-indigo-800">{total}</span>
        </h1>
        <button type="button" data-help-tour="dashboard-start-assessment" onClick={onNewAssessment} className={primaryButtonClass}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("newAssessment")}
        </button>
      </div>
      <ul data-help-tour="dashboard-ongoing-work" className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 min-[1400px]:grid-cols-2">
        {views.map(view => <li key={view.item.assessment.id} className="min-w-0"><WorkCard view={view} loading={detailsLoading && !view.detail} /></li>)}
      </ul>
      {total > views.length && (
        <p className="mt-4 text-sm">
          <Link href="/assessments" className="font-semibold text-indigo-700 hover:text-indigo-900 hover:underline">{t("viewAllOngoing", { count: total })}</Link>
        </p>
      )}
    </section>
  );
}

function WorkCard({ view, loading }: { view: HomeWorkView; loading: boolean }) {
  const t = useTranslations("dashboard.home");
  const shortDate = useShortDate();
  const { item, detail, model } = view;
  const { assessment, stage } = item;
  const shared = true;
  const people = detail ? uniquePeople(detail.modules, assessment.moduleAssignmentsEnabled === true) : [];
  const who = assessment.assessedOrganizationName || (people.length ? t("teamOf", { count: people.length }) : "");
  const meta = [modelLabel(model, t, view.name), who].filter(Boolean).join(" · ");
  const unassigned = detail && assessment.permissions?.canManage ? detail.modules.filter(module => module.state === "unassigned") : [];
  const copy = nextStepCopy(view, t);

  let progress: ReactNode;
  if (stage === "review" || stage === "results") {
    progress = <>
      <ProgressBar value={1} total={1} tone={stage === "results" ? "green" : "sky"} />
      <p className="mt-3 text-sm text-slate-600">{t(stage === "results" ? "evaluatedOn" : "submittedOn", { date: shortDate(assessment.updatedAt ?? assessment.createdAt) })}</p>
    </>;
  } else if (detail && shared) {
    const done = detail.modules.filter(module => module.state === "done").length;
    progress = <>
      <ModuleSegments modules={detail.modules} />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">{t("modulesDone", { count: done, total: detail.modules.length })}</p>
        <AvatarStack people={people} />
      </div>
    </>;
  } else if (detail) {
    progress = <>
      <ProgressBar value={detail.answeredPractices} total={detail.totalPractices} />
      <p className="mt-3 text-sm text-slate-600">{t("practicesAnswered", { count: detail.answeredPractices, total: detail.totalPractices })}</p>
    </>;
  } else {
    progress = <span className={`block h-1.5 rounded-full bg-slate-100 ${loading ? "animate-pulse" : ""}`} aria-hidden="true" />;
  }

  return (
    <article className={`${homeCardClass} flex h-full flex-col`} aria-labelledby={`work-${assessment.id}`}>
      <div className="flex-1 p-5">
        <div className="flex items-start gap-3">
          <AssessmentIcon iconKey={model?.domainIconKey} colorKey={model?.domainColorKey} domainName={model?.domainName ?? assessment.domainName ?? undefined} />
          <div className="min-w-0 flex-1">
            <h2 id={`work-${assessment.id}`} className="line-clamp-2 text-base font-semibold leading-snug text-slate-950" title={view.name}>{view.name}</h2>
            <div className="mt-1.5 flex min-w-0 items-center gap-2">
              <StageChip stage={stage} />
              {meta && <p className="min-w-0 truncate text-sm text-slate-500" title={meta}>{meta}</p>}
            </div>
            <AssessmentCampaignContext assessment={assessment} />
          </div>
        </div>
        <div className="mt-5">{progress}</div>
        {unassigned.length > 0 && (
          <p className="mt-4 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{unassigned.length === 1 ? t("unassigned", { module: unassigned[0].name }) : t("unassignedMany", { count: unassigned.length })}</span>
            <Link href={workHref(assessment, "team")} className="shrink-0 font-semibold underline underline-offset-2 hover:text-amber-950">{t("assign")}</Link>
          </p>
        )}
      </div>
      <div className="flex items-center gap-3 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500">{copy.label}</p>
          <p className="line-clamp-2 text-sm font-semibold text-slate-900" title={copy.value}>{copy.value}</p>
        </div>
        <Link href={view.step.href} className={softButtonClass} aria-label={`${copy.action}: ${view.name}`}>{copy.action}</Link>
      </div>
    </article>
  );
}
