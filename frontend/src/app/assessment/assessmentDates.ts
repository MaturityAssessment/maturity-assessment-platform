import type { useFormatter } from "next-intl";

type AssessmentFormatter = ReturnType<typeof useFormatter>;

/** Calendar dates have no timezone; formatting must retain their day. */
export function formatCalendarDate(format: AssessmentFormatter, value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime())
    ? format.dateTime(date, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : value;
}

/** Keep the existing browser-local display for timestamps, including offset-free API values. */
export function formatAssessmentTimestamp(format: AssessmentFormatter, value: string, includeTime = true) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? format.dateTime(date, {
    day: "numeric", month: "short", year: "numeric",
    ...(includeTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }) : value;
}
