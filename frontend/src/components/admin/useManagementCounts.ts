"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import apiClient from "@/api/axios";
import type { ImportBatchCount } from "@/api/memberImports";

/** Lightweight totals independent of the directory and import-history pages. */
export default function useManagementCounts() {
  const [importCounts, setImportCounts] = useState<ImportBatchCount[] | null>(null);
  const [organizationCount, setOrganizationCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const request = useRef(0);
  const invalidate = useCallback(() => { request.current++; }, []);
  const refresh = useCallback(async () => {
    const version = ++request.current;
    setLoading(true);
    const [imports, organizations] = await Promise.allSettled([
      apiClient.get<ImportBatchCount[]>("/api/v1/admin/member-imports/counts"),
      apiClient.get<{ total: number }>("/api/v1/admin/organizations/count"),
    ]);
    if (version !== request.current) return;
    setImportCounts(imports.status === "fulfilled" ? imports.value.data : null);
    setOrganizationCount(organizations.status === "fulfilled" ? organizations.value.data.total : null);
    setLoading(false);
  }, []);
  useEffect(() => { void refresh(); return invalidate; }, [refresh, invalidate]);
  return { importCounts, organizationCount, loading, refresh, setOrganizationCount };
}
