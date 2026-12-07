"use client";

import { Fragment, useRef, type MouseEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import LogoHomeLink from "@/components/navigation/LogoHomeLink";
import { portalForPath } from "@/components/navigation/portalRoutes";
import UserMenu from "@/components/navigation/UserMenu";
import { cn } from "@/lib/utils";
import markOnIndigo from "../../../images/brand/logo-mark-on-indigo.svg";
import markOnOrange from "../../../images/brand/logo-mark-on-orange.svg";
import markOnTeal from "../../../images/brand/logo-mark-on-teal.svg";
import type { AssessmentStage } from "./assessmentDashboard";
import { initials } from "./assessmentTeam";

const marks = { workspace: markOnIndigo, studio: markOnTeal, admin: markOnOrange };

const stageChip: Record<AssessmentStage, string> = {
  answering: "bg-indigo-100 text-indigo-900",
  ready: "bg-emerald-100 text-emerald-900",
  changes: "bg-orange-100 text-orange-900",
  review: "bg-sky-100 text-sky-900",
  results: "bg-emerald-100 text-emerald-900",
};

export type AssessmentPresence = { id: number; name: string; where?: string };

/**
 * The bar over every assessment screen: a way back, the assessment's name and status,
 * its sections, who is working now, help and the account. Below the large breakpoint the
 * sections move to a second row. Module and practice screens pass no sections: their
 * breadcrumb continues to the module instead.
 */
export default function AssessmentTopBar({
  title,
  stage,
  backHref,
  backLabel,
  beforeNavigate,
  tabs,
  tabsLabel,
  crumbs = [],
  titleHref,
  subtitle,
  badge,
  mobileBack,
  presence = [],
  actions,
}: {
  title: string;
  stage?: AssessmentStage;
  backHref: string;
  backLabel: string;
  /** Saves or releases work before leaving; navigation stops when it resolves false. */
  beforeNavigate?: () => Promise<boolean>;
  tabs?: ReactNode;
  tabsLabel?: string;
  /** Links between the way back and the title, such as the assessment on a practice screen. */
  crumbs?: { label: string; href: string }[];
  /** Makes the title a link: it names where the page belongs, not the page itself. */
  titleHref?: string;
  /** Second line under the title on small screens. */
  subtitle?: string;
  /** A short tag after the breadcrumb, such as Reading. */
  badge?: ReactNode;
  /** On small screens, the arrow goes here instead of leaving the assessment. */
  mobileBack?: { href: string; label: string };
  presence?: AssessmentPresence[];
  actions?: ReactNode;
}) {
  const ta = useTranslations("assessment");
  const nav = useTranslations("navigation");
  const pathname = usePathname();
  const stageLabel = stage ? ta(`stage.${stage}`) : null;

  return (
    <header className="sticky top-0 z-30 bg-portal-900 text-white">
      <div className={cn("flex flex-wrap items-center gap-x-2 px-2 lg:h-[60px] lg:flex-nowrap lg:gap-x-4 lg:px-6", !tabs && "h-[60px] flex-nowrap gap-x-1")}>
        {mobileBack ? (
          <GuardedLink href={mobileBack.href} aria-label={mobileBack.label} title={mobileBack.label}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 lg:hidden">
            <ArrowLeft className="size-5" aria-hidden="true" />
          </GuardedLink>
        ) : (
          <GuardedLink href={backHref} beforeNavigate={beforeNavigate} aria-label={backLabel} title={backLabel}
            data-help-tour="assessment-dashboard-leave"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 lg:hidden">
            <ArrowLeft className="size-5" aria-hidden="true" />
          </GuardedLink>
        )}
        <LogoHomeLink beforeNavigateHome={beforeNavigate} className="hidden focus-visible:ring-white/70 focus-visible:ring-offset-portal-900 lg:block">
          <Image src={marks[portalForPath(pathname)]} alt={nav("platformName")} className="size-8" priority />
        </LogoHomeLink>
        <nav aria-label={ta("breadcrumb")} className="hidden min-w-0 lg:block">
          <ol className="flex min-w-0 items-center gap-2 text-sm">
            <li className="shrink-0">
              <GuardedLink href={backHref} beforeNavigate={beforeNavigate} data-help-tour="assessment-dashboard-leave"
                className="rounded text-white/75 hover:text-white hover:underline">
                {backLabel}
              </GuardedLink>
            </li>
            {crumbs.map(crumb => (
              <Fragment key={crumb.href}>
                <li aria-hidden="true" className="text-white/40">/</li>
                <li className="min-w-0 shrink-[2]" title={crumb.label}>
                  <GuardedLink href={crumb.href} className="block truncate rounded text-white/75 hover:text-white hover:underline">{crumb.label}</GuardedLink>
                </li>
              </Fragment>
            ))}
            <li aria-hidden="true" className="text-white/40">/</li>
            {titleHref ? (
              <li title={title} className="min-w-0 max-w-[26rem]">
                <GuardedLink href={titleHref} className="block truncate rounded font-semibold text-white hover:underline">{title}</GuardedLink>
              </li>
            ) : (
              <li aria-current="page" title={title} className="min-w-0 truncate font-semibold">{title}</li>
            )}
          </ol>
        </nav>
        {badge && <span className="hidden lg:contents">{badge}</span>}
        <div className={cn("min-w-0 flex-1 lg:hidden", tabs && "py-3")}>
          <p className="truncate text-[15px] font-semibold">{title}</p>
          {subtitle && <p className="truncate text-xs text-white/70">{subtitle}</p>}
        </div>
        {badge && <span className="contents lg:hidden">{badge}</span>}
        {stageLabel && stage && (
          <span className={cn("hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold sm:inline-flex", stageChip[stage])}>
            {stageLabel}
          </span>
        )}
        {tabs && (
          <>
            <span aria-hidden="true" className="hidden h-6 w-px shrink-0 bg-white/20 lg:block" />
            <div role="tablist" aria-label={tabsLabel}
              className="order-last -mx-2 flex w-[calc(100%+1rem)] overflow-x-auto px-2 lg:order-none lg:mx-0 lg:w-auto lg:shrink-0 lg:px-0">
              {tabs}
            </div>
          </>
        )}
        <span className="hidden flex-1 lg:block" />
        {presence.length > 0 && <PresenceAvatars people={presence} />}
        {actions}
        <UserMenu variant="bar" beforeLogout={beforeNavigate} />
      </div>
    </header>
  );
}

const tabCountTone = {
  neutral: "bg-white/20 text-white",
  warning: "bg-amber-200 text-amber-950",
  error: "bg-red-300 text-red-950",
};

export function AssessmentBarTab({ id, label, count, countLabel, countTone = "neutral", title, active, onSelect }: {
  id: string;
  label: string;
  count?: number;
  /** Read instead of the bare number, such as "3 issues". */
  countLabel?: string;
  countTone?: keyof typeof tabCountTone;
  title?: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`assessment-tab-${id}`}
      aria-controls={`assessment-panel-${id}`}
      aria-selected={active}
      title={title}
      onClick={onSelect}
      className={cn(
        "inline-flex h-11 flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-sm font-semibold transition focus:outline-none focus-visible:bg-white/10 lg:h-[60px] lg:flex-none",
        active ? "text-white shadow-[inset_0_-3px_0_rgb(var(--portal-300))]" : "text-white/75 hover:text-white"
      )}
    >
      {label}
      {count !== undefined && count > 0 && (
        <span aria-label={countLabel} className={cn("inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums", tabCountTone[countTone])}>
          {count}
        </span>
      )}
    </button>
  );
}

/** Tag for the bar when the person can read but not change what is open. */
export function AssessmentReadingBadge({ label, title }: { label: string; title?: string }) {
  return (
    <span title={title} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">
      <Eye className="size-3.5" aria-hidden="true" />{label}
    </span>
  );
}

/** Icon button for the bar, such as the guide. */
export function AssessmentBarButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
      {children}
    </button>
  );
}

function PresenceAvatars({ people }: { people: AssessmentPresence[] }) {
  const ta = useTranslations("assessment");
  const shown = people.slice(0, 3);
  const described = people.map(person => person.where ? ta("presenceWhere", { name: person.name, where: person.where }) : person.name).join(", ");
  const label = ta("presenceLabel", { people: described });
  return (
    <span role="img" aria-label={label} title={label} className="flex shrink-0 items-center -space-x-1.5 px-1">
      {shown.map(person => (
        <span key={person.id} className="relative inline-flex size-[30px] items-center justify-center rounded-full bg-portal-100 text-[11px] font-bold text-portal-950 ring-2 ring-portal-900">
          {initials({ name: person.name, email: "" })}
          <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-portal-900 bg-emerald-400" />
        </span>
      ))}
      {people.length > shown.length && (
        <span className="relative inline-flex size-[30px] items-center justify-center rounded-full bg-white/20 text-[11px] font-bold ring-2 ring-portal-900">
          +{people.length - shown.length}
        </span>
      )}
    </span>
  );
}

function GuardedLink({ href, beforeNavigate, className, children, ...rest }: {
  href: string;
  beforeNavigate?: () => Promise<boolean>;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  title?: string;
  "data-help-tour"?: string;
}) {
  const router = useRouter();
  const navigating = useRef(false);
  const onClick = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (!beforeNavigate || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (navigating.current) return;
    navigating.current = true;
    try {
      if (await beforeNavigate()) router.push(href);
    } finally {
      navigating.current = false;
    }
  };
  return (
    <Link href={href} onClick={onClick} data-navigation-guard={beforeNavigate ? "page" : undefined}
      className={cn("focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70", className)} {...rest}>
      {children}
    </Link>
  );
}
