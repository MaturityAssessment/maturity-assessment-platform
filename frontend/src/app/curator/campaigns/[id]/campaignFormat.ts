import type { CampaignTranslator } from "../campaignStages";

const DAY = 86_400_000;

export function formatDateTime(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function formatDay(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

/** Short deadline phrase for headers and lists, such as "Ends in 17 days" or "Ended Dec 18, 2026". */
export function deadlinePhrase(endsAt: string, now = Date.now(), t: CampaignTranslator, locale: string) {
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end)) return t("noDeadline");
  if (end <= now) return t("deadlineEnded", { date: formatDay(endsAt, locale) });
  const days = Math.ceil((end - now) / DAY);
  if (days <= 1) return t(new Date(end).toDateString() === new Date(now).toDateString() ? "endsToday" : "endsTomorrow");
  return t("endsInDays", { days });
}

export function daysLeft(endsAt: string, now = Date.now()) {
  const end = Date.parse(endsAt);
  return Number.isFinite(end) ? Math.ceil((end - now) / DAY) : null;
}
