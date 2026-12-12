"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, RefreshCw, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import type { OrganizationDirectoryEntry } from "@/api/organizations";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";

export default function OrganizationDirectory({ onCountChanged }: { onCountChanged?: (count: number) => void }) {
  const t = useTranslations("userManagement"), common = useTranslations("common"), errors = useTranslations("errors");
  const [organizations, setOrganizations] = useState<OrganizationDirectoryEntry[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const request = useRef(0);
  const invalidate = useCallback(() => { request.current++; }, []);
  const load = useCallback(async () => {
    const version = ++request.current;
    setLoading(true); setError(null);
    try {
      const { data } = await apiClient.get<OrganizationDirectoryEntry[]>("/api/v1/admin/organizations");
      if (version === request.current) { setOrganizations(data); onCountChanged?.(data.length); }
    } catch (failure) {
      if (version === request.current) setError(requestErrorKey(failure, "organizationDirectoryLoad"));
    } finally { if (version === request.current) setLoading(false); }
  }, [onCountChanged]);
  useEffect(() => { void load(); return invalidate; }, [load, invalidate]);
  const visible = organizations.filter(organization => organization.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));

  return <DashboardPanel title={t("organizations")} description={t("organizationsHelp")}
    action={<button type="button" disabled={loading} onClick={() => void load()}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:opacity-50">
      <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />{t("refreshOrganizations")}
    </button>}>
    <label className="relative mb-4 block"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" aria-hidden="true" />
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={t("searchOrganizations")} placeholder={t("searchOrganizations")}
        className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-portal-300" />
    </label>
    {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <p>{errors(error)}</p><button type="button" disabled={loading} onClick={() => void load()} className="rounded font-semibold underline focus:outline-none focus:ring-2 focus:ring-red-300 disabled:opacity-50">{common("actions.retry")}</button>
    </div>}
    {loading && <p role="status" className="mb-4 text-sm text-slate-500">{common("loading")}</p>}
    {(!loading || organizations.length > 0) && !error && <p aria-live="polite" className="mb-3 text-xs text-slate-500">{t("showingOrganizations", { visible: visible.length, total: organizations.length })}</p>}
    {visible.length > 0 ? <table className="w-full table-fixed text-left text-sm">
      <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="pb-3 pr-4">{t("organizationName")}</th><th scope="col" className="w-24 pb-3 text-right">{t("organizationStatus")}</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{visible.map(organization => <tr key={organization.id}>
        <td className="py-4 pr-4"><div className="flex items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-portal-50 text-portal-action"><Building2 className="size-4" aria-hidden="true" /></span>
          <span className="min-w-0 break-words font-semibold text-slate-900">{organization.name}</span></div></td>
        <td className="py-4 text-right"><Badge color={organization.closed ? "slate" : "emerald"}>{t(organization.closed ? "organizationClosed" : "organizationOpen")}</Badge></td>
      </tr>)}</tbody>
    </table> : !loading && !error && <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">{t(query.trim() ? "noMatchingOrganizations" : "noOrganizations")}</p>}
  </DashboardPanel>;
}
