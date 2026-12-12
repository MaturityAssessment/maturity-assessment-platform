"use client";

import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

/**
 * Breadcrumb for model pages. It lists only the pages above the current one,
 * because the page title already names the current page. On phones it shows
 * just the nearest parent as a back link.
 */
export default function ModelParentBreadcrumb({
  items,
}: {
  items: { label: string; href: string }[];
}) {
  const t = useTranslations();
  return (
    <nav aria-label={t("common.breadcrumb")}>
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] font-medium text-slate-500">
        {items.map((item, index) => {
          const isNearest = index === items.length - 1;
          return (
            <li
              key={item.href}
              className={`${isNearest ? "flex" : "hidden sm:flex"} min-w-0 items-center gap-1.5`}
            >
              {isNearest && (
                <ChevronLeft
                  className="h-4 w-4 shrink-0 text-slate-400 sm:hidden"
                  aria-hidden="true"
                />
              )}
              <Link
                href={item.href}
                className="max-w-[22rem] truncate rounded px-0.5 py-1 transition hover:text-portal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 sm:py-0.5"
              >
                {item.label}
              </Link>
              <ChevronRight
                className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:block"
                aria-hidden="true"
              />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
