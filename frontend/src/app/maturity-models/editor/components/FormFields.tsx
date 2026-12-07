import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { TEXT_LIMITS } from "@/config/textLimits";
import { codeWithPrefix } from "../model/editorCodes";

export const inputClass =
  "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 shadow-sm outline-none transition focus:border-portal-500 focus:ring-2 focus:ring-portal-100 disabled:bg-slate-50 disabled:text-slate-500";

export const labelClass = "block text-sm font-medium text-slate-800";

/** A white section of an editor step, with a title, an optional line under it and actions on the right. */
export function Card({
  title,
  titleId,
  description,
  actions,
  children,
  className = "",
}: {
  title: ReactNode;
  titleId?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={titleId} className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:px-6 ${className}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-[17px] font-semibold text-slate-900">{title}</h2>
          {description && <p className="mt-1 text-[13px] leading-5 text-slate-600">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

export const secondaryButtonClass =
  "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-within:ring-2 focus-within:ring-portal-400 disabled:cursor-not-allowed disabled:opacity-60";

export function CodeField({
  id,
  value,
  prefix,
  locked,
  onChange,
}: {
  id: string;
  value: string;
  prefix: string;
  locked?: boolean;
  onChange: (value: string) => void;
}) {
  const usesPositionPrefix = value.startsWith(prefix);
  const t = useTranslations("editor");
  return (
    <label className={labelClass} htmlFor={id}>
      {t("publicCode")}
      <div className="mt-1 flex overflow-hidden rounded-md border border-gray-300 bg-white font-mono shadow-sm transition focus-within:border-portal-500 focus-within:ring-2 focus-within:ring-portal-100">
        {usesPositionPrefix && <span
          className="shrink-0 border-r border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500"
          aria-hidden="true"
        >
          {prefix}
        </span>}
        <input
          id={id}
          aria-describedby={`${id}-help`}
          className={`min-w-0 flex-1 border-0 px-3 py-2 text-sm text-gray-950 outline-none focus:ring-0 ${locked ? "bg-gray-100 text-gray-500" : "bg-transparent"}`}
          value={usesPositionPrefix ? value.slice(prefix.length) : value}
          maxLength={TEXT_LIMITS.code - (usesPositionPrefix ? prefix.length : 0)}
          readOnly={locked}
          onChange={(event) => onChange(usesPositionPrefix ? codeWithPrefix(prefix, event.target.value) : event.target.value.slice(0, TEXT_LIMITS.code))}
        />
      </div>
      <span
        id={`${id}-help`}
        className="mt-1 block text-xs font-normal text-gray-500"
      >
        {locked
          ? t("codeLocked")
          : usesPositionPrefix ? t("codePrefixHelp")
          : t("codeFullHelp")}
      </span>
    </label>
  );
}
