"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { useFormatter, useTranslations } from "next-intl";
import { Compass, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context";
import logo from "../../../images/brand/logo-lockup-on-indigo.svg";
import markOnIndigo from "../../../images/brand/logo-mark-on-indigo.svg";
import markOnTeal from "../../../images/brand/logo-mark-on-teal.svg";
import markOnOrange from "../../../images/brand/logo-mark-on-orange.svg";
import UserMenu from "./UserMenu";
import { PLATFORM_TOUR_EVENT, PLATFORM_TOUR_BEFORE_NAVIGATE_EVENT, platformTourPath, platformTourHref } from "../guided-tour/platformTour";
import LogoHomeLink from "./LogoHomeLink";
import {
  activeNavigationItem,
  currentPortal,
  isNavigationItemActive,
  navigationPortals,
  portalCount,
  type NavigationCounts,
  type NavigationPortal,
  type PortalId,
} from "./sidebarNavigation";
import { portalThemes, type PortalTheme } from "./portalThemes";
import { useNavigationCounts } from "./useNavigationCounts";

const railMarks = { workspace: markOnIndigo, studio: markOnTeal, admin: markOnOrange };

// Models and domains belong to two portals: keep the one the person was in across page changes.
let previousPortal: PortalId | null = null;

export default function SideNavbar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const t = useTranslations("navigation");
  const portals = navigationPortals(user, t);
  // People with one portal get the Workspace sidebar alone, without the rail.
  const withRail = portals.length > 1;
  const portal = currentPortal(portals, pathname, previousPortal);
  const theme = portalThemes[portal.id];
  const counts = useNavigationCounts(user);
  // The phone menu belongs to the page it was opened on, so navigating closes it.
  const [openedOnPath, setOpenedOnPath] = useState<string | null>(null);
  const mobileOpen = openedOnPath === pathname;
  const setMobileOpen = (open: boolean) => setOpenedOnPath(open ? pathname : null);
  const drawerId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const currentLabel = activeNavigationItem(portal, pathname)?.label
    ?? (withRail ? portal.name : t("platformName"));
  const router = useRouter();
  // Menu pages replay their own tour; detail views open their section's introduction.
  const startTour = portal.id === "workspace" ? () => {
    const staysOnPage = pathname === platformTourPath(pathname);
    if (!staysOnPage && !window.dispatchEvent(new Event(PLATFORM_TOUR_BEFORE_NAVIGATE_EVENT, { cancelable: true }))) return;
    setMobileOpen(false);
    if (staysOnPage) window.dispatchEvent(new Event(PLATFORM_TOUR_EVENT));
    else router.push(platformTourHref(pathname));
  } : undefined;

  useEffect(() => {
    previousPortal = portal.id;
  }, [portal.id]);

  useEffect(() => {
    if (openedOnPath !== null && openedOnPath !== pathname) setOpenedOnPath(null);
  }, [openedOnPath, pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setOpenedOnPath(null); };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [mobileOpen]);

  const closeButton = (
    <button
      ref={closeButtonRef}
      type="button"
      aria-label={t("closeMenu")}
      onClick={() => setMobileOpen(false)}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 ${theme.focus} ${theme.iconButton}`}
    >
      <X className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
    </button>
  );

  return (
    <>
      <div className={`sticky top-0 z-30 flex h-14 shrink-0 items-center gap-1 border-b px-2 lg:hidden ${theme.bar}`}>
        <button
          data-help-tour="dashboard-side-nav"
          type="button"
          aria-label={t("openMenu")}
          aria-expanded={mobileOpen}
          aria-controls={drawerId}
          onClick={() => setMobileOpen(true)}
          className={`inline-flex h-11 w-11 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 ${theme.focus} ${theme.barButton}`}
        >
          <Menu className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden="true" />
        </button>
        <span className="min-w-0 flex-1 truncate text-base font-semibold">{currentLabel}</span>
        {withRail && (
          <span className={`mr-1.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${theme.barChip}`}>
            {portal.shortName}
          </span>
        )}
        {startTour && (
          <button
            data-help-tour="guided-tour-launcher"
            type="button"
            aria-label={t("guidedTour")}
            title={t("guidedTour")}
            onClick={startTour}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 ${theme.focus} ${theme.barButton}`}
          >
            <Compass className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
      </div>

      <Dialog
        id={drawerId}
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        initialFocus={closeButtonRef}
        aria-label={t("main")}
        className="fixed inset-0 z-50"
      >
        <div className="fixed inset-0 lg:hidden">
          <DialogBackdrop className="absolute inset-0 bg-slate-900/45" />
          {withRail ? (
            <DialogPanel className="absolute inset-y-0 left-0 flex w-[19.875rem] max-w-[85vw] shadow-xl">
              <PortalRail portals={portals} current={portal} counts={counts} compact />
              <div className={`flex min-w-0 flex-1 flex-col overflow-y-auto px-2.5 pb-3 pt-3 ${theme.panel}`}>
                <SidebarContent portal={portal} withRail counts={counts} pathname={pathname} closeButton={closeButton} onStartTour={startTour} />
              </div>
            </DialogPanel>
          ) : (
            <DialogPanel className={`absolute inset-y-0 left-0 flex w-[19rem] max-w-[85vw] flex-col px-3 pb-3 pt-3 shadow-xl ${theme.panel}`}>
              <SidebarContent portal={portal} withRail={false} counts={counts} pathname={pathname} closeButton={closeButton} onStartTour={startTour} />
            </DialogPanel>
          )}
        </div>
      </Dialog>

      {withRail ? (
        <aside data-help-tour="dashboard-side-nav" className="hidden h-screen w-[19.5rem] shrink-0 lg:flex">
          <PortalRail portals={portals} current={portal} counts={counts} />
          <div className={`flex w-60 shrink-0 flex-col border-r px-3 pb-3 pt-[22px] ${theme.panel}`}>
            <SidebarContent portal={portal} withRail counts={counts} pathname={pathname} onStartTour={startTour} />
          </div>
        </aside>
      ) : (
        <aside
          data-help-tour="dashboard-side-nav"
          className={`hidden h-screen w-64 shrink-0 flex-col border-r px-3 pb-3 pt-5 lg:flex ${theme.panel}`}
        >
          <SidebarContent portal={portal} withRail={false} counts={counts} pathname={pathname} onStartTour={startTour} />
        </aside>
      )}
    </>
  );
}

interface PortalRailProps {
  portals: NavigationPortal[];
  current: NavigationPortal;
  counts: NavigationCounts;
  /** Narrower rail for the phone drawer. */
  compact?: boolean;
}

/** Switches between portals; its colour is the current portal's. */
function PortalRail({ portals, current, counts, compact = false }: PortalRailProps) {
  const t = useTranslations("navigation");
  const format = useFormatter();
  const theme = portalThemes[current.id];

  return (
    <nav
      aria-label={t("portals")}
      className={`flex shrink-0 flex-col items-center gap-1.5 overflow-y-auto px-1 py-4 ${compact ? "w-16" : "w-[72px]"} ${theme.rail}`}
    >
      <LogoHomeLink>
        <Image src={railMarks[current.id]} alt={t("platformName")} className="h-10 w-10" priority />
      </LogoHomeLink>
      <div className="my-2 w-8 border-t border-white/20" aria-hidden="true" />
      {portals.map((portal) => {
        const Icon = portal.icon;
        const isCurrent = portal.id === current.id;
        const count = isCurrent ? 0 : portalCount(portal, counts);
        return (
          <Link
            key={portal.id}
            href={portal.href}
            aria-current={isCurrent ? "true" : undefined}
            aria-label={count > 0 ? `${portal.name}${t("waiting", { count })}` : portal.name}
            title={portal.name}
            className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-[10px] px-0.5 text-center text-[11px] font-semibold leading-tight tracking-[-0.01em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
              compact ? "w-[58px]" : "w-16"
            } ${isCurrent ? portalThemes[portal.id].railCurrent : "text-white/80 hover:bg-white/10 hover:text-white"}`}
          >
            <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            <span className="whitespace-nowrap">{portal.shortName}</span>
            {count > 0 && (
              <span
                aria-hidden="true"
                className={`absolute right-1 top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold ${portalThemes[portal.id].railBadge}`}
              >
                {format.number(count)}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

interface SidebarContentProps {
  portal: NavigationPortal;
  withRail: boolean;
  counts: NavigationCounts;
  pathname: string;
  closeButton?: ReactNode;
  /** Shown as "Guided tour" at the foot of the menu when set. */
  onStartTour?: () => void;
}

function SidebarContent({ portal, withRail, counts, pathname, closeButton, onStartTour }: SidebarContentProps) {
  const t = useTranslations("navigation");
  const format = useFormatter();
  const theme: PortalTheme = portalThemes[portal.id];

  return (
    <>
      {withRail ? (
        <>
          <div className="flex min-h-11 items-center gap-1 pl-3">
            <div className="min-w-0 flex-1">
              <p className={`truncate text-[17px] font-bold leading-snug ${theme.heading}`}>{portal.name}</p>
              {portal.description && (
                <p title={portal.description} className={`mt-0.5 truncate text-[12.5px] ${theme.muted}`}>
                  {portal.description}
                </p>
              )}
            </div>
            {closeButton}
          </div>
          <div className={`mx-3 mt-3.5 border-t ${theme.divider}`} aria-hidden="true" />
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 px-1">
            <LogoHomeLink className="block min-w-0 flex-1 px-1">
              <Image src={logo} alt={t("platformName")} className="h-auto w-44 object-contain" priority />
            </LogoHomeLink>
            {closeButton}
          </div>

          {/* The organization is context for the menu, not a section of it. */}
          {portal.description && (
            <div className="mt-6 px-3">
              <p
                title={portal.description}
                className={`line-clamp-2 break-words text-[13px] font-medium leading-[18px] ${theme.orgName}`}
              >
                {portal.description}
              </p>
              <div className={`mt-4 border-t ${theme.divider}`} aria-hidden="true" />
            </div>
          )}
        </>
      )}

      <nav
        aria-label={portal.name}
        className={`${withRail ? "mt-3" : portal.description ? "mt-4" : "mt-8"} flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto`}
      >
        {portal.items.map((item) => {
          const Icon = item.icon;
          const active = isNavigationItemActive(item, pathname);
          const count = item.countKey ? counts[item.countKey] ?? 0 : 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 lg:min-h-10 ${theme.focus} ${
                active ? theme.itemActive : theme.item
              }`}
            >
              <span className="flex w-6 shrink-0 justify-center">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {count > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-xs font-semibold ${theme.badge}`}
                  >
                    {format.number(count)}
                  </span>
                  <span className="sr-only">{t("waiting", { count })}</span>
                </>
              )}
            </Link>
          );
        })}
      </nav>

      {onStartTour && (
        <button
          data-help-tour="guided-tour-launcher"
          type="button"
          onClick={onStartTour}
          className={`mt-2 flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 lg:min-h-10 ${theme.focus} ${theme.item}`}
        >
          <span className="flex w-6 shrink-0 justify-center">
            <Compass className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 truncate">{t("guidedTour")}</span>
        </button>
      )}

      <div className={`${onStartTour ? "mt-2" : "mt-4"} border-t pt-2.5 ${theme.divider}`}>
        <UserMenu variant="sidebar" appearance={theme.user} />
      </div>
    </>
  );
}
