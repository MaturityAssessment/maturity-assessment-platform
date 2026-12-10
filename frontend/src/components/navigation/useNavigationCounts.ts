"use client";

import { useEffect, useState } from "react";
import apiClient from "@/api/axios";
import type { UserDTO } from "@/api/types";
import { hasOrganizationDataAccess } from "@/lib/accountAccess";
import type { NavigationCounts } from "./sidebarNavigation";

type NavigationUser = UserDTO | null | undefined;
type CountsSnapshot = { userId: number; role: UserDTO["role"]; counts: NavigationCounts };

// Keep counts through page changes, without reusing another account's snapshot.
let lastCounts: CountsSnapshot | null = null;

/** Counts of work waiting for reviewers and platform administrators. */
export function useNavigationCounts(user: NavigationUser): NavigationCounts {
  const role = user?.role;
  const userId = user?.id;
  const canReview = hasOrganizationDataAccess(user) && (role === "CURATOR" || role === "ADMIN");
  const [snapshot, setSnapshot] = useState<CountsSnapshot | null>(lastCounts);

  useEffect(() => {
    if (!role || userId === undefined || !canReview) { lastCounts = null; return; }
    let cancelled = false;
    let requestId = 0;

    const refresh = async () => {
      if (cancelled) return;
      const currentRequest = ++requestId;
      const [pending, users] = await Promise.allSettled([
        apiClient.get<unknown[]>("/api/v1/assessments/pending"),
        role === "ADMIN"
          ? apiClient.get<UserDTO[]>("/api/v1/admin/users")
          : Promise.resolve(null),
      ]);
      if (cancelled || currentRequest !== requestId) return;

      const counts: NavigationCounts = {};
      if (pending.status === "fulfilled") counts.pendingEvaluations = pending.value.data.length;
      if (users.status === "fulfilled" && users.value) {
        counts.pendingUsers = users.value.data.filter((candidate) => candidate.approvalStatus === "PENDING").length;
      }
      lastCounts = { userId, role, counts };
      setSnapshot(lastCounts);
    };

    // Observe successful queue changes, including approvals, rejections and deletions.
    const interceptor = apiClient.interceptors.response.use((response) => {
      if (
        ["post", "put", "patch", "delete"].includes(response.config.method?.toLowerCase() ?? "") &&
        /\/api\/v1\/(admin\/users|assessments)(?:\/|$)/.test(response.config.url ?? "")
      ) void refresh();
      return response;
    });
    window.addEventListener("focus", refresh);
    void refresh();

    return () => {
      cancelled = true;
      apiClient.interceptors.response.eject(interceptor);
      window.removeEventListener("focus", refresh);
    };
  }, [role, userId, canReview]);

  return canReview && snapshot?.userId === userId && snapshot?.role === role ? snapshot.counts : {};
}
