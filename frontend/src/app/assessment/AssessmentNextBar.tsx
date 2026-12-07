"use client";
import { ArrowRight, LayoutDashboard, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export type AssessmentNextAction = {
  label: string;
  onClick: () => void;
  /** Where the action leads, shown beside it on wide screens. */
  hint?: string;
  icon?: "next" | "overview" | "save";
  disabled?: boolean;
};

/** The bar under the module and practice pages: where you are on the left, the one next step on the right. */
export default function AssessmentNextBar({ label, title, detail, action }: {
  label: string;
  title: ReactNode;
  detail?: ReactNode;
  action?: AssessmentNextAction | null;
}) {
  const ta = useTranslations("assessment");
  const Icon = action?.icon === "overview" ? LayoutDashboard : action?.icon === "save" ? Save : ArrowRight;
  return (
    <div role="region" aria-label={ta("workspace.nextStep")}
      className="shrink-0 border-t border-slate-200 bg-white shadow-[0_-4px_16px_rgba(16,24,40,0.06)]">
      <div className="flex items-center gap-3 px-4 pb-3.5 pt-2.5 sm:gap-4 sm:px-6 sm:py-3 lg:px-8">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-portal-700">{label}</p>
          <p className="mt-0.5 truncate text-sm font-bold text-slate-900 sm:text-[15px]">
            {title}
            {detail && <span className="hidden font-normal text-slate-500 sm:inline"> · {detail}</span>}
          </p>
          {detail && <p className="truncate text-xs text-slate-500 sm:hidden">{detail}</p>}
        </div>
        {action && (
          <div className="flex min-w-0 items-center gap-3">
            {action.hint && (
              <span title={action.hint} className="hidden max-w-[22rem] truncate text-[13px] text-slate-500 xl:block">{action.hint}</span>
            )}
            <button type="button" onClick={action.onClick} disabled={action.disabled}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-portal-action px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:text-[15px]">
              {action.label}
              <Icon className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
