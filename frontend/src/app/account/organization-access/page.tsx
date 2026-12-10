"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context";
import { hasOrganizationDataAccess } from "@/lib/accountAccess";

/** Restricted accounts see the access screen in AuthProvider; approval returns to browsing. */
export default function OrganizationAccessPage() {
  const { user, isAuthenticated, isSigningOut } = useAuth();
  const router = useRouter();
  const t = useTranslations("common");
  useEffect(() => {
    if (isAuthenticated === false && !isSigningOut)
      router.replace("/login?returnTo=%2Faccount%2Forganization-access");
    else if (hasOrganizationDataAccess(user)) router.replace("/maturity-models");
  }, [user, isAuthenticated, isSigningOut, router]);
  return <p role="status" className="p-8 text-slate-600">{t("loading")}</p>;
}
