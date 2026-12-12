"use client";
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions } from "@headlessui/react";
import Tippy from "@tippyjs/react";
import { Building2, Check, ChevronDown, CircleAlert, Clock, Download, FileSpreadsheet, Shield, Upload, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useId, useState, type DragEvent, type ReactNode } from "react";
import apiClient from "@/api/axios";
import type { ImportBatch, ImportRow } from "@/api/memberImports";
import type { OrganizationSummary } from "@/api/organizations";
import { importCounts } from "@/lib/memberImports";
import { cn } from "@/lib/utils";
import { Segmented } from "@/components/ui/segmented";
import { InfoTip } from "@/components/ui/info-tip";

export const primaryButton = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-portal-action px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-portal-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 disabled:cursor-not-allowed disabled:opacity-50";
export const quietButton = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 disabled:cursor-not-allowed disabled:opacity-50";
export const dangerQuietButton = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:cursor-not-allowed disabled:opacity-50";

export type RowFilter = "all" | "new" | "existing" | "fix";
type Tone = "new" | "existing" | "fix" | "admin" | "wait" | "done" | "neutral";
const tones: Record<Tone, string> = {
  new: "bg-emerald-50 text-emerald-700",
  existing: "bg-slate-100 text-slate-700",
  fix: "bg-red-50 text-red-700",
  admin: "bg-violet-50 text-violet-700",
  wait: "bg-amber-50 text-amber-800",
  done: "bg-emerald-50 text-emerald-700",
  neutral: "bg-slate-100 text-slate-600",
};

export function Chip({ tone, icon, children }: { tone: Tone; icon?: ReactNode; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold leading-[18px]", tones[tone])}>{icon}{children}</span>;
}

export function statusTone(status: ImportBatch["status"]): Tone {
  return status === "APPLIED" ? "done" : status === "SUBMITTED" ? "wait" : status === "REJECTED" ? "fix" : "neutral";
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  const t = useTranslations("memberImports");
  return <ol aria-label={t("steps")} className="flex items-center gap-3 border-b border-slate-200 px-6 py-3">
    {steps.map((label, index) => {
      const done = index < current, active = index === current;
      return <li key={label} aria-current={active ? "step" : undefined} className={cn("flex items-center gap-3", index < steps.length - 1 && "flex-1")}>
        <span className="flex items-center gap-2">
          <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
            done ? "bg-portal-action text-white" : active ? "border-2 border-portal-action text-portal-action" : "bg-slate-100 text-slate-500")}>
            {done ? <Check className="size-3.5 stroke-[3]" aria-hidden="true" /> : index + 1}
          </span>
          <span className={cn("text-sm font-semibold", active ? "text-slate-950" : done ? "text-slate-700" : "text-slate-500")}>{label}</span>
        </span>
        {index < steps.length - 1 && <span aria-hidden="true" className={cn("h-0.5 min-w-4 flex-1 rounded-full", done ? "bg-portal-300" : "bg-slate-200")} />}
      </li>;
    })}
  </ol>;
}

export function OrganizationStep({ mode, organization, newName, onMode, onOrganization, onNewName, disabled }: {
  mode: "existing" | "new"; organization: OrganizationSummary | null; newName: string;
  onMode: (mode: "existing" | "new") => void; onOrganization: (organization: OrganizationSummary | null) => void; onNewName: (name: string) => void; disabled: boolean;
}) {
  const t = useTranslations("memberImports");
  const id = useId();
  const [query, setQuery] = useState("");
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (mode !== "existing") return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      apiClient.get<OrganizationSummary[]>("/api/v1/auth/organizations", { params: { query }, signal: abort.signal })
        .then(response => { setOrganizations(response.data); setFailed(false); })
        .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    }, 200);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [mode, query]);
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span id={`${id}-label`} className="text-sm font-semibold text-slate-950">{t("organization")}</span>
      <Segmented label={t("organization")} value={mode} onChange={onMode} disabled={disabled}
        options={[{ value: "existing", label: t("existingOrganization") }, { value: "new", label: t("newOrganization") }]} />
    </div>
    {mode === "existing" ? <Combobox value={organization} by="id" onChange={onOrganization} onClose={() => setQuery("")} disabled={disabled}>
      <div className="relative">
        <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <ComboboxInput aria-labelledby={`${id}-label`} placeholder={t("searchOrganizations")} autoFocus
          displayValue={(value: OrganizationSummary | null) => value?.name ?? ""} onChange={event => setQuery(event.target.value)}
          className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-10 text-sm font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:border-portal-400 focus:outline-none focus:ring-2 focus:ring-portal-200" />
        <ComboboxButton aria-label={t("searchOrganizations")} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500">
          <ChevronDown className="size-4" aria-hidden="true" />
        </ComboboxButton>
      </div>
      <ComboboxOptions anchor="bottom start" className="z-[60] max-h-64 w-[var(--input-width)] overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg [--anchor-gap:4px] empty:invisible">
        {organizations.map(item => <ComboboxOption key={item.id} value={item}
          className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-slate-800 data-[focus]:bg-portal-50 data-[focus]:text-portal-900">
          {item.name}{organization?.id === item.id && <Check className="size-4 text-portal-action" aria-hidden="true" />}
        </ComboboxOption>)}
      </ComboboxOptions>
      {failed && <p role="alert" className="text-sm text-red-700">{t("organizationsFailed")}</p>}
    </Combobox> : <div className="space-y-2">
      <input aria-labelledby={`${id}-label`} aria-describedby={`${id}-admin`} placeholder={t("newOrganizationName")} value={newName} maxLength={255} autoFocus
        autoComplete="organization" disabled={disabled} onChange={event => onNewName(event.target.value)}
        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:border-portal-400 focus:outline-none focus:ring-2 focus:ring-portal-200" />
      <p id={`${id}-admin`} className="flex items-center gap-1.5 text-[13px] font-medium text-slate-600"><Shield className="size-3.5 text-violet-700" aria-hidden="true" />{t("newOrganizationAdmin")}</p>
    </div>}
  </div>;
}

export function FileStep({ file, onFile, onTemplate, replacing, disabled }: {
  file: File | null; onFile: (file: File | null) => void; onTemplate: () => void; replacing: boolean; disabled: boolean;
}) {
  const t = useTranslations("memberImports"), format = useFormatter();
  const id = useId();
  const [dragging, setDragging] = useState(false), [wrongType, setWrongType] = useState(false);
  const choose = (chosen: File | null | undefined) => {
    if (!chosen) return;
    const valid = chosen.name.toLowerCase().endsWith(".xlsx");
    setWrongType(!valid); onFile(valid ? chosen : null);
  };
  const drop = (event: DragEvent) => { event.preventDefault(); setDragging(false); if (!disabled) choose(event.dataTransfer.files?.[0]); };
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1"><label htmlFor={id} className="text-sm font-semibold text-slate-950">{t("file")}</label><InfoTip label={t("fileHelp")} content={t("fileFormat")} /></span>
      <Tippy content={t("templateTip")} delay={[150, 0]}>
        <button type="button" onClick={onTemplate} disabled={disabled} className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-semibold text-portal-action transition hover:bg-portal-50 hover:text-portal-action-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
          <Download className="size-[15px]" aria-hidden="true" />{t("template")}
        </button>
      </Tippy>
    </div>
    <input id={id} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" disabled={disabled}
      onChange={event => { choose(event.target.files?.[0]); event.target.value = ""; }} />
    {file ? <div className="flex items-center gap-3 rounded-xl border border-slate-300 bg-white py-3 pl-3.5 pr-2">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50"><FileSpreadsheet className="size-5 text-emerald-700" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-950">{file.name}</span>
        <span className="block text-[13px] text-slate-500">{t("fileSize", { size: format.number(Math.max(1, Math.round(file.size / 1024))) })}</span>
      </span>
      <Tippy content={t("removeFile")} delay={[150, 0]}>
        <button type="button" aria-label={t("removeFile")} disabled={disabled} onClick={() => onFile(null)} className="flex size-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"><X className="size-4" aria-hidden="true" /></button>
      </Tippy>
    </div> : <label htmlFor={id} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}
      className={cn("flex h-40 cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border-[1.5px] border-dashed px-4 text-center transition",
        dragging ? "border-portal-400 bg-portal-50" : "border-slate-300 bg-slate-50 hover:border-portal-300 hover:bg-portal-50/50")}>
      <span className="flex size-11 items-center justify-center rounded-full bg-portal-50"><Upload className="size-5 text-portal-action" aria-hidden="true" /></span>
      <span className="text-sm font-medium text-slate-700">{t.rich("drop", { browse: chunks => <span className="font-semibold text-portal-action underline-offset-2 hover:underline">{chunks}</span> })}</span>
    </label>}
    {wrongType && <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-red-700"><CircleAlert className="size-4" aria-hidden="true" />{t("wrongFileType")}</p>}
    {replacing && <p className="text-[13px] text-slate-600">{t("correctionHelp")}</p>}
  </div>;
}

export function RowFilters({ batch, value, onChange }: { batch: ImportBatch; value: RowFilter; onChange: (value: RowFilter) => void }) {
  const t = useTranslations("memberImports");
  const counts = importCounts(batch);
  const rowsToFix = batch.rows.filter(row => row.errors.length > 0).length;
  const options: { value: RowFilter; label: string; count: number; tone?: Tone }[] = [
    { value: "all", label: t("filterAll"), count: batch.rows.length },
    { value: "new", label: t("filterNew"), count: counts.create, tone: "new" },
    { value: "existing", label: t("filterExisting"), count: counts.skip, tone: "existing" },
    { value: "fix", label: t("filterFix"), count: rowsToFix, tone: "fix" },
  ];
  return <div role="group" aria-label={t("filters")} className="flex flex-wrap gap-2">
    {options.filter(option => option.value === "all" || option.count > 0).map(option => {
      const selected = option.value === value;
      return <button key={option.value} type="button" aria-pressed={selected} onClick={() => onChange(option.value)}
        className={cn("inline-flex min-h-9 items-center gap-2 rounded-full border pl-3 pr-1.5 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300 focus-visible:ring-offset-1",
          selected ? "border-portal-action bg-portal-action text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400")}>
        {option.label}
        <span className={cn("min-w-[22px] rounded-full px-1.5 py-1 text-center text-xs font-bold leading-none tabular-nums", selected ? "bg-white/20" : option.tone ? tones[option.tone] : "bg-slate-100 text-slate-700")}>{option.count}</span>
      </button>;
    })}
  </div>;
}

export function matchesFilter(row: ImportRow, filter: RowFilter) {
  return filter === "all" || (filter === "fix" ? row.errors.length > 0 : row.errors.length === 0 && (filter === "new" ? row.action === "CREATE" : row.action === "SKIP_EXISTING"));
}

type Text = ReturnType<typeof useTranslations<"memberImports">>;
export function knownText(t: Text, group: "issues" | "existing" | "access" | "deliveries", value: string) {
  const key = `${group}.${value}` as Parameters<Text>[0];
  return t.has(key) ? t(key) : t("issues.UNKNOWN");
}

const tableClass = "w-full table-fixed text-left text-sm text-slate-700";
const headClass = "sticky top-0 z-[1] bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600 shadow-[inset_0_-1px_0_theme(colors.slate.200)]";

function existingState(t: Text, row: ImportRow) {
  return row.expectedState?.split("/").map((value, index) => knownText(t, "existing", index === 2 ? value === "true" ? "ADMIN" : "MEMBER" : value)).join(" · ");
}

function ResultChip({ row }: { row: ImportRow }) {
  const t = useTranslations("memberImports");
  if (row.errors.length > 0) return <Chip tone="fix" icon={<CircleAlert className="size-3.5" aria-hidden="true" />}>{t("actions.ERROR")}</Chip>;
  if (row.action === "SKIP_EXISTING") return <span className="flex items-center gap-0.5"><Chip tone="existing">{t("actions.SKIP_EXISTING")}</Chip>
    <InfoTip label={t("currentState")} content={t("existingTip", { state: existingState(t, row) || t("actions.SKIP_EXISTING") })} /></span>;
  return <Chip tone="new">{t("actions.CREATE")}</Chip>;
}

function AdminChip({ batch }: { batch: ImportBatch }) {
  const t = useTranslations("memberImports");
  const tip = batch.organizationId ? t("adminRequestedTip", { organization: batch.organizationName }) : t("adminInitialTip");
  return <Tippy content={tip} delay={[150, 0]} maxWidth={260}><span tabIndex={0} className="inline-flex rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
    <Chip tone="admin" icon={<Shield className="size-3.5" aria-hidden="true" />}>{t("admin")}</Chip></span></Tippy>;
}

/** Phone layout of the review: one card per row. */
export function ReviewCards({ batch, rows, platform }: { batch: ImportBatch; rows: ImportRow[]; platform: boolean }) {
  const t = useTranslations("memberImports");
  const showAdmin = platform && batch.origin === "PLATFORM_ADMIN";
  return <ul className="space-y-2">{rows.map(row => {
    const fix = row.errors.length > 0;
    return <li key={row.rowNumber} className={cn("rounded-xl border px-3.5 py-3", fix ? "border-red-200 bg-red-50/70" : "border-slate-200 bg-white")}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words text-sm font-semibold text-slate-950">{row.name}<span className="font-normal text-slate-500"> · {t("row")} {row.rowNumber}</span></p>
        <ResultChip row={row} />
      </div>
      <p className={cn("mt-0.5 break-words text-[13px]", fix ? "font-semibold text-red-700" : "text-slate-600")}>{row.email}</p>
      {fix && <p className="mt-0.5 text-[13px] font-medium text-red-700">{row.errors.map(code => knownText(t, "issues", code)).join(" ")}</p>}
      {showAdmin && row.requestedAdmin && !fix && <div className="mt-2"><AdminChip batch={batch} /></div>}
    </li>;
  })}</ul>;
}

/** Phone layout of an added list: access and setup email per person. */
export function AppliedCards({ batch, onResetPassword }: { batch: ImportBatch; onResetPassword?: (accountId: number) => void }) {
  return <ul className="space-y-2">{batch.rows.map(row => <li key={row.rowNumber} className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
    <p className="break-words text-sm font-semibold text-slate-950">{row.name}</p>
    <p className="break-words text-[13px] text-slate-600">{row.email}</p>
    <div className="mt-2 flex flex-wrap gap-1.5"><AccessChip row={row} /><DeliveryChip row={row} /></div>
    <ExpiredSetup row={row} onResetPassword={onResetPassword} />
  </li>)}</ul>;
}

function ExpiredSetup({ row, onResetPassword }: { row: ImportRow; onResetPassword?: (accountId: number) => void }) {
  const t = useTranslations("memberImports");
  return row.delivery === "EXPIRED" && row.resultAccountId != null && onResetPassword
    ? <button type="button" className="mt-2 rounded text-xs font-semibold text-portal-action underline underline-offset-2 focus:outline-none focus:ring-2 focus:ring-portal-300" onClick={() => onResetPassword(row.resultAccountId!)}>{t("resetExpired")}</button> : null;
}

function AccessChip({ row }: { row: ImportRow }) {
  const t = useTranslations("memberImports");
  if (row.action !== "CREATE") return <Chip tone="existing">{t("unchanged")}</Chip>;
  if (!row.membership) return <span className="text-slate-400">—</span>;
  return <Chip tone={row.membership === "ACTIVE" ? "done" : row.membership === "REQUESTED" ? "wait" : "neutral"}
    icon={row.membership === "REQUESTED" ? <Clock className="size-3.5" aria-hidden="true" /> : undefined}>{knownText(t, "access", row.membership)}</Chip>;
}

function DeliveryChip({ row }: { row: ImportRow }) {
  const t = useTranslations("memberImports");
  if (row.action !== "CREATE") return null;
  if (!row.delivery) return <Chip tone="neutral">{t("noDelivery")}</Chip>;
  const tone: Tone = row.delivery === "SENT" ? "done" : row.delivery === "FAILED" || row.delivery === "EXPIRED" ? "fix" : "neutral";
  return <Chip tone={tone}>{knownText(t, "deliveries", row.delivery)}</Chip>;
}

export function ReviewTable({ batch, rows, platform }: { batch: ImportBatch; rows: ImportRow[]; platform: boolean }) {
  const t = useTranslations("memberImports");
  // Organization lists cannot nominate administrators, so the column only matters for platform lists.
  const showAdmin = platform && batch.origin === "PLATFORM_ADMIN";
  return <table className={cn(tableClass, showAdmin ? "min-w-[680px]" : "min-w-[560px]")}>
    <thead><tr>
      <th scope="col" className={cn(headClass, "w-16")}>{t("row")}</th>
      <th scope="col" className={cn(headClass, "w-[26%]")}>{t("name")}</th>
      <th scope="col" className={headClass}>{t("email")}</th>
      <th scope="col" className={cn(headClass, "w-48")}>{t("action")}</th>
      {showAdmin && <th scope="col" className={cn(headClass, "w-40")}>{t("admin")}</th>}
    </tr></thead>
    <tbody>{rows.map(row => {
      const fix = row.errors.length > 0;
      return <tr key={row.rowNumber} className={cn("border-t border-slate-100", fix && "bg-red-50/70")}>
        <td className="px-3.5 py-2.5 tabular-nums text-slate-500">{row.rowNumber}</td>
        <td className="break-words px-3.5 py-2.5 font-semibold text-slate-950">{row.name}</td>
        <td className="break-words px-3.5 py-2.5">
          <span className={cn(fix && "font-semibold text-red-700")}>{row.email}</span>
          {fix && <span className="mt-0.5 block text-[13px] font-medium text-red-700">{row.errors.map(code => knownText(t, "issues", code)).join(" ")}</span>}
        </td>
        <td className="px-3.5 py-2.5"><ResultChip row={row} /></td>
        {showAdmin && <td className="px-3.5 py-2.5">{row.requestedAdmin && !fix ? <AdminChip batch={batch} /> : <span className="text-slate-400">—</span>}</td>}
      </tr>;
    })}</tbody>
  </table>;
}

export function AppliedTable({ batch, onResetPassword }: { batch: ImportBatch; onResetPassword?: (accountId: number) => void }) {
  const t = useTranslations("memberImports");
  return <table className={cn(tableClass, "min-w-[640px]")}>
    <thead><tr>
      <th scope="col" className={cn(headClass, "w-[24%]")}>{t("name")}</th>
      <th scope="col" className={headClass}>{t("email")}</th>
      <th scope="col" className={cn(headClass, "w-64")}>{t("membership")}</th>
      <th scope="col" className={cn(headClass, "w-44")}>{t("delivery")}</th>
    </tr></thead>
    <tbody>{batch.rows.map(row => <tr key={row.rowNumber} className="border-t border-slate-100">
      <td className="break-words px-3.5 py-2.5 font-semibold text-slate-950">{row.name}</td>
      <td className="break-words px-3.5 py-2.5">{row.email}</td>
      <td className="px-3.5 py-2.5"><AccessChip row={row} /></td>
      <td className="px-3.5 py-2.5"><DeliveryChip row={row} />{row.action !== "CREATE" && <span className="text-slate-400">—</span>}<ExpiredSetup row={row} onResetPassword={onResetPassword} /></td>
    </tr>)}</tbody>
  </table>;
}

export function HistoryList({ batches, onOpen }: { batches: ImportBatch[]; onOpen: (batch: ImportBatch) => void }) {
  const t = useTranslations("memberImports"), format = useFormatter();
  if (!batches.length) return <p className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-600">{t("empty")}</p>;
  return <ul className="space-y-2">{batches.map(item => {
    const counts = importCounts(item);
    return <li key={item.id}>
      <button type="button" data-import-batch={item.id} onClick={() => onOpen(item)}
        className={cn("flex w-full items-center gap-3.5 rounded-xl border px-3.5 py-3 text-left transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300",
          "border-slate-200 bg-white")}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100"><Building2 className="size-[18px] text-slate-600" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-950">{item.organizationName}</span>
          <span className="block text-[13px] text-slate-500">
            {[t("provenance", { name: item.initiatorName, date: format.dateTime(new Date(item.createdAt), { dateStyle: "medium" }) }), t("summaryNew", { count: counts.create }),
              counts.skip > 0 && t("summaryExisting", { count: counts.skip }), counts.errors > 0 && t("summaryFix", { count: counts.errors })].filter(Boolean).join(" · ")}
          </span>
        </span>
        <Chip tone={statusTone(item.status)}>{t(`states.${item.status}`)}</Chip>
      </button>
    </li>;
  })}</ul>;
}
