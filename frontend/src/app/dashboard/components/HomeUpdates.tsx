"use client";

import { useFormatter, useTranslations } from "next-intl";
import { HOME_UPDATE_LIMIT, type HomeUpdate, type HomeUpdateKind } from "../homeWork";

const UPDATE = {
  created: { title: "updateCreated", dot: "bg-slate-400" },
  campaignAccepted: { title: "updateCampaignAccepted", dot: "bg-indigo-500" },
  joined: { title: "updateJoined", dot: "bg-indigo-500" },
  assigned: { title: "updateAssigned", dot: "bg-indigo-500" },
  submitted: { title: "updateSubmitted", dot: "bg-slate-400" },
  resubmitted: { title: "updateResubmitted", dot: "bg-slate-400" },
  changes: { title: "updateChanges", dot: "bg-amber-500" },
  results: { title: "updateResults", dot: "bg-emerald-500" },
} as const satisfies Record<HomeUpdateKind, { title: string; dot: string }>;

/**
 * Status changes across the person's work as discreet log rows: when, a coloured dot, what happened and one
 * detail. Give names to prefix each detail with its assessment, as when Home lists several.
 */
export default function HomeUpdates({ updates, names, userId }: { updates: HomeUpdate[]; names?: Record<number, string>; userId?: number }) {
  const t = useTranslations("dashboard.home");
  const format = useFormatter();
  if (!updates.length) return null;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const person = (actor: HomeUpdate["actors"][number]) => actor.id === userId ? t("you") : actor.name;

  return (
    <section data-help-tour="dashboard-activity" aria-labelledby="home-updates-title" className="rounded-xl border border-slate-200 bg-white px-[18px] pb-2 pt-4">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h2 id="home-updates-title" className="text-[15px] font-semibold text-slate-950">{t("updatesTitle")}</h2>
        <span className="text-xs text-slate-500">{t("updatesLimit", { count: HOME_UPDATE_LIMIT })}</span>
      </div>
      <div aria-hidden="true" className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-[30px] pb-1.5 text-xs font-semibold text-slate-500">
        <span>{t("whenColumn")}</span><span>{t("updateColumn")}</span>
      </div>
      <ol>
        {updates.slice(0, HOME_UPDATE_LIMIT).map(update => {
          const at = new Date(update.occurredAt);
          const who = update.actors.length ? format.list(update.actors.map(person), { type: "conjunction" }) : "";
          const what = update.kind === "assigned" && update.modules.length
            ? update.modules.length === 1 ? update.modules[0] : t("modulesCount", { count: update.modules.length })
            : "";
          const detail = [names?.[update.assessmentId], what, who].filter(Boolean).join(" · ");
          return (
            <li key={update.key} className="grid grid-cols-[3.25rem_10px_minmax(0,1fr)] gap-x-2.5 border-t border-slate-100 py-2.5">
              <time dateTime={update.occurredAt} className="font-mono text-[11.5px] leading-[1.45] text-slate-500">
                {format.dateTime(at, { timeZone, day: "numeric", month: "short" })}<br />{format.dateTime(at, { timeZone, hour: "2-digit", minute: "2-digit" })}
              </time>
              <span aria-hidden="true" className={`mt-1.5 h-[7px] w-[7px] rounded-full ${UPDATE[update.kind].dot}`} />
              <div className="min-w-0 text-[13.5px] leading-snug">
                <p className="font-semibold text-slate-900">{t(UPDATE[update.kind].title)}</p>
                {detail && <p className="mt-px break-words text-slate-500">{detail}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
