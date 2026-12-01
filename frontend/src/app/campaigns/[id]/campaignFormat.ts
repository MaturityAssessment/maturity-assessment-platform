const DAY = 86_400_000;

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function formatDay(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

/** Short deadline phrase for headers and lists, such as "Ends in 17 days" or "Ended Dec 18, 2026". */
export function deadlinePhrase(endsAt: string, now = Date.now()) {
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end)) return "No deadline";
  if (end <= now) return `Ended ${formatDay(endsAt)}`;
  const days = Math.ceil((end - now) / DAY);
  if (days <= 1) return new Date(end).toDateString() === new Date(now).toDateString() ? "Ends today" : "Ends tomorrow";
  return `Ends in ${days} days`;
}

export function daysLeft(endsAt: string, now = Date.now()) {
  const end = Date.parse(endsAt);
  return Number.isFinite(end) ? Math.ceil((end - now) / DAY) : null;
}
