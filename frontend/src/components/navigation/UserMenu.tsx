"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { BookOpen, ChevronsUpDown, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context";
import SettingsDialog from "@/components/account/SettingsDialog";
import { accountRoleDetails, accountRoleLabel } from "./sidebarNavigation";

interface UserMenuProps {
  variant?: "top" | "sidebar";
  beforeLogout?: () => boolean | Promise<boolean>;
}

/** Set when a resources page exists; the menu item stays hidden until then. */
const RESOURCES_HREF: string | null = null;

const menuItemClass =
  "flex min-h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm text-slate-900 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-300";

export default function UserMenu({ variant = "top", beforeLogout }: UserMenuProps) {
  const { user, handleLogout } = useAuth();
  const t = useTranslations("navigation");
  const settings = useTranslations("settings");
  const roles = useTranslations("common.roles");
  const [isOpen, setIsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const loggingOut = useRef(false);
  const menuId = useId();
  const displayName = user?.name || user?.email || roles("user");
  const initial = displayName.charAt(0).toUpperCase();
  const isSidebar = variant === "sidebar";

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const logout = async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    setIsOpen(false);
    try {
      if (!beforeLogout || await beforeLogout()) handleLogout();
    } finally {
      loggingOut.current = false;
    }
  };

  const openSettings = () => {
    setIsOpen(false);
    // The Settings item unmounts with the popover. Restore to its stable trigger.
    triggerRef.current?.focus();
    setSettingsOpen(true);
  };

  const closeSettings = () => {
    setSettingsOpen(false);
    // A containing mobile drawer reinstates its focus trap when this dialog closes.
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };

  return (
    <>
      <div className={`relative ${isSidebar ? "w-full" : ""}`} ref={menuRef}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={isSidebar ? undefined : t("openUserMenu")}
          aria-expanded={isOpen}
          aria-controls={menuId}
          onClick={() => setIsOpen((open) => !open)}
          className={
            isSidebar
              ? `flex min-h-[52px] w-full items-center gap-3 rounded-lg px-3 text-left transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
                  isOpen ? "bg-slate-100" : ""
                }`
              : `flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 ${
                  isOpen ? "ring-2 ring-indigo-300 ring-offset-2" : "hover:bg-indigo-700"
                }`
          }
        >
          {isSidebar ? (
            <>
              <span className="flex w-6 shrink-0 justify-center">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-semibold text-white">
                  {initial}
                </span>
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm font-semibold text-slate-900">
                  {displayName}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {accountRoleLabel(user, roles)}
                </span>
              </span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </>
          ) : (
            initial
          )}
        </button>

        {isOpen && (
          <div
            id={menuId}
            className={`absolute z-50 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl ${
              isSidebar ? "bottom-full left-0 mb-2 w-full" : "right-0 mt-2 w-64"
            }`}
          >
            <div className="px-3 pb-2 pt-2.5">
              <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
              {user?.email && user.email !== displayName && (
                <p className="truncate text-xs text-slate-500">{user.email}</p>
              )}
              <div className="mt-2 space-y-0.5 text-xs text-slate-600">
                {accountRoleDetails(user, roles).map((detail, index) => (
                  <p key={index}>{detail}</p>
                ))}
              </div>
            </div>

            <div className="-mx-1.5 my-1.5 h-px bg-slate-200" aria-hidden="true" />
            <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              {t("help")}
            </p>
            <button type="button" onClick={openSettings} aria-haspopup="dialog" className={menuItemClass}>
              <Settings className="h-4 w-4 text-slate-500" aria-hidden="true" />
              {settings("title")}
            </button>
            {RESOURCES_HREF && (
              <Link href={RESOURCES_HREF} onClick={() => setIsOpen(false)} className={menuItemClass}>
                <BookOpen className="h-4 w-4 text-slate-500" aria-hidden="true" />
                {t("resources")}
              </Link>
            )}

            <div className="-mx-1.5 my-1.5 h-px bg-slate-200" aria-hidden="true" />
            <button type="button" onClick={logout} className={menuItemClass}>
              <LogOut className="h-4 w-4 text-slate-500" aria-hidden="true" />
              {t("signOut")}
            </button>
          </div>
        )}
      </div>
      <SettingsDialog isOpen={settingsOpen} onClose={closeSettings} />
    </>
  );
}
