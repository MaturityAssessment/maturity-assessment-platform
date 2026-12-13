"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context";
import { PageLoading } from "@/components/feedback/PageLoading";

export default function CuratorLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated, user, isSigningOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const allowed = user?.role === "CURATOR" || user?.role === "ADMIN";

  useEffect(() => {
    if (isSigningOut) return;
    if (isAuthenticated === false) {
      router.replace(`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    } else if (isAuthenticated && user && !allowed) {
      const workspacePath = pathname.replace(/^\/curator/, "");
      const readable = /^\/(?:maturity-models(?:\/\d+(?:\/versions\/\d+)?)?|domains)$/.test(workspacePath);
      router.replace(readable ? workspacePath + window.location.search : "/dashboard");
    }
  }, [allowed, isAuthenticated, isSigningOut, pathname, router, user]);

  return allowed && isAuthenticated ? children : <PageLoading />;
}
