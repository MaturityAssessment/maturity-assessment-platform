"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Building2, Send, UserRound, Users, type LucideIcon } from "lucide-react";
import type { MaturityModelSummary } from "@/api/types";
import { formatShortDate } from "@/app/organization/organizationView";
import { workHref, type HomeNextStep, type HomeSource, type HomeStage, type HomeWorkDetail, type HomeWorkItem } from "../homeWork";

export type HomeWorkView = {
  item: HomeWorkItem;
  name: string;
  model?: MaturityModelSummary;
  detail?: HomeWorkDetail;
  step: HomeNextStep;
  source: HomeSource;
};

export type HomeTranslator = ReturnType<typeof useTranslations<"dashboard.home">>;

export const STAGE_LABEL = { answering: "stageAnswering", changes: "stageChanges", review: "stageReview", results: "stageResults" } as const;

/** The stage as a coloured dot and word, the same as campaign statuses. */
export const STAGE_TONE: Record<HomeStage, { dot: string; text: string }> = {
  answering: { dot: "bg-indigo-500", text: "text-indigo-800" },
  changes: { dot: "bg-amber-500", text: "text-amber-800" },
  review: { dot: "bg-slate-400", text: "text-slate-700" },
  results: { dot: "bg-emerald-500", text: "text-emerald-700" },
};

/** The model and version; only the version when the assessment is already called after its model. */
export function modelLabel(model: MaturityModelSummary | undefined, t: HomeTranslator, assessmentName?: string) {
  if (!model) return "";
  if (assessmentName === model.name) return model.version != null ? t("version", { version: model.version }) : "";
  return model.version != null ? t("modelVersion", { name: model.name, version: model.version }) : model.name;
}

/** Where the work comes from, with its icon: the campaign, the team (or just the person), or the other organization. */
export function workSource(view: HomeWorkView, t: HomeTranslator): { icon: LucideIcon; label: string } {
  const { item: { assessment }, source } = view;
  if (source === "campaign") return { icon: Send, label: [t("campaign"), assessment.campaignName !== view.name && assessment.campaignName].filter(Boolean).join(" · ") };
  if (source === "organization") return { icon: Building2, label: assessment.assessedOrganizationName || t("otherOrganization") };
  if (!assessment.shared) return { icon: UserRound, label: t("personalAssessment") };
  return { icon: Users, label: [t("teamAssessment"), assessment.assessedOrganizationName].filter(Boolean).join(" · ") };
}

/** Where opening the assessment leads: its results once evaluated. */
export function openHref({ item }: HomeWorkView) {
  return workHref(item.assessment, item.stage === "results" ? "results" : undefined);
}

/** When the stage was reached, for work that is no longer being answered. */
export function stageDate({ item }: HomeWorkView, t: HomeTranslator, date: (value?: string) => string) {
  const at = date(item.assessment.updatedAt ?? item.assessment.createdAt);
  if (item.stage === "review") return t("submittedOn", { date: at });
  if (item.stage === "results") return t("evaluatedOn", { date: at });
  if (item.stage === "changes") return t("returnedOn", { date: at });
  return "";
}

/** The step's text action on a row, or none when there is nothing to do but open the assessment. */
export function rowStepAction({ item, step }: HomeWorkView, t: HomeTranslator) {
  switch (step.kind) {
    case "practice": return t(item.stage === "changes" ? "addressFeedback" : "continue");
    case "submit": return t("stepSubmit");
    case "changes": return t("addressFeedback");
    case "team": return t("viewTeam");
    case "results": return t("viewResults");
    default: return null;
  }
}

/** Short dates as on the Campaigns tab: the year only when it is not the current one. */
export function useHomeDate() {
  const format = useFormatter();
  return (value?: string) => value ? formatShortDate(value, format) : "";
}
