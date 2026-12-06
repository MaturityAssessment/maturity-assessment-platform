"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatRelativeDate } from "../dashboardAssessments";
import type { HomeActivity as Activity } from "../homeWork";
import { Avatar, homeCardClass } from "./HomePrimitives";

const KIND_KEY = { answered: "activityAnswered", joined: "activityJoined", submitted: "activitySubmitted", started: "activityStarted" } as const;

/**
 * What other people did in the person's team work, newest first. Hidden when there is nothing.
 * Leave an assessment out of names to show only the time, as when Home shows one assessment.
 */
export default function HomeActivity({ activity, names }: { activity: Activity[]; names: Record<number, string> }) {
  const t = useTranslations("dashboard.home");
  const tAll = useTranslations();
  const format = useFormatter();
  if (!activity.length) return null;
  const strong = (chunks: ReactNode) => <strong className="font-semibold text-slate-950">{chunks}</strong>;
  return (
    <section data-help-tour="dashboard-activity" aria-labelledby="home-activity-title" className={`${homeCardClass} p-5`}>
      <h2 id="home-activity-title" className="border-b border-slate-200 pb-3 font-semibold text-slate-950">{t("teamActivity")}</h2>
      <ul className="divide-y divide-slate-100">
        {activity.map(entry => {
          const firstName = entry.actorName.trim().split(/\s+/)[0] || entry.actorName;
          const time = formatRelativeDate(entry.occurredAt, tAll, format);
          const assessment = names[entry.assessmentId];
          return (
            <li key={entry.key} className="flex gap-3 py-3 last:pb-0">
              <Avatar id={entry.actorId} name={entry.actorName} size="md" />
              <div className="min-w-0 text-sm">
                <p className="text-slate-700">{t.rich(KIND_KEY[entry.kind], { name: firstName, count: entry.count, module: entry.moduleName ?? "", strong })}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {assessment ? t("activityContext", { time, assessment }) : time}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
