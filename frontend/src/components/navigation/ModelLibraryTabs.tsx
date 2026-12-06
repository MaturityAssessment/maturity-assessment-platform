"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useNavigationPortal } from "./PortalProvider";
import { modelLibraryPaths } from "./portalRoutes";

const tabs = [
  { href: "/maturity-models", label: "models" },
  { href: "/domains", label: "domains" },
] as const;

interface ModelLibraryTabsProps {
  current: (typeof tabs)[number]["href"];
}

/** Switches between the two views of the model library: models and their domains. */
export default function ModelLibraryTabs({ current }: ModelLibraryTabsProps) {
  const t = useTranslations("navigation");
  const { portal } = useNavigationPortal();
  const paths = modelLibraryPaths(portal.id);
  return (
    <nav data-help-tour="model-library-tabs" aria-label={t("modelLibrary")} className="mb-8 flex gap-6 border-b border-slate-200">
      {tabs.map((tab) => {
        const active = tab.href === current;
        return (
          <Link
            key={tab.href}
            href={tab.href === "/domains" ? paths.domains : paths.models}
            aria-current={active ? "page" : undefined}
            className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 ${
              active
                ? "border-portal-600 text-portal-700"
                : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
            }`}
          >
            {t(tab.label)}
          </Link>
        );
      })}
    </nav>
  );
}
