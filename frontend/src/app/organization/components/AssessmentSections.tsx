"use client";
import AssessmentCampaignContext from "@/components/assessment/AssessmentCampaignContext";
import { useTranslations, useFormatter } from "next-intl";
import Link from "next/link";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import { assessmentHref, type CollaborationPerson } from "@/app/assessment/sharedAssessments";
import { formatRelativeDate, getAssessmentName, getAssessmentProgress, getAssessmentScorePercentage } from "@/app/dashboard/dashboardAssessments";
import { Avatar } from "./OrganizationShell";
import { initials } from "../organizationView";

type Models = Record<number, MaturityModelSummary>;
type CampaignPreview = (campaignId: number, assignmentId?: number | null) => void;

const link = "inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50";

function modelLabel(assessment: AssessmentResponse, models: Models, fallback: string) {
  const model = assessment.maturityModelId ? models[assessment.maturityModelId] : undefined;
  const version = assessment.maturityModelVersion ?? model?.version;
  return [model?.name, version != null ? `v${version}` : ""].filter(Boolean).join(" ") || assessment.domainName || fallback;
}

function SectionCard({ id, title, aside, children, helpTourTarget }: { id: string; title: string; aside?: React.ReactNode; children: React.ReactNode; helpTourTarget?: string }) {
  return (
    <section data-help-tour={helpTourTarget} aria-labelledby={id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
        <h2 id={id} className="text-[17px] font-bold text-slate-900">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function People({ people, strict }: { people: CollaborationPerson[]; strict: boolean }) {
  const t = useTranslations("organization");
  if (people.length === 0) return <span className="text-sm text-amber-800">{t(strict ? "unassigned" : "noSavedContributors")}</span>;
  const shown = people.slice(0, 4);
  return (
    <div className="flex" title={people.map(person => person.name).join(", ")} aria-label={t(strict ? "assignedPeople" : "savedContributors", { names: people.map(person => person.name).join(", ") })}>
      {shown.map((person, index) => <span key={person.id} className={index ? "-ml-1.5 rounded-full ring-2 ring-white" : "rounded-full ring-2 ring-white"}><Avatar text={initials(person)} size="sm" /></span>)}
      {people.length > shown.length && <span className="-ml-1.5 rounded-full ring-2 ring-white"><Avatar text={`+${people.length - shown.length}`} size="sm" tone="slate" /></span>}
    </div>
  );
}

export function TeamAssessments({ assessments, models, teams, administrator, onStart, onCampaignPreview }: {
  assessments: AssessmentResponse[]; models: Models; teams: Record<number, CollaborationPerson[]>; administrator: boolean; onStart?: () => void;
  onCampaignPreview?: CampaignPreview;
}) {
  const t = useTranslations();
  const format = useFormatter();
  return (
    <SectionCard id="team-assessments" helpTourTarget="organization-work" title={t("organization.teamTitle")} aside={<Link href="/organization/history" className="text-sm font-semibold text-indigo-700 hover:underline">{t("organization.allAssessments")}</Link>}>
      {assessments.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-5">
          <p className="text-sm text-slate-600">{t(administrator ? "organization.teamEmptyAdmin" : "organization.teamEmptyMember")}</p>
          {administrator && onStart && <button type="button" onClick={onStart} className={link}>{t("organization.startTeam")}</button>}
        </div>
      )}
      <ul>
        {assessments.map(assessment => {
          const progress = getAssessmentProgress(assessment, models);
          const assigned = assessment.permissions?.assignedModuleIds.length ?? 0;
          const waiting = assessment.status === "PENDING_REVIEW";
          const changes = assessment.status === "CHANGES_REQUESTED";
          return (
            <li key={assessment.id} className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-5 py-4">
              <div className="min-w-0 flex-[1_1_220px]">
                <p className="font-semibold text-slate-900">{getAssessmentName(assessment, models, t)}</p>
                <AssessmentCampaignContext assessment={assessment} onOpenCampaign={onCampaignPreview} />
                <p className="text-sm text-slate-600">{modelLabel(assessment, models, t("organization.modelFallback"))} · {t("dashboard.updatedAt", { date: formatRelativeDate(assessment.updatedAt || assessment.createdAt, t, format) })}</p>
                {!waiting && !changes && <div className="mt-2"><People people={teams[assessment.id] ?? []} strict={assessment.moduleAssignmentsEnabled === true} /></div>}
                {assessment.moduleAssignmentsEnabled && !administrator && !waiting && (assigned > 0 || (teams[assessment.id]?.length ?? 0) > 0) && (
                  <p className={`mt-0.5 text-sm ${assigned > 0 ? "font-semibold text-indigo-700" : "text-slate-500"}`}>
                    {assigned > 0 ? t("organization.assignedModules", { count: assigned }) : t("organization.notAssigned")}
                  </p>
                )}
              </div>
              {waiting || changes ? (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${waiting ? "bg-blue-50 text-blue-800" : "bg-amber-50 text-amber-800"}`}>{waiting ? t("organization.waitingReview") : t("common.status.changesRequested")}</span>
              ) : (
                <>
                  <div className="w-full sm:w-36">
                    <div className="mb-1.5 flex justify-between text-sm"><span className="text-slate-600">{t("organization.answered")}</span><span className="font-semibold text-slate-900">{format.number(progress / 100, { style: "percent" })}</span></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={t("organization.questionsAnswered")} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                      <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                </>
              )}
              <Link href={assessmentHref(assessment)} className={link}>{t(waiting ? "organization.view" : "organization.open")}</Link>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

export function LatestResults({ assessments, models, onCampaignPreview }: { assessments: AssessmentResponse[]; models: Models; onCampaignPreview?: CampaignPreview }) {
  const t = useTranslations();
  const format = useFormatter();
  return (
    <SectionCard id="latest-results" helpTourTarget={assessments.length > 0 ? "organization-results" : undefined} title={t("organization.latestResults")} aside={<span className="text-sm text-slate-600">{t("organization.latestHelp")}</span>}>
      {assessments.length === 0 && <p className="border-t border-slate-100 px-5 py-5 text-sm text-slate-600">{t("organization.latestEmpty")}</p>}
      <ul>
        {assessments.map(assessment => {
          const score = getAssessmentScorePercentage(assessment, models);
          const withheld = assessment.scoreState === "withheld";
          return (
            <li key={assessment.id} className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-5 py-4">
              <div className="min-w-0 flex-[1_1_200px]">
                <p className="font-semibold text-slate-900">{getAssessmentName(assessment, models, t)}</p>
                <AssessmentCampaignContext assessment={assessment} onOpenCampaign={onCampaignPreview} />
                <p className="text-sm text-slate-600">{modelLabel(assessment, models, t("organization.modelFallback"))} · {t("dashboard.completedAt", { date: formatRelativeDate(assessment.updatedAt || assessment.createdAt, t, format) })}</p>
              </div>
              <div className="flex w-full items-center gap-3 sm:w-52">
                {withheld ? <span className="text-sm text-slate-600">{t("dashboard.withheld")}</span> : <>
                  {assessment.overallMaturityLevel && <span className="whitespace-nowrap rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">{assessment.overallMaturityLevel}</span>}
                  {score != null && <>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true"><span className="block h-full rounded-full bg-indigo-600" style={{ width: `${Math.max(0, Math.min(100, score))}%` }} /></div>
                    <span className="text-sm font-semibold text-slate-900">{format.number(score / 100, { style: "percent" })}</span>
                  </>}
                </>}
              </div>
              <Link href={assessmentHref(assessment)} className="text-sm font-semibold text-indigo-700 hover:underline">{t("organization.seeResults")}</Link>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
