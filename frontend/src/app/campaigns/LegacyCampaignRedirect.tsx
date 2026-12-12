"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context";
import { PageLoading } from "@/components";

export default function LegacyCampaignRedirect({ id }: { id?: string }) {
  const { isAuthenticated, user } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (isAuthenticated === null) return;
    const root = user?.role === "CURATOR" || user?.role === "ADMIN" ? "/curator/campaigns" : "/organization/campaigns";
    router.replace(`${root}${id ? `/${id}` : ""}`);
  }, [id, isAuthenticated, router, user?.role]);
  return <PageLoading />;
}
