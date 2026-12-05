"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { useFormatter, useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context";
import logo from "../../../images/brand/logo-lockup.svg";
import UserMenu from "./UserMenu";
import LogoHomeLink from "./LogoHomeLink";
import {
  activeNavigationItem,
  isNavigationItemActive,
  navigationGroups,
  type NavigationCounts,
  type NavigationGroup,
} from "./sidebarNavigation";
import { useNavigationCounts } from "./useNavigationCounts";

export default function SideNavbar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const t = useTranslations("navigation");
  const groups = navigationGroups(user, t);
  const counts = useNavigationCounts(user);
  // The phone menu belongs to the page it was opened on, so navigating closes it.
  const [openedOnPath, setOpenedOnPath] = useState<string | null>(null);
  const mobileOpen = openedOnPath === pathname;
  const setMobileOpen = (open: boolean) => setOpenedOnPath(open ? pathname : null);
  const drawerId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const currentLabel = activeNavigationItem(groups, pathname)?.label ?? t("platformName");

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

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 lg:hidden">
        <button
          data-help-tour="dashboard-side-nav"
          type="button"
          aria-label={t("openMenu")}
          aria-expanded={mobileOpen}
          aria-controls={drawerId}
          onClick={() => setMobileOpen(true)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
        >
          <Menu className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden="true" />
        </button>
        <span className="truncate text-base font-semibold text-slate-900">{currentLabel}</span>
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
          <DialogBackdrop
            className="absolute inset-0 bg-slate-900/45"
          />
          <DialogPanel
            className="absolute inset-y-0 left-0 flex w-[19rem] max-w-[85vw] flex-col bg-white px-3 pb-3 pt-3 shadow-xl"
          >
            <SidebarContent
              groups={groups}
              counts={counts}
              pathname={pathname}
              closeButton={
                <button
                  ref={closeButtonRef}
                  type="button"
                  aria-label={t("closeMenu")}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
                >
                  <X className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                </button>
              }
            />
          </DialogPanel>
        </div>
      </Dialog>

      <aside
        data-help-tour="dashboard-side-nav"
        className="hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white px-3 pb-3 pt-5 lg:flex"
      >
        <SidebarContent groups={groups} counts={counts} pathname={pathname} />
      </aside>
    </>
  );
}

interface SidebarContentProps {
  groups: NavigationGroup[];
  counts: NavigationCounts;
  pathname: string;
  closeButton?: React.ReactNode;
}

function SidebarContent({ groups, counts, pathname, closeButton }: SidebarContentProps) {
  const { user } = useAuth();
  const organizationName = user?.organizationName?.trim();
  const t = useTranslations("navigation");
  const format = useFormatter();

  return (
    <>
      <div className="flex items-center gap-2 px-1">
        <LogoHomeLink className="block min-w-0 flex-1 px-1">
          <Image
            src={logo}
            alt={t("platformName")}
            className="h-auto w-44 object-contain"
            priority
          />
        </LogoHomeLink>
        {closeButton}
      </div>

      {/* The organization is context for the menu, not a section of it. */}
      {organizationName && (
        <div className="mt-6 px-3">
          <p
            title={organizationName}
            className="line-clamp-2 break-words text-[13px] font-medium leading-[18px] text-slate-700"
          >
            {organizationName}
          </p>
          <div className="mt-4 border-t border-slate-200" aria-hidden="true" />
        </div>
      )}

      <div
        className={`${organizationName ? "mt-4" : "mt-8"} flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto`}
      >
        {groups.map((group) => (
          <nav key={group.id} aria-label={group.label} className="flex flex-col gap-0.5">
            {group.id !== "workspace" && (
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isNavigationItemActive(item, pathname);
              const count = item.countKey ? counts[item.countKey] ?? 0 : 0;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 lg:min-h-10 ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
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
                        className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-indigo-600 px-1.5 text-xs font-semibold text-white"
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
        ))}
      </div>

      <div className="mt-4 border-t border-slate-200 pt-2.5">
        <UserMenu variant="sidebar" />
      </div>
    </>
  );
}
