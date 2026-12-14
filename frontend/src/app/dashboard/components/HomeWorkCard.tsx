"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, Check } from "lucide-react";
import { daysLeft } from "@/app/curator/campaigns/[id]/campaignFormat";
import { rowAction } from "@/app/organization/campaigns/CampaignList";
import { openDeadline } from "../homeWork";
import { primaryButtonClass } from "./HomePrimitives";
import { modelLabel, openHref, STAGE_LABEL, STAGE_TONE, stageDate, useHomeDate, workSource, type HomeTranslator, type HomeWorkView } from "./homeView";

type BandTone = "indigo" | "green" | "slate";
type Band = { tone: BandTone; kicker: string; title: string; sub?: string; action?: { label: string; href: string } };

const BAND_STYLE: Record<BandTone, { box: string; kicker: string }> = {
  indigo: { box: "border-indigo-100 bg-indigo-50", kicker: "text-indigo-700" },
  green: { box: "border-emerald-100 bg-emerald-50", kicker: "text-emerald-700" },
  slate: { box: "border-slate-200 bg-slate-50", kicker: "text-slate-600" },
};

/** The person's next step: what it is, why, and the one action that does it. */
function stepBand(view: HomeWorkView, t: HomeTranslator, date: (value?: string) => string, now = Date.now()): Band {
  const { item, step, detail } = view;
  const { assessment } = item;
  switch (step.kind) {
    case "practice":
      return { tone: "indigo", kicker: t("nextForYou"), title: [step.next.practiceCode, step.next.practiceName].filter(Boolean).join(" · "),
        sub: t("moduleLeft", { module: step.next.moduleName, count: step.next.left, total: step.next.total }), action: { label: t("continue"), href: step.href } };
    case "submit":
      return { tone: "indigo", kicker: t("nextForYou"), title: t("stepSubmit"), sub: t("submitHelp", { total: detail?.totalPractices ?? 0 }), action: { label: t("stepSubmit"), href: step.href } };
    case "changes":
      return { tone: "indigo", kicker: t("nextForYou"), title: t("stepChanges"), sub: t("changesHelp"), action: { label: t("addressFeedback"), href: step.href } };
    case "team": {
      const done = detail?.modules.filter(module => module.state === "done").length ?? 0;
      return { tone: "indigo", kicker: t("nextForYou"), title: t("stepTeam"), sub: detail ? t("modulesDone", { count: done, total: detail.modules.length }) : undefined, action: { label: t("viewTeam"), href: step.href } };
    }
    case "answered": {
      const organization = view.source === "organization" ? assessment.assessedOrganizationName : null;
      const sub = assessment.permissions?.canSubmit ? t("answeredSubmitter") : organization ? t("answeredOwner", { organization }) : t("answeredTeam");
      return { tone: "green", kicker: t("yourPartDone"), title: t("stepAnswered"), sub };
    }
    case "review":
      return { tone: "slate", kicker: t("next"), title: t("stepReview"), sub: t("reviewHelp") };
    case "results":
      return { tone: "green", kicker: t("result"), title: assessment.overallMaturityLevel?.trim() || t("stepResults"),
        sub: assessment.overallMaturityLevel?.trim() ? t("overallLevel") : undefined, action: { label: t("viewResults"), href: step.href } };
    default: {
      const expired = assessment.status === "DRAFT" && assessment.campaignEndsAt != null && Date.parse(assessment.campaignEndsAt) <= now;
      return { tone: "slate", kicker: t("next"), title: t("stepOpen"), sub: expired ? t("deadlinePassed") : undefined, action: { label: t("open"), href: step.href } };
    }
  }
}

/** One piece of work: where it comes from, where it stands, and the person's next step at the bottom. */
export default function HomeWorkCard({ view, loading }: { view: HomeWorkView; loading: boolean }) {
  const t = useTranslations("dashboard.home");
  const date = useHomeDate();
  const { item, detail, name } = view;
  const { assessment, stage } = item;
  const source = workSource(view, t);
  const model = modelLabel(view.model, t, name);
  const active = stage === "answering" || stage === "changes";
  const waiting = loading && active && !detail;
  const band = stepBand(view, t, date);
  const style = BAND_STYLE[band.tone];
  const endsAt = openDeadline(item) ? assessment.campaignEndsAt! : null;
  const days = endsAt ? daysLeft(endsAt) : null;
  const closed = stage === "answering" && !endsAt && assessment.campaignEndsAt ? date(assessment.campaignEndsAt) : "";
  const progress = active ? (detail ? [detail.answeredPractices, detail.totalPractices] : null) : [1, 1];
  const complete = progress !== null && progress[1] > 0 && progress[0] >= progress[1];
  const fill = stage === "review" ? "bg-slate-300" : complete ? "bg-emerald-500" : "bg-indigo-500";

  return (
    <section aria-labelledby="home-work-title" data-help-tour="dashboard-ongoing-work" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="p-5 sm:px-6 sm:pb-5 sm:pt-[22px]">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
          <div className="min-w-0 flex-[1_1_18rem]">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
              <source.icon aria-hidden="true" className="h-[15px] w-[15px] shrink-0" />
              <span className="min-w-0 break-words">{source.label}</span>
            </p>
            <h2 id="home-work-title" className="mt-2 break-words text-xl font-bold leading-snug text-slate-950 sm:text-[22px]">{name}</h2>
            {model && <p className="mt-0.5 text-sm text-slate-500">{model}</p>}
          </div>
          <Link href={openHref(view)} className={rowAction}>{t("openAssessment")}<ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
        </div>

        <p className="mb-2 mt-4 text-sm leading-6 text-slate-700">
          <strong className={`font-semibold ${STAGE_TONE[stage].text}`}>{t(STAGE_LABEL[stage])}</strong>
          {active && detail && <> · {t("practicesProgress", { count: detail.answeredPractices, total: detail.totalPractices })}</>}
          {!active && <> · {stageDate(view, t, date)}</>}
          {endsAt && <> · {t("closesOn", { date: date(endsAt) })}{days !== null && <span className={days <= 14 ? "text-amber-700" : "text-slate-500"}> ({t("daysLeft", { count: days })})</span>}</>}
          {closed && <> · {t("closedOn", { date: closed })}</>}
        </p>
        {progress ? (
          <div role="progressbar" aria-label={t("progressLabel")} aria-valuemin={0} aria-valuemax={progress[1]} aria-valuenow={progress[0]} className="h-2 overflow-hidden rounded-full bg-slate-100">
            <span className={`block h-full rounded-full ${fill}`} style={{ width: `${progress[1] > 0 ? Math.min(100, Math.round(progress[0] / progress[1] * 100)) : 0}%` }} />
          </div>
        ) : <span aria-hidden="true" className={`block h-2 rounded-full bg-slate-100 ${waiting ? "animate-pulse" : ""}`} />}
      </div>

      {waiting ? (
        <div aria-hidden="true" className={`border-t px-5 py-[18px] sm:px-6 ${BAND_STYLE.indigo.box}`}>
          <span className="block h-3 w-24 animate-pulse rounded bg-indigo-100" />
          <span className="mt-2.5 block h-5 w-2/3 max-w-sm animate-pulse rounded bg-indigo-100" />
        </div>
      ) : (
        <div className={`flex flex-wrap items-center gap-x-5 gap-y-3.5 border-t px-5 py-[18px] sm:px-6 ${style.box}`}>
          {band.tone === "green" && !band.action && (
            <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100">
              <Check className="h-[18px] w-[18px] text-emerald-700" strokeWidth={2.5} />
            </span>
          )}
          <div className="min-w-0 flex-[1_1_15rem]">
            <p className={`text-xs font-semibold uppercase tracking-[0.08em] ${style.kicker}`}>{band.kicker}</p>
            <p className="mt-0.5 break-words text-lg font-semibold leading-snug text-slate-950">{band.title}</p>
            {band.sub && <p className="mt-0.5 text-sm text-slate-600">{band.sub}</p>}
          </div>
          {band.action && (
            <Link href={band.action.href} className={`${primaryButtonClass} min-h-11 basis-full px-5 sm:basis-auto`}>
              {band.action.label}<ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
