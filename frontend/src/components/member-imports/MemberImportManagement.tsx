"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import type { ImportBatch, ImportBatchCount } from "@/api/memberImports";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { countImportBatches, importCounts, importMatches } from "@/lib/memberImports";
import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import MemberImports from "./MemberImports";
import { secondaryButton } from "./ImportParts";
import { Badge } from "@/components/ui/badge";

const filters = ["ALL", "DRAFT", "SUBMITTED", "APPLIED", "REJECTED", "CANCELLED"] as const;
const sources = ["ALL", "PLATFORM_ADMIN", "ORGANIZATION_ADMIN"] as const;
const select = "h-10 w-full rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-portal-300";

/** Platform batch history and decisions; individual registrations live in Account onboarding. */
export default function MemberImportManagement({ refreshVersion, onApplied, onResetPassword, counts: batchCounts, countsLoading, onRefreshCounts }: {
  refreshVersion: number; onApplied: (batch: ImportBatch) => void; onResetPassword: (accountId: number) => void;
  counts: ImportBatchCount[] | null; countsLoading: boolean; onRefreshCounts: () => Promise<void>;
}) {
  const t = useTranslations("memberImports"), u = useTranslations("userManagement"), common = useTranslations("common"), errors = useTranslations("errors"), format = useFormatter();
  const [status, setStatus] = useState<(typeof filters)[number]>("ALL");
  const [origin, setOrigin] = useState<(typeof sources)[number]>("ALL");
  const [query, setQuery] = useState("");
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [selected, setSelected] = useState<ImportBatch | null>(null);
  const [loading, setLoading] = useState(true), [opening, setOpening] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const request = useRef(0);
  const loaded = useRef(0);
  const invalidate = useCallback(() => { request.current++; }, []);
  const load = useCallback(async (append = false) => {
    const version = ++request.current;
    setLoading(true); setError(null);
    if (!append) void onRefreshCounts();
    try {
      const { data } = await apiClient.get<ImportBatch[]>("/api/v1/admin/member-imports", { params: { ...(status === "ALL" ? {} : { status }), ...(origin === "ALL" ? {} : { origin }), offset: append ? loaded.current : 0 } });
      if (version === request.current) {
        loaded.current = (append ? loaded.current : 0) + data.length;
        setHasMore(data.length === 100);
        setBatches(current => append ? [...new Map([...current, ...data].map(batch => [batch.id, batch])).values()] : data);
      }
    } catch (failure) {
      if (version === request.current) setError(requestErrorKey(failure, "importHistoryLoad"));
    } finally { if (version === request.current) setLoading(false); }
  }, [status, origin, onRefreshCounts]);
  useEffect(() => { void load(); return invalidate; }, [load, refreshVersion, invalidate]);
  const open = async (batch: ImportBatch) => {
    setOpening(true); setError(null);
    try {
      const { data } = await apiClient.get<ImportBatch>(`/api/v1/member-imports/${batch.id}`);
      setSelected(data);
    } catch (failure) { setError(requestErrorKey(failure)); }
    finally { setOpening(false); }
  };
  // Retain results during a failed reload, but never mix one status filter's data into another.
  const visible = batches.filter(batch => (status === "ALL" || batch.status === status) && (origin === "ALL" || batch.origin === origin) && importMatches(batch, query.trim().toLocaleLowerCase()));
  const optionLabel = (label: string, count: number | null) => `${label} (${count === null ? "—" : format.number(count)})`;
  const timestamp = (value: string | null) => value ? <time dateTime={value} className="whitespace-nowrap tabular-nums">{format.dateTime(new Date(value), {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  })}</time> : <span aria-label={u("notProcessed")}>—</span>;
  return <>
    <DashboardPanel title={u("imports")} description={u("importsHelp")}
      action={<button type="button" disabled={loading} onClick={() => void load()} className={secondaryButton}><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />{u("refreshLists")}</button>}>
      <div className="mb-4 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(240px,1fr)_230px_190px]">
      <label className="relative block sm:col-span-2 xl:col-span-1"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={u("searchImports")} placeholder={u("searchImports")}
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-portal-300" />
      </label>
      <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">{u("importStatus")}</span>
        <select value={status} onChange={event => setStatus(event.target.value as (typeof filters)[number])} className={select}>
          {filters.map(value => <option key={value} value={value}>{optionLabel(u(`importFilters.${value}`), countImportBatches(batchCounts, value, origin))}</option>)}
        </select>
      </label>
      <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">{u("importSource")}</span>
        <select value={origin} onChange={event => setOrigin(event.target.value as (typeof sources)[number])} className={select}>
          {sources.map(value => <option key={value} value={value}>{optionLabel(u(`importSources.${value}`), countImportBatches(batchCounts, status, value))}</option>)}
        </select>
      </label>
      </div>
      {!countsLoading && batchCounts === null && <p className="mb-3 text-xs text-slate-500">{u("countUnavailable")}</p>}
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        <p>{errors(error)}</p><button type="button" disabled={loading} onClick={() => void load()} className="rounded font-semibold underline focus:outline-none focus:ring-2 focus:ring-red-300 disabled:opacity-50">{common("actions.retry")}</button>
      </div>}
      {loading && <p role="status" className="mb-4 text-sm text-slate-500">{common("loading")}</p>}
      {!loading && !error && !visible.length && <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">{query || status !== "ALL" || origin !== "ALL" ? u("noMatchingImports") : t("empty")}</p>}
      {visible.length > 0 && <div className="overflow-x-auto" role="region" aria-label={u("importLists")} tabIndex={0}>
        <table className="w-full min-w-[940px] border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><tr>
            <th scope="col" className="pb-3 pr-4">{u("organizationName")}</th>
            <th scope="col" className="px-3 pb-3">{u("importMembers")}</th>
            <th scope="col" className="px-3 pb-3">{u("organizationStatus")}</th>
            <th scope="col" className="px-3 pb-3">{u("importCreated")}</th>
            <th scope="col" className="px-3 pb-3">{u("importProcessed")}</th>
            <th scope="col" className="pb-3 pl-3 text-right">{common("actionsLabel")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">{visible.map(batch => {
            const counts = importCounts(batch);
            const failed = batch.rows.filter(row => row.delivery === "FAILED").length;
            const expired = batch.rows.filter(row => row.delivery === "EXPIRED").length;
            const finished = ["APPLIED", "REJECTED", "CANCELLED"].includes(batch.status);
            const quiet = finished && failed === 0 && expired === 0;
            return <tr key={batch.id} data-import-batch={batch.id} className="transition-colors hover:bg-slate-50/70">
              <td className="py-2.5 pr-4">
                <p className={`max-w-60 truncate ${quiet ? "font-medium text-slate-600" : "font-semibold text-slate-900"}`} title={batch.organizationName}>{batch.organizationName}</p>
                <p className="mt-0.5 max-w-60 truncate text-xs text-slate-500" title={batch.initiatorName}>{batch.initiatorName} · {u(batch.origin === "PLATFORM_ADMIN" ? "platformImport" : "organizationImport")}</p>
              </td>
              <td className="px-3 py-2.5 text-xs text-slate-600">
                <span className="whitespace-nowrap">{t("summaryNew", { count: counts.create })}{counts.skip > 0 && <> · {t("summaryExisting", { count: counts.skip })}</>}</span>
                {counts.errors > 0 && <span className="mt-0.5 block text-red-700">{t("summaryFix", { count: counts.errors })}</span>}
              </td>
              <td className="px-3 py-2.5">
                <Badge color={batch.status === "SUBMITTED" ? "amber" : batch.status === "DRAFT" ? "blue" : "slate"}>{t(`states.${batch.status}`)}</Badge>
                {(failed > 0 || expired > 0) && <p className="mt-0.5 text-xs font-medium text-red-700">{[failed > 0 && u("failedEmails", { count: failed }), expired > 0 && u("expiredSetups", { count: expired })].filter(Boolean).join(" · ")}</p>}
              </td>
              <td className="px-3 py-2.5 text-xs text-slate-500">{timestamp(batch.createdAt)}</td>
              <td className="px-3 py-2.5 text-xs text-slate-500">{timestamp(finished ? batch.decisionAt : null)}</td>
              <td className="py-2.5 pl-3 text-right"><button type="button" disabled={opening} onClick={() => void open(batch)}
                className={`inline-flex min-h-9 items-center justify-center whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-portal-300 disabled:opacity-50 ${quiet ? "text-slate-600" : "text-portal-action"}`}>
                {t("showList")}
              </button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
      {hasMore && <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" className={secondaryButton} disabled={loading} onClick={() => void load(true)}>{u("loadMore")}</button><p className="text-xs text-slate-500">{u("searchLoadedImports")}</p></div>}
    </DashboardPanel>
    {selected && <MemberImports platform initialBatch={selected} onClose={() => { setSelected(null); void load(); }}
      onChanged={() => void load()} onApplied={onApplied}
      onResetPassword={id => { setSelected(null); onResetPassword(id); }} />}
  </>;
}
