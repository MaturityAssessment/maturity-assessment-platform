"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import OrganizationShell, { headerButton, Notice } from "../../components/OrganizationShell";
import useOrganizationCampaigns from "../useOrganizationCampaigns";
import { CampaignAssessmentLink, CampaignAssessmentProgress, CampaignDecision, CampaignState } from "../CampaignParticipationCard";
import { participationKey } from "../campaignParticipation";

export default function OrganizationCampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const t = useTranslations("participation");
  const errors = useTranslations("errors");
  const format = useFormatter();
  const { campaigns, loading, error, reload } = useOrganizationCampaigns(id, params.get("assignmentId"));
  const c = campaigns[0];
  return <OrganizationShell tab="campaigns" subtitle={t("subtitle")}>
    <Link href="/organization/campaigns" className="inline-flex min-h-11 items-center rounded text-sm font-semibold text-indigo-700 hover:underline">← {t("back")}</Link>
    {loading ? <p role="status" className="py-10 text-slate-500">{t("loading")}</p> : error || !c ? <><Notice tone="error">{errors(error ?? "campaignLoadDetail")}</Notice><button className={headerButton} onClick={() => void reload()}>{t("retry")}</button></> : <div className="mt-3 space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3"><h2 className="break-words text-2xl font-bold text-slate-950 sm:text-3xl">{c.name}</h2><CampaignState campaign={c} /></header>
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="campaign-about">
        <h3 id="campaign-about" className="text-lg font-bold text-slate-900">{t("about")}</h3>
        {c.description && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{c.description}</p>}
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-slate-500">{t("organizer")}</dt><dd className="mt-1 font-medium text-slate-900">{[c.organizerName, c.organizerOrganizationName].filter(Boolean).join(" · ") || t("organizerUnavailable")}</dd></div>
          <div><dt className="text-slate-500">{t("model")}</dt><dd className="mt-1"><Link href={`/maturity-models/${c.maturityModelId}`} className="font-semibold text-indigo-700 hover:underline">{c.maturityModelName} v{c.maturityModelVersion}</Link></dd></div>
          <div><dt className="text-slate-500">{t("submissionDeadline")}</dt><dd className="mt-1 font-medium text-slate-900">{format.dateTime(new Date(c.endsAt), { dateStyle: "long", timeStyle: "short" })}</dd></div>
          <div><dt className="text-slate-500">{t("participation")}</dt><dd className="mt-1 font-medium text-slate-900">{t(participationKey(c))}</dd></div>
        </dl>
        {c.status === "REVIEW" && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t("reviewHelp")}</p>}
        {c.targetProfile && <div className="mt-5 border-t border-slate-100 pt-4"><h4 className="font-semibold text-slate-900">{t("requirements")}: {c.targetProfile.name}</h4>{c.targetProfile.description && <p className="mt-1 text-sm text-slate-600">{c.targetProfile.description}</p>}<ul className="mt-2 space-y-1 text-sm text-slate-700">{c.targetProfile.requirements.map((requirement, index) => <li key={index}>{requirement.moduleCode || requirement.dimensionCode || requirement.elementType}: {format.number(requirement.minimumScore, { style: "percent", maximumFractionDigits: 0 })}</li>)}</ul></div>}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="campaign-our-assessment"><h3 id="campaign-our-assessment" className="text-lg font-bold text-slate-900">{t("ourAssessment")}</h3>
        <p className="mt-2 text-sm text-slate-600">{c.assessmentStatus ? t(`assessmentStatus.${c.assessmentStatus}`) : t(c.retainedWork ? "assessmentUnavailable" : "notStarted")}</p>
        <CampaignAssessmentProgress campaign={c} /><div className="mt-4"><CampaignAssessmentLink campaign={c} /></div><CampaignDecision campaign={c} onChanged={reload} />
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="campaign-reports"><h3 id="campaign-reports" className="text-lg font-bold text-slate-900">{t("campaignReport")}</h3><p className="mt-2 text-sm text-slate-600">{t(c.reportPublishedAt ? "reportHelp" : "awaitingPublication")}</p>{c.reportPublishedAt && <div className="mt-4"><Link className={headerButton} href={`/reports/campaigns/${c.id}`}>{t("viewReport")}</Link><p className="mt-2 text-xs text-slate-500">{t("publishedOn", { date: format.dateTime(new Date(c.reportPublishedAt), { dateStyle: "medium" }) })}</p></div>}</section>
    </div>}
  </OrganizationShell>;
}
