"use client";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

export default function AdminBreadcrumb({ current }: { current: string }) {
  const t = useTranslations();
  return (
    <nav
      aria-label={t("common.breadcrumb")}
      className="mb-4 flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-500"
    >
      <Link
        href="/admin"
        className="rounded px-1 py-0.5 transition hover:bg-portal-50 hover:text-portal-700 focus:outline-none focus:ring-2 focus:ring-portal-300"
      >
        {t("admin.title")}
      </Link>
      <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate text-portal-action" aria-current="page">
        {current}
      </span>
    </nav>
  );
}
