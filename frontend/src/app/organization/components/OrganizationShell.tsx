"use client";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SideNavbar } from "@/components";
import { useAuth } from "@/context/AuthContext";
import { formatShortDate, ORGANIZATION_TABS, visibleTabs, type OrganizationTab, type StatusLabel } from "../organizationView";

export const headerButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-portal-200 hover:bg-portal-50 hover:text-portal-700 focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:cursor-not-allowed disabled:opacity-50";
export const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-portal-action px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus:ring-2 focus:ring-portal-300 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

/** Page frame shared by the organization tabs: side menu, Dashboard-style header and section tabs. */
export default function OrganizationShell({ tab, subtitle, actions, waitingCount = 0, children }: {
  tab: OrganizationTab; subtitle: string; actions?: ReactNode; waitingCount?: number; children: ReactNode;
}) {
  const t = useTranslations("organization");
  const format = useFormatter();
  const { user, isAuthenticated, isSigningOut } = useAuth();
  const router = useRouter();
  const sections = useRef<HTMLElement>(null);
  const administrator = user?.organizationAdministrator === true;
  const current = ORGANIZATION_TABS.find(item => item.id === tab);
  const blocked = Boolean(user && current?.adminOnly && !administrator);

  useEffect(() => {
    if (isAuthenticated === false && !isSigningOut) router.replace(`/login?returnTo=${encodeURIComponent(current?.href ?? "/organization")}`);
  }, [isAuthenticated, isSigningOut, router, current?.href]);
  useEffect(() => { if (blocked && !isSigningOut) router.replace("/organization"); }, [blocked, isSigningOut, router]);
  useEffect(() => {
    sections.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);

  const tabs = visibleTabs(administrator);
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row [&>aside]:sticky [&>aside]:top-0">
      <SideNavbar />
      <main className="relative min-w-0 flex-1">
        <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <header data-help-tour="organization-overview" className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-indigo-600">{t("title")}</p>
              <h1 className="break-words text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{user?.organizationName || t("title")}</h1>
              <p className="mt-2 text-sm text-slate-600 sm:text-base">{subtitle}</p>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </header>
          {tabs.length > 1 && (
            <nav ref={sections} aria-label={t("sections")} className="mt-7 flex gap-7 overflow-x-auto overflow-y-hidden border-b border-slate-200">
              {tabs.map(item => {
                const active = item.id === tab;
                return (
                  <Link key={item.id} href={item.href} aria-current={active ? "page" : undefined}
                    className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-0.5 pb-3 text-[15px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${active ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
                    {t(item.id)}
                    {item.id === "people" && waitingCount > 0 && (
                      <span className="inline-flex min-w-5 justify-center rounded-full bg-amber-100 px-1.5 py-px text-xs font-semibold text-amber-800" aria-label={t("waitingCount", { count: waitingCount })}>{format.number(waitingCount)}</span>
                    )}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="mt-6">{blocked ? null : children}</div>
        </div>
      </main>
    </div>
  );
}

export function Notice({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return tone === "error"
    ? <p role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{children}</p>
    : <p role="status" className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{children}</p>;
}

export function Avatar({ text, tone = "indigo", size = "md", dashed = false }: { text: string; tone?: "indigo" | "amber" | "slate" | "cyan"; size?: "sm" | "md" | "lg"; dashed?: boolean }) {
  const tones = { indigo: "bg-indigo-100 text-indigo-800", amber: "bg-amber-100 text-amber-800", slate: "bg-slate-100 text-slate-600", cyan: "bg-cyan-50 text-cyan-800" };
  const sizes = { sm: "h-8 w-8 text-xs", md: "h-9 w-9 text-xs", lg: "h-12 w-12 text-sm" };
  return <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${sizes[size]} ${dashed ? "border-[1.5px] border-dashed border-slate-400 bg-white text-slate-500" : tones[tone]}`}>{text}</span>;
}

export function StatusPill({ messageKey, tone, expiresAt }: StatusLabel) {
  const t = useTranslations("organization");
  const format = useFormatter();
  const label = t(messageKey, expiresAt ? { date: formatShortDate(expiresAt, format) } : undefined);
  const tones = {
    amber: ["bg-amber-50 text-amber-800", "bg-amber-500"], green: ["bg-emerald-50 text-emerald-800", "bg-emerald-600"],
    slate: ["bg-slate-100 text-slate-700", "bg-slate-400"], blue: ["bg-blue-50 text-blue-800", "bg-blue-600"], red: ["bg-red-50 text-red-800", "bg-red-600"],
  }[tone];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[0]}`}><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${tones[1]}`} />{label}</span>;
}
