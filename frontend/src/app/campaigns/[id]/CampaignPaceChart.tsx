"use client";
import { useLocale, useTranslations } from "next-intl";
import type { CampaignDetail } from "@/api/types";
import { formatDay } from "./campaignFormat";

const WIDTH = 640;
const HEIGHT = 220;
const LEFT = 16;
const RIGHT = 624;
const TOP = 24;
const BOTTOM = 180;

/** Cumulative first submissions against the requested total, with a straight-line pace projection to the deadline. */
export function paceProjection(submissions: number[], start: number, end: number, now: number, total: number) {
  if (submissions.length < 2 || now >= end || now <= start) return null;
  const rate = submissions.length / (now - start);
  return Math.min(total, Math.round(submissions.length + rate * (end - now)));
}

export default function CampaignPaceChart({ campaign, now = Date.now() }: { campaign: CampaignDetail; now?: number }) {
  const t = useTranslations("campaigns");
  const locale = useLocale();
  const total = campaign.participants.length;
  const start = Date.parse(campaign.createdAt);
  const end = Date.parse(campaign.endsAt);
  const submissions = campaign.participants
    .map(participant => participant.submittedAt ? Date.parse(participant.submittedAt) : Number.NaN)
    .filter(Number.isFinite)
    .sort((left, right) => left - right);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || total === 0) return null;

  const last = Math.min(now, end);
  const x = (time: number) => LEFT + ((Math.min(Math.max(time, start), end) - start) / (end - start)) * (RIGHT - LEFT);
  const y = (count: number) => BOTTOM - (count / total) * (BOTTOM - TOP);
  const steps = [`M${x(start)},${y(0)}`];
  submissions.forEach((time, index) => { steps.push(`H${x(time)}`, `V${y(index + 1)}`); });
  steps.push(`H${x(last)}`);
  const projected = paceProjection(submissions, start, end, now, total);
  const submitted = submissions.length;

  return (
    <figure className="m-0">
      <figcaption className="text-sm text-slate-600">
        {t("paceSubmitted", { submitted, total })}
        {projected != null && <> {t.rich("paceProjection", { projected, strong: chunks => <strong className="text-slate-900">{chunks}</strong> })}</>}
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mt-3 block h-auto w-full" role="img"
        aria-label={t("paceSummary", { submitted, total, projection: projected == null ? "none" : "available", projected: projected ?? 0 })}>
        <line x1={LEFT} x2={RIGHT} y1={BOTTOM} y2={BOTTOM} stroke="#e2e8f0" />
        <line x1={LEFT} x2={RIGHT} y1={TOP} y2={TOP} stroke="#cbd5e1" strokeDasharray="4 4" />
        <text x={LEFT} y={TOP - 8} fontSize="12" fill="#64748b">{t("paceAll", { total })}</text>
        <line x1={RIGHT} x2={RIGHT} y1={TOP} y2={BOTTOM} stroke="#0f172a" strokeWidth="1.5" />
        <text x={RIGHT} y={BOTTOM + 22} fontSize="12" fill="#334155" textAnchor="end">{t("paceDeadline", { date: formatDay(campaign.endsAt, locale) })}</text>
        <text x={LEFT} y={BOTTOM + 22} fontSize="12" fill="#64748b">{formatDay(campaign.createdAt, locale)}</text>
        {now < end && (
          <>
            <line x1={x(now)} x2={x(now)} y1={TOP} y2={BOTTOM} stroke="#cbd5e1" />
            {x(now) > LEFT + 90 && x(now) < RIGHT - 130 && <text x={x(now)} y={BOTTOM + 22} fontSize="12" fill="#64748b" textAnchor="middle">{t("paceToday")}</text>}
          </>
        )}
        <path d={steps.join(" ")} fill="none" stroke="#4f46e5" strokeWidth="2" strokeLinejoin="round" />
        {projected != null && (
          <>
            <line x1={x(now)} y1={y(submitted)} x2={RIGHT} y2={y(projected)} stroke="#4f46e5" strokeWidth="2" strokeDasharray="6 5" />
            <circle cx={RIGHT} cy={y(projected)} r="4" fill="#fff" stroke="#4f46e5" strokeWidth="2" />
            <text x={RIGHT - 10} y={y(projected) - 10} fontSize="12" fontWeight="700" fill="#0f172a" textAnchor="end">{t("paceAbout", { projected })}</text>
          </>
        )}
        <circle cx={x(last)} cy={y(submitted)} r="4" fill="#4f46e5" />
        {submissions.map((time, index) => (
          <circle key={`${time}-${index}`} cx={x(time)} cy={y(index + 1)} r="10" fill="transparent">
            <title>{t("pacePoint", { date: formatDay(new Date(time).toISOString(), locale), submitted: index + 1 })}</title>
          </circle>
        ))}
      </svg>
    </figure>
  );
}
