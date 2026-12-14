"use client";

import { useTranslations } from "next-intl";

/** An empty, tidy tray: nothing waiting. */
function EmptyTray() {
  return (
    <svg aria-hidden="true" width="132" height="92" viewBox="0 0 132 92" fill="none" className="mx-auto block">
      <rect x="30" y="8" width="72" height="50" rx="7" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.5" />
      <rect x="42" y="20" width="30" height="5" rx="2.5" fill="#e2e8f0" />
      <rect x="42" y="32" width="48" height="5" rx="2.5" fill="#e2e8f0" />
      <path d="M12 50h28l6 10h40l6-10h28v24a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="104" cy="22" r="11" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
      <path d="m99 22 3.5 3.5L109 19" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Home with no work: a muted box rather than a call to action. With invitations waiting, it points to them. */
export default function HomeQuiet({ invitations }: { invitations: number }) {
  const t = useTranslations("dashboard.home");
  return (
    <section aria-labelledby="home-quiet-title" className="rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-100 px-6 pb-[52px] pt-12 text-center">
      <EmptyTray />
      <h2 id="home-quiet-title" className="mt-[18px] text-[17px] font-semibold text-slate-600">{t(invitations ? "noProgressTitle" : "nothingTitle")}</h2>
      <p className="mx-auto mt-1.5 max-w-[440px] text-sm leading-normal text-slate-500">{invitations ? t("noProgressText", { count: invitations }) : t("nothingText")}</p>
    </section>
  );
}
