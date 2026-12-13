"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronUp, Mail } from "lucide-react";

/** Shared invitation and member-decision banner for the organization tabs. */
export default function DecisionAlert({ id, title, description, showLabel, storageKey, tourTarget, children }: {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  showLabel: string;
  storageKey: string;
  tourTarget?: string;
  children: ReactNode;
}) {
  const t = useTranslations("participation");
  const [expanded, setExpanded] = useState(true);
  useEffect(() => {
    try { setExpanded(window.localStorage.getItem(storageKey) !== "false"); }
    catch { /* The alert remains usable when browser storage is unavailable. */ }
  }, [storageKey]);
  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    try { window.localStorage.setItem(storageKey, String(next)); }
    catch { /* Remembering the choice is optional. */ }
  };

  return <section data-help-tour={tourTarget} aria-labelledby={id} className="rounded-xl border border-amber-300 bg-amber-50">
    <div className="flex items-start gap-3 py-2 pl-3.5 pr-2.5 sm:items-center">
      <span aria-hidden="true" className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 sm:mt-0"><Mail className="h-[18px] w-[18px] text-amber-700" /></span>
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-[15px] font-semibold leading-snug text-amber-900">{title}</h2>
        {description && <p className="text-sm text-amber-800">{description}</p>}
      </div>
      <button type="button" aria-expanded={expanded} aria-controls={`${id}-list`} onClick={toggle}
        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
        {expanded ? t("hide") : <><span className="sm:hidden">{t("show")}</span><span className="hidden sm:inline">{showLabel}</span></>}
        {expanded ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
      </button>
    </div>
    {expanded && <ul id={`${id}-list`} className="divide-y divide-slate-100 overflow-hidden rounded-b-xl border-t border-amber-200 bg-white">{children}</ul>}
  </section>;
}
