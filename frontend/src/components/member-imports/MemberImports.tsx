"use client";
import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import apiClient from "@/api/axios";
import OrganizationChoice from "@/components/auth/OrganizationChoice";
import type { OrganizationSelection } from "@/api/organizations";
import { downloadMemberTemplate, type ImportBatch } from "@/api/memberImports";
import { canApproveImport, importCounts } from "@/lib/memberImports";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";

const button = "min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const primary = `${button} border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700`;

export default function MemberImports({ platform = false, onApplied, open: controlledOpen, id }: { platform?: boolean; onApplied?: () => void; open?: boolean; id?: string }) {
  const t = useTranslations("memberImports"), e = useTranslations("errors"), format = useFormatter();
  const [internalOpen, setOpen] = useState(false), [tab, setTab] = useState("upload");
  const open = controlledOpen ?? internalOpen;
  const [selection, setSelection] = useState<OrganizationSelection>({ organizationName: "" });
  const [file, setFile] = useState<File | null>(null), [previous, setPrevious] = useState<string | null>(null);
  const [batches, setBatches] = useState<ImportBatch[]>([]), [batch, setBatch] = useState<ImportBatch | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<RequestErrorKey | null>(null), [stale, setStale] = useState(false);
  const [reason, setReason] = useState("");
  const errorRef = useRef<HTMLDivElement>(null), operation = useRef<{ target: string; key: string } | null>(null);
  useEffect(() => { if (error || batch?.errors.length || batch?.rows.some(r => r.errors.length)) errorRef.current?.focus(); }, [error, batch]);
  const run = async (action: () => Promise<void>) => { setBusy(true); setError(null); try { await action(); } catch (failure) {
    setError(requestErrorKey(failure));
    const code = (failure as { response?: { data?: { errorCode?: string } } }).response?.data?.errorCode;
    if (code === "IMPORT_STALE" || code === "IMPORT_CONSENT_REQUIRED") setStale(true);
  } finally { setBusy(false); } };
  const select = (value: ImportBatch) => { setBatch(value); setStale(false); setError(null); setReason(""); };
  const load = (mode: string) => void run(async () => {
    const { data } = await apiClient.get<ImportBatch[]>(platform ? "/api/v1/admin/member-imports" : "/api/v1/member-imports", { params: mode === "review" ? { status: "SUBMITTED" } : {} });
    setBatches(data); setTab(mode); setBatch(null);
  });
  const command = (action: string) => void run(async () => {
    if (!batch) return;
    const target = `${batch.id}:${batch.revision}`;
    if (!operation.current || operation.current.target !== target) operation.current = { target, key: crypto.randomUUID() };
    const route = ["accept", "reject", "retry-delivery"].includes(action) ? "admin/member-imports" : "member-imports";
    const { data } = await apiClient.post<ImportBatch>(`/api/v1/${route}/${batch.id}/${action}`, { revision: batch.revision,
      ...(action === "accept" ? { operationKey: operation.current.key } : {}), ...(action === "reject" ? { reason } : {}) });
    select(data); if (data.status === "APPLIED") onApplied?.();
  });
  const knownText = (group: "issues" | "existing" | "access" | "deliveries", value: string) => {
    const key = `${group}.${value}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("issues.UNKNOWN");
  };
  const codes = (values: string[]) => values.map(code => knownText("issues", code)).join(" ");
  const counts = batch ? importCounts(batch) : null;
  const canCorrect = batch && batch.status !== "APPLIED" && (platform ? batch.origin === "PLATFORM_ADMIN" : batch.origin === "ORGANIZATION_ADMIN");
  return <section id={id} hidden={controlledOpen === false} className="my-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6" aria-label={t("title")}>
    {controlledOpen === undefined && <button type="button" className={button} aria-expanded={open} onClick={() => setOpen(!open)}>{t("title")}</button>}
    {open && <div className={controlledOpen === undefined ? "mt-4 space-y-4" : "space-y-4"}>
      <p className="text-sm text-slate-600">{t(platform ? "platformHelp" : "organizationHelp")}</p>
      <nav className="flex flex-wrap gap-2" aria-label={t("navigation")}>
        <button type="button" className={button} disabled={busy} onClick={() => { setTab("upload"); setBatch(null); setPrevious(null); setError(null); }}>{t("uploadTab")}</button>
        {platform && <button type="button" className={button} disabled={busy} onClick={() => load("review")}>{t("reviewTab")}</button>}
        <button type="button" className={button} disabled={busy} onClick={() => load("history")}>{t("historyTab")}</button>
        <button type="button" className={button} disabled={busy} onClick={() => void run(downloadMemberTemplate)}>{t("template")}</button>
      </nav>
      {error && <div role="alert" tabIndex={-1} ref={errorRef} className="rounded-lg bg-red-50 p-3 text-red-800">{e(error)}</div>}
      {tab === "upload" && !batch && <form className="max-w-xl space-y-4" onSubmit={event => { event.preventDefault(); void run(async () => {
        if (!file) return;
        const body = new FormData(); body.append("file", file); body.append("origin", platform ? "PLATFORM_ADMIN" : "ORGANIZATION_ADMIN");
        if (platform) { if (selection.organizationId) body.append("organizationId", String(selection.organizationId)); else body.append("organizationName", selection.organizationName || ""); }
        if (previous) body.append("previousBatchId", previous);
        const { data } = await apiClient.post<ImportBatch>("/api/v1/member-imports", body); select(data);
      }); }}>
        {platform && <OrganizationChoice value={selection} onChange={setSelection} disabled={busy} />}
        {previous && <p className="text-sm text-slate-600">{t("correctionHelp")}</p>}
        <label className="block text-sm font-semibold">{t("file")}<input type="file" accept=".xlsx" required disabled={busy} className="mt-2 block w-full text-sm" onChange={event => setFile(event.target.files?.[0] ?? null)} /></label>
        <p className="text-xs text-slate-500">{t("limits")}</p>
        <button className={primary} disabled={busy || !file || platform && !selection.organizationId && !selection.organizationName?.trim()}>{t("preview")}</button>
      </form>}
      {tab !== "upload" && !batch && <div className="space-y-2">
        {!batches.length && <p className="text-sm text-slate-600">{t("empty")}</p>}
        {batches.map(item => <button key={item.id} data-import-batch={item.id} type="button" className={`${button} block w-full text-left`} onClick={() => select(item)}>
          {item.organizationName} · {item.initiatorName} · {format.dateTime(new Date(item.createdAt), { dateStyle: "medium" })} · {t(`states.${item.status}`)}
          <span className="mt-1 block font-normal">{t("counts", importCounts(item))}</span>
        </button>)}
      </div>}
      {busy && <p role="status" aria-busy="true">{t("loading")}</p>}
      {batch && <div className="space-y-4">
        <h2 className="text-lg font-semibold">{batch.organizationName} · {t(`states.${batch.status}`)}</h2>
        <p className="text-sm text-slate-600">{t("provenance", { name: batch.initiatorName, date: format.dateTime(new Date(batch.createdAt), { dateStyle: "medium" }) })}</p>
        <p className="text-sm font-semibold">{t("counts", counts!)}</p>
        {(batch.errors.length > 0 || counts!.errors > 0) && <div ref={error ? undefined : errorRef} tabIndex={-1} role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{t("validationHelp")} {codes(batch.errors)}</div>}
        {counts!.create === 0 && counts!.errors === 0 && <p role="status">{t("allSkipped")}</p>}
        {batch.decisionReason && <p className="break-words text-sm">{t("decision")}: {["REPLACED_OR_CANCELLED", "INITIATOR_DELETED", "ORGANIZATION_CLOSED", "CONSENT_REVOKED"].includes(batch.decisionReason) ? knownText("issues", batch.decisionReason) : batch.decisionReason}</p>}
        <p className="text-sm text-slate-600">{t("skipHelp")}</p>
        <div className="max-h-[32rem] overflow-auto rounded-lg border border-slate-200" tabIndex={0} role="region" aria-label={t("rows")}>
          <table className="w-full min-w-[780px] text-left text-sm"><thead className="sticky top-0 bg-slate-50"><tr>
            {(["row", "name", "email", "action", "admin", "membership", "delivery", "errors"] as const).map(key => <th key={key} className="p-3">{t(key)}</th>)}
          </tr></thead><tbody>{batch.rows.map(row => <tr key={row.rowNumber} className="border-t border-slate-100 align-top">
            <td className="p-3">{row.rowNumber}</td><td className="max-w-48 break-words p-3">{row.name}</td><td className="max-w-64 break-words p-3">{row.email}</td>
            <td className="p-3">{t(`actions.${row.action}`)}{row.expectedState && <p className="mt-1 text-xs">{row.expectedState.split("/").map((value, i) => knownText("existing", i === 2 ? value === "true" ? "ADMIN" : "MEMBER" : value)).join(" · ")}</p>}</td>
            <td className="p-3">{row.requestedAdmin ? t("requested") : "—"}</td>
            <td className="p-3">{row.membership ? knownText("access", row.membership) : "—"}</td>
            <td className="p-3">{row.delivery ? knownText("deliveries", row.delivery) : t("noDelivery")}</td><td className="max-w-64 p-3 text-red-800">{codes(row.errors)}</td>
          </tr>)}</tbody></table>
        </div>
        {batch.status === "APPLIED" && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{t("appliedHelp")}</p>}
        <div className="flex flex-wrap items-end gap-3">
          {(batch.status === "DRAFT" || batch.status === "SUBMITTED") && <>
            <button type="button" className={primary} disabled={busy || !canApproveImport(batch, platform, stale)} onClick={() => command(platform ? "accept" : "submit")}>{t(platform ? "accept" : "submit")}</button>
            <button type="button" className={button} disabled={busy} onClick={() => command("cancel")}>{t("cancel")}</button>
          </>}
          {platform && batch.status === "SUBMITTED" && <>
            <label className="text-sm">{t("reason")}<input value={reason} maxLength={1000} className="mt-1 block w-full rounded-lg border p-2" onChange={event => setReason(event.target.value)} /></label>
            <button type="button" className={button} disabled={busy || !reason.trim() || stale} onClick={() => command("reject")}>{t("reject")}</button>
          </>}
          {canCorrect && <>
            <button type="button" className={button} disabled={busy} onClick={() => command("refresh")}>{t("refresh")}</button>
            <button type="button" className={button} disabled={busy} onClick={() => { setPrevious(batch.id); setSelection(batch.organizationId ? { organizationId: batch.organizationId } : { organizationName: batch.organizationName }); setBatch(null); setTab("upload"); setFile(null); }}>{t("replace")}</button>
          </>}
          {platform && batch.status === "APPLIED" && <button type="button" className={button} disabled={busy || !batch.rows.some(row => row.delivery === "FAILED")} onClick={() => command("retry-delivery")}>{t("retry")}</button>}
          <button type="button" className={button} disabled={busy} onClick={() => void run(async () => { const { data } = await apiClient.get<ImportBatch>(`/api/v1/member-imports/${batch.id}`); select(data); })}>{t("status")}</button>
        </div>
      </div>}
    </div>}
  </section>;
}
