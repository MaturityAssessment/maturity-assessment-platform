"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context";
import { PageLoading } from "@/components";
import { campaignHref } from "@/app/organization/campaigns/campaignParticipation";

export default function LegacyCampaignRedirect({ id }: { id?: string }) {
  const { isAuthenticated, user, isSigningOut } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (isAuthenticated === null || isSigningOut) return;
    const curator = user?.role === "CURATOR" || user?.role === "ADMIN";
    router.replace(curator ? `/curator/campaigns${id ? `/${id}` : ""}` : id ? campaignHref(Number(id)) : "/organization/campaigns");
  }, [id, isAuthenticated, isSigningOut, router, user?.role]);
  return <PageLoading />;
}
