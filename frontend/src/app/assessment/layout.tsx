"use client";
import { useTranslations } from "next-intl";

import { useAuth } from "@/context/AuthContext";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import AssessmentFlow from "./AssessmentFlow";

export default function AssessmentLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const ta = useTranslations("assessment");
  const pathname = usePathname();

  if (
    pathname === "/assessment/setup" ||
    pathname.startsWith("/assessment/setup/")
  ) {
    return children;
  }

  return <Suspense fallback={<p className="p-8">{ta("loadingAssessment")}</p>}><AssessmentSession /></Suspense>;
}

function AssessmentSession() {
  const ta = useTranslations("assessment");
  const search = useSearchParams();
  const { isAuthenticated, isSigningOut } = useAuth();
  const router = useRouter();
  const campaignId = search.get("campaignId");
  const pathname = usePathname();
  const legacyEvaluation = !pathname.startsWith("/curator/") && search.get("mode") === "evaluation";
  useEffect(() => {
    if (legacyEvaluation && isAuthenticated && !isSigningOut) router.replace(`/curator${pathname}?${search.toString()}${window.location.hash}`);
  }, [legacyEvaluation, isAuthenticated, isSigningOut, pathname, router, search]);
  useEffect(() => {
    if (isAuthenticated === false && !isSigningOut) {
      router.replace(`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [campaignId, isAuthenticated, isSigningOut, router]);
  if (legacyEvaluation) return <p className="p-8">{ta("loadingAssessment")}</p>;
  if (search.has("campaignToken")) return <p className="p-8">{ta("invalidInvitation")}</p>;
  if (!isAuthenticated) return <p className="p-8">{ta("signInAssessment")}</p>;
  return <AssessmentFlow key={search.get("draftId") ? `assessment-${search.get("draftId")}` : `campaign-${campaignId || "none"}`} />;
}
