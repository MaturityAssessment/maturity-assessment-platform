"use client";

import { useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import logoIcon from "../../../images/brand/logo-mark.svg";
import UserMenu from "./UserMenu";
import LogoHomeLink from "./LogoHomeLink";

interface TopNavbarProps {
  title: React.ReactNode;
  subtitle?: string;
  rightActions?: React.ReactNode;
  backButton?: {
    href: string;
    label?: string;
  };
  showUserMenu?: boolean;
  showNavigationMenu?: boolean;
  sticky?: boolean;
  beforeNavigateHome?: () => Promise<boolean>;
}

export default function TopNavbar({
  title,
  subtitle,
  rightActions,
  backButton,
  showUserMenu = true,
  sticky = false,
  beforeNavigateHome,
}: TopNavbarProps) {
  const t = useTranslations("navigation");
  return (
    <header
      className={`shrink-0 border-b border-slate-200 bg-white ${
        sticky ? "sticky top-0 z-50" : ""
      }`}
    >
      <div className="flex w-full flex-col gap-3 px-4 py-4 sm:px-6 sm:py-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          {backButton && (
            <Link
              href={backButton.href}
              aria-label={backButton.label ?? t("goBack")}
              title={backButton.label ?? t("goBack")}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
          <LogoHomeLink beforeNavigateHome={beforeNavigateHome}>
            <Image src={logoIcon} alt={t("platformName")} className="h-11 w-11 shrink-0 object-contain" priority />
          </LogoHomeLink>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-gray-900 [overflow-wrap:anywhere] sm:text-3xl">{title}</h1>
            {subtitle && <p className="text-gray-600 [overflow-wrap:anywhere]">{subtitle}</p>}
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2 self-end lg:shrink-0 lg:gap-4 lg:self-auto">
          {rightActions}
          {showUserMenu && <UserMenu beforeLogout={beforeNavigateHome} />}
        </div>
      </div>
    </header>
  );
}
