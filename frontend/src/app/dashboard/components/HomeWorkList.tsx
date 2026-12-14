"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, Building2, ChevronRight, Send, Users } from "lucide-react";
import { rowAction } from "@/app/organization/campaigns/CampaignList";
import type { HomeSource } from "../homeWork";
import { modelLabel, openHref, rowStepAction, STAGE_LABEL, STAGE_TONE, stageDate, useHomeDate, type HomeWorkView } from "./homeView";

const GROUPS: { source: HomeSource; label: "groupCampaigns" | "groupTeam" | "groupOrganizations"; icon: typeof Send }[] = [
  { source: "campaign", label: "groupCampaigns", icon: Send },
  { source: "team", label: "groupTeam", icon: Users },
  { source: "organization", label: "groupOrganizations", icon: Building2 },
];
const COLUMNS = "@[38rem]:grid @[38rem]:grid-cols-[minmax(0,1fr)_11rem_12rem] @[38rem]:items-center @[38rem]:gap-5";

/** Several pieces of work in one list, grouped by where they come from under quiet label rows, as on Campaigns. */
export default function HomeWorkList({ views, total, loading }: { views: HomeWorkView[]; total: number; loading: boolean }) {
  const t = useTranslations("dashboard.home");
  const groups = GROUPS.map(group => ({ ...group, views: views.filter(view => view.source === group.source) })).filter(group => group.views.length);
  return (
    <section aria-labelledby="home-work-title" data-help-tour="dashboard-ongoing-work" className="min-w-0">
      <h2 id="home-work-title" className="sr-only">{t("ongoingWork")}</h2>
      <div className="@container overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div aria-hidden="true" className={`hidden border-b border-slate-200 px-5 pb-2 pt-3.5 text-xs font-semibold text-slate-500 ${COLUMNS}`}>
          <span>{t("assessmentColumn")}</span><span>{t("statusColumn")}</span><span />
        </div>
        {groups.map((group, index) => (
          <section key={group.source} aria-labelledby={`home-group-${group.source}`}>
            <div className={`flex min-h-10 items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 sm:px-5 ${index ? "border-t border-t-slate-200" : ""}`}>
              <group.icon aria-hidden="true" className="h-[15px] w-[15px] text-slate-500" />
              <h3 id={`home-group-${group.source}`} className="text-[13px] font-semibold text-slate-600">{t(group.label)}</h3>
              <span className="text-[13px] font-medium text-slate-400">{group.views.length}</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {group.views.map(view => <WorkRow key={view.item.assessment.id} view={view} loading={loading && !view.detail} />)}
            </ul>
          </section>
        ))}
      </div>
      {total > views.length && (
        <p className="mt-3 text-sm">
          <Link href="/assessments" className="font-semibold text-indigo-700 hover:text-indigo-900 hover:underline">{t("viewAllOngoing", { count: total })}</Link>
        </p>
      )}
    </section>
  );
}

function WorkRow({ view, loading }: { view: HomeWorkView; loading: boolean }) {
  const t = useTranslations("dashboard.home");
  const date = useHomeDate();
  const { item, detail, name } = view;
  const { assessment, stage } = item;
  const tone = STAGE_TONE[stage];
  const deadline = stage !== "answering" || !assessment.campaignEndsAt ? ""
    : t(Date.parse(assessment.campaignEndsAt) > Date.now() ? "closes" : "closed", { date: date(assessment.campaignEndsAt) });
  // The group already says it is the person's own organization.
  const who = view.source === "team" ? (assessment.shared ? "" : t("justMe"))
    : view.source === "organization" ? assessment.assessedOrganizationName : assessment.campaignName !== name ? assessment.campaignName : "";
  const meta = [who, modelLabel(view.model, t, name), deadline].filter(Boolean).join(" · ");
  const status = stage === "answering" ? (detail ? t("practicesProgress", { count: detail.answeredPractices, total: detail.totalPractices }) : "") : stageDate(view, t, date);
  const action = rowStepAction(view, t);
  const href = openHref(view);

  return (
    <li className={`px-4 py-3.5 sm:px-5 ${COLUMNS}`}>
      <div className="min-w-0">
        <Link href={href} className="break-words rounded text-[15px] font-semibold leading-snug text-slate-900 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">{name}</Link>
        {meta && <p className="mt-0.5 break-words text-[13px] text-slate-500">{meta}</p>}
      </div>
      <div className="mt-2 @[38rem]:mt-0">
        <span className={`inline-flex items-center gap-2 text-sm font-medium ${tone.text}`}><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} />{t(STAGE_LABEL[stage])}</span>
        {status ? <p className="ml-4 mt-0.5 text-[13px] text-slate-500">{status}</p>
          : loading && <span aria-hidden="true" className="ml-4 mt-1.5 block h-3 w-24 animate-pulse rounded bg-slate-100" />}
      </div>
      <div className={`@[38rem]:mt-0 @[38rem]:text-right ${action ? "mt-1.5" : ""}`}>
        {action
          ? <Link href={view.step.href} aria-label={`${action}: ${name}`} className={rowAction}>{action}<ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          : <Link href={href} aria-label={`${t("openAssessment")}: ${name}`} className="-mx-2.5 hidden h-10 w-10 items-center justify-center rounded-lg text-slate-400 @[38rem]:inline-flex transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"><ChevronRight aria-hidden="true" className="h-5 w-5" /></Link>}
      </div>
    </li>
  );
}
