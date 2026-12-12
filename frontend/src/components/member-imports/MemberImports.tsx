"use client";
import Tippy from "@tippyjs/react";
import { ArrowLeft, Building2, CircleAlert, CircleCheck, Clock, FileSpreadsheet, History, LoaderCircle, Plus, RefreshCw, Send, Upload, UserPlus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import apiClient from "@/api/axios";
import { downloadMemberTemplate, type ImportBatch } from "@/api/memberImports";
import type { OrganizationSummary } from "@/api/organizations";
import { Modal } from "@/components/ui/modal";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { canApproveImport, importCounts } from "@/lib/memberImports";
import { cn } from "@/lib/utils";
import {
  AppliedCards, AppliedTable, Chip, FileStep, HistoryList, OrganizationStep, ReviewCards, ReviewTable, RowFilters, Stepper,
  dangerQuietButton, knownText, matchesFilter, primaryButton, quietButton, secondaryButton, statusTone, type RowFilter,
} from "./ImportParts";

type View = "organization" | "file" | "review" | "history";

/**
 * Dialog that imports a members workbook: organization (platform only) → file → review.
 * New platform imports close through onApplied; management can keep applied results open.
 * Organization admins submit for platform approval and follow their lists in History.
 */
export default function MemberImports({ platform = false, initialBatch, onClose, onApplied, onChanged, onResetPassword }: {
  platform?: boolean; initialBatch?: ImportBatch; onClose: () => void; onApplied?: (batch: ImportBatch) => void;
  onChanged?: (batch: ImportBatch) => void; onResetPassword?: (accountId: number) => void;
}) {
  const t = useTranslations("memberImports"), a = useTranslations("common.actions"), e = useTranslations("errors"), format = useFormatter();
  const firstStep: View = platform ? "organization" : "file";
  const [view, setView] = useState<View>(initialBatch ? "review" : firstStep);
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [organization, setOrganization] = useState<OrganizationSummary | null>(null), [newName, setNewName] = useState("");
  const [file, setFile] = useState<File | null>(null), [previous, setPrevious] = useState<string | null>(null);
  const [batch, setBatch] = useState<ImportBatch | null>(initialBatch ?? null), [filter, setFilter] = useState<RowFilter>("all");
  const [rejecting, setRejecting] = useState(false), [reason, setReason] = useState("");
  const [retryResult, setRetryResult] = useState<number | null>(null);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState<RequestErrorKey | null>(null), [stale, setStale] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null), operation = useRef<{ target: string; key: string } | null>(null);
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(query.matches);
    update(); query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const rowErrors = batch ? importCounts(batch).errors : 0;
  useEffect(() => { if (error || rowErrors) errorRef.current?.focus(); }, [error, rowErrors, batch?.id]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await action(); } catch (failure) {
      setError(requestErrorKey(failure));
      const details = (failure as { response?: { data?: { errorCode?: string; preview?: ImportBatch } } }).response?.data;
      const code = details?.errorCode;
      if (details?.preview) { setBatch(details.preview); setView("review"); setFilter("all"); }
      if (code === "IMPORT_STALE" || code === "IMPORT_CONSENT_REQUIRED") setStale(true);
    } finally { setBusy(false); }
  };
  const show = (value: ImportBatch) => {
    setBatch(value); setView("review"); setFilter("all"); setError(null);
    setStale(current => current && value.id === batch?.id && value.revision === batch.revision && value.status === batch.status);
  };
  const restart = () => {
    setView(firstStep); setBatch(null); setFile(null); setPrevious(null); setError(null); setStale(false);
  };
  const loadHistory = () => void run(async () => {
    const { data } = await apiClient.get<ImportBatch[]>("/api/v1/member-imports");
    setBatches(data); setView("history"); setBatch(null);
  });
  const upload = () => void run(async () => {
    if (!file) return;
    const body = new FormData(); body.append("file", file); body.append("origin", platform ? "PLATFORM_ADMIN" : "ORGANIZATION_ADMIN");
    if (platform) { if (mode === "existing" && organization) body.append("organizationId", String(organization.id)); else body.append("organizationName", newName.trim()); }
    if (previous) body.append("previousBatchId", previous);
    const { data } = await apiClient.post<ImportBatch>("/api/v1/member-imports", body);
    show(data);
    onChanged?.(data);
  });
  const command = (action: string) => void run(async () => {
    if (!batch) return;
    const target = `${batch.id}:${batch.revision}`;
    if (!operation.current || operation.current.target !== target) operation.current = { target, key: crypto.randomUUID() };
    const route = ["accept", "reject", "retry-delivery"].includes(action) ? "admin/member-imports" : "member-imports";
    const { data } = await apiClient.post<ImportBatch>(`/api/v1/${route}/${batch.id}/${action}`, { revision: batch.revision,
      ...(action === "accept" ? { operationKey: operation.current.key } : {}), ...(action === "reject" ? { reason: reason.trim() } : {}) });
    onChanged?.(data);
    if (action === "cancel" && batch.status === "DRAFT") { if (initialBatch) onClose(); else restart(); return; }
    if (action === "retry-delivery") setRetryResult(data.rows.filter(row => row.delivery === "QUEUED").length - batch.rows.filter(row => row.delivery === "QUEUED").length);
    setRejecting(false); setReason("");
    show(data);
    if (action === "accept" && data.status === "APPLIED") onApplied?.(data);
  });
  const refreshStatus = () => void run(async () => { if (!batch) return; const { data } = await apiClient.get<ImportBatch>(`/api/v1/member-imports/${batch.id}`); show(data); });
  const correct = () => {
    if (!batch) return;
    setPrevious(batch.id); setFile(null); setBatch(null); setError(null);
    if (batch.organizationId) { setMode("existing"); setOrganization({ id: batch.organizationId, name: batch.organizationName }); }
    else { setMode("new"); setNewName(batch.organizationName); }
    setView("file");
  };
  // A correction must keep its organization; choosing another one starts an unrelated list.
  const changeOrganization = (update: () => void) => { update(); setPrevious(null); };

  const canCorrect = !!batch && batch.status !== "APPLIED" && (platform ? batch.origin === "PLATFORM_ADMIN" : batch.origin === "ORGANIZATION_ADMIN");
  const ownDraft = !!batch && batch.status === "DRAFT" && canCorrect;
  const steps = platform ? [t("stepOrganization"), t("stepFile"), t("stepReview")] : [t("stepFile"), t("stepReview")];
  const stepIndex = view === "organization" ? 0 : view === "file" ? steps.length - 2 : steps.length - 1;
  const showSteps = view === "organization" || view === "file" || (view === "review" && ownDraft);
  const organizationReady = mode === "existing" ? !!organization : !!newName.trim();
  const wide = view === "review" || view === "history";

  // Platform history has its own management tab; organization admins access it here.
  const historyButton = !platform && view !== "history" && <button type="button" disabled={busy} onClick={loadHistory} className={cn(quietButton, "px-2.5")}>
    <History className="size-4" aria-hidden="true" /><span className="max-sm:sr-only">{t("history")}</span>
  </button>;

  let body: ReactNode = null, footer: ReactNode = null;
  if (view === "organization") {
    body = <OrganizationStep mode={mode} organization={organization} newName={newName} disabled={busy}
      onMode={value => changeOrganization(() => setMode(value))} onOrganization={value => changeOrganization(() => setOrganization(value))} onNewName={value => changeOrganization(() => setNewName(value))} />;
    footer = <Footer left={<button type="button" className={quietButton} onClick={onClose}>{t("close")}</button>}
      primary={<button type="button" className={primaryButton} disabled={!organizationReady} onClick={() => setView("file")}>{a("next")}</button>} />;
  } else if (view === "file") {
    body = <FileStep file={file} onFile={setFile} onTemplate={() => void run(downloadMemberTemplate)} replacing={!!previous} disabled={busy} />;
    footer = <Footer
      left={platform ? <button type="button" className={secondaryButton} disabled={busy} onClick={() => setView("organization")}><ArrowLeft className="size-4" aria-hidden="true" />{a("back")}</button>
        : <button type="button" className={quietButton} onClick={onClose}>{t("close")}</button>}
      primary={<button type="button" className={primaryButton} disabled={busy || !file} onClick={upload}>{busy && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{t("preview")}</button>} />;
  } else if (view === "history") {
    body = <div className="min-h-0 flex-1 overflow-y-auto"><HistoryList batches={batches} onOpen={show} /></div>;
    footer = <Footer left={<button type="button" className={quietButton} onClick={onClose}>{t("close")}</button>}
      primary={<button type="button" className={primaryButton} onClick={restart}><Plus className="size-4" aria-hidden="true" />{t("newImport")}</button>} />;
  } else if (batch) {
    const counts = importCounts(batch);
    const visible = batch.rows.filter(row => matchesFilter(row, filter));
    const applied = batch.status === "APPLIED";
    const date = (value: string | null) => value ? format.dateTime(new Date(value), { dateStyle: "medium" }) : "";
    const blocked = !canApproveImport(batch, platform, stale);
    const rowFixes = batch.rows.filter(row => row.errors.length > 0).length;
    const blockedReason = stale ? t("recheckFirst") : rowFixes ? t("fixFirst", { count: rowFixes }) : batch.errors.length ? knownText(t, "issues", batch.errors[0])
      : counts.create === 0 ? t("nothingToAdd") : null;
    const acceptLabel = batch.organizationId ? t("add", { count: counts.create }) : t("acceptNew", { count: counts.create, organization: batch.organizationName });
    const decision = batch.decisionReason && (["REPLACED_OR_CANCELLED", "INITIATOR_DELETED", "ORGANIZATION_CLOSED", "CONSENT_REVOKED"].includes(batch.decisionReason) ? knownText(t, "issues", batch.decisionReason) : batch.decisionReason);
    body = <div className="flex min-h-0 flex-1 flex-col gap-4">
      {applied ? <div className="flex items-center gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-50"><CircleCheck className="size-6 text-emerald-700" aria-hidden="true" /></span>
        <div><h3 className="text-[17px] font-semibold text-slate-950">{t("addedTitle", { count: counts.create, organization: batch.organizationName })}</h3>
          <p className="text-[13px] text-slate-500">{t("addedOn", { date: date(batch.decisionAt) })}</p></div>
      </div> : <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-slate-700">
          <span className="flex items-center gap-1.5"><Building2 className="size-4 text-slate-500" aria-hidden="true" />{batch.organizationName}</span>
          {file && ownDraft ? <span className="flex min-w-0 items-center gap-1.5"><FileSpreadsheet className="size-4 shrink-0 text-slate-500" aria-hidden="true" /><span className="truncate">{file.name}</span></span>
            : <span className="text-slate-500">{t("provenance", { name: batch.initiatorName, date: date(batch.createdAt) })}</span>}
        </div>
        {!ownDraft && <Chip tone={statusTone(batch.status)}>{t(`states.${batch.status}`)}</Chip>}
      </div>}
      {(batch.errors.length > 0 || counts.errors > 0) && !applied && <div ref={error ? undefined : errorRef} tabIndex={-1} role="alert"
        className="flex flex-wrap items-center gap-3 rounded-xl bg-red-50 py-2.5 pl-3.5 pr-2.5 text-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300">
        <CircleAlert className="size-[18px] shrink-0" aria-hidden="true" />
        <p className="min-w-48 flex-1 text-sm font-semibold">{batch.errors.map(code => <span key={code} className="block">{knownText(t, "issues", code)}</span>)}
          {rowFixes > 0 && <span className="block">{t("rowsToFix", { count: rowFixes })}</span>}</p>
        {canCorrect && <button type="button" className={secondaryButton} disabled={busy} onClick={correct}><Upload className="size-4" aria-hidden="true" />{t("replace")}</button>}
      </div>}
      {!applied && counts.create === 0 && counts.errors === 0 && <p role="status" className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm font-semibold text-slate-700">{t("allSkipped")}</p>}
      {decision && <p className="flex items-center gap-2 break-words rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700"><Clock className="size-4 shrink-0" aria-hidden="true" />{t("decision", { reason: decision })}</p>}
      {platform && batch.origin === "ORGANIZATION_ADMIN" && (stale || batch.decisionReason === "CONSENT_REVOKED") && <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900">{t("organizationRecheckRequired")}</p>}
      {retryResult !== null && <p role="status" className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700">{retryResult > 0 ? t("retryQueued", { count: retryResult }) : t("retryUnavailable")}</p>}
      {rejecting && <label className="text-sm font-semibold text-slate-950">{t("reason")}<textarea autoFocus value={reason} maxLength={1000} rows={2} onChange={event => setReason(event.target.value)} disabled={busy}
        className="mt-1.5 block w-full rounded-lg border border-slate-300 p-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-portal-300" /></label>}
      {!applied && <RowFilters batch={batch} value={filter} onChange={setFilter} />}
      <div className={cn("min-h-0 flex-1 overflow-auto", !narrow && "rounded-xl border border-slate-200")} tabIndex={0} role="region" aria-label={t("rows")}>
        {narrow ? applied ? <AppliedCards batch={batch} onResetPassword={onResetPassword} /> : <ReviewCards batch={batch} rows={visible} platform={platform} />
          : applied ? <AppliedTable batch={batch} onResetPassword={onResetPassword} /> : <ReviewTable batch={batch} rows={visible} platform={platform} />}
      </div>
    </div>;

    const acceptButton = (label: string, icon: ReactNode, action: string) => {
      const button = <button type="button" className={primaryButton} disabled={busy || blocked} onClick={() => command(action)}>{busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : icon}{label}</button>;
      return blocked && blockedReason ? <Tippy content={blockedReason} trigger="mouseenter focusin" delay={[100, 0]}><span tabIndex={0} className="inline-flex rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">{button}</span></Tippy> : button;
    };
    const recheck = canCorrect && (stale || batch.status === "CANCELLED" || batch.status === "REJECTED")
      && <button type="button" className={secondaryButton} disabled={busy} onClick={() => command("refresh")}><RefreshCw className="size-4" aria-hidden="true" />{t("refresh")}</button>;
    const close = <button type="button" className={secondaryButton} disabled={busy} onClick={onClose}>{t("close")}</button>;
    const refreshButton = <button type="button" className={quietButton} disabled={busy} onClick={refreshStatus}><RefreshCw className="size-4" aria-hidden="true" />{t("status")}</button>;
    if (applied) {
      footer = <Footer left={refreshButton}
        secondary={platform && <Tippy content={t("retryHelp")} trigger="mouseenter focusin"><span tabIndex={busy || !batch.rows.some(row => row.delivery === "FAILED") ? 0 : -1} className="inline-flex rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300"><button type="button" className={secondaryButton} disabled={busy || !batch.rows.some(row => row.delivery === "FAILED")} onClick={() => command("retry-delivery")}><Send className="size-4" aria-hidden="true" />{t("retry")}</button></span></Tippy>}
        primary={<button type="button" className={primaryButton} onClick={onClose}>{a("done")}</button>} />;
    } else if (ownDraft) {
      footer = <Footer left={<button type="button" className={secondaryButton} disabled={busy} onClick={correct}><ArrowLeft className="size-4" aria-hidden="true" />{a("back")}</button>}
        secondary={<>{recheck}<button type="button" className={dangerQuietButton} disabled={busy} onClick={() => command("cancel")}>{t("discard")}</button></>}
        primary={platform ? acceptButton(acceptLabel, <UserPlus className="size-4" aria-hidden="true" />, "accept")
            : <Tippy content={blocked ? blockedReason : t("submitTip")} trigger="mouseenter focusin" delay={[100, 0]} maxWidth={260}><span tabIndex={blocked ? 0 : -1} className="inline-flex rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-portal-300">
              <button type="button" className={primaryButton} disabled={busy || blocked} onClick={() => command("submit")}>{busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}{t("submit")}</button></span></Tippy>} />;
    } else if (platform && batch.origin === "ORGANIZATION_ADMIN" && batch.status === "SUBMITTED") {
      footer = <Footer left={refreshButton} secondary={<>
        {rejecting ? <button type="button" className={quietButton} disabled={busy} onClick={() => setRejecting(false)}>{a("cancel")}</button> : close}
        <button type="button" className={dangerQuietButton} disabled={busy || (rejecting && !reason.trim())} onClick={() => rejecting ? command("reject") : setRejecting(true)}>{t("rejectConfirm")}</button>
      </>} primary={!rejecting ? acceptButton(t("approveList", { count: counts.create }), <UserPlus className="size-4" aria-hidden="true" />, "accept") : undefined} />;
    } else {
      footer = <Footer left={batch.status === "SUBMITTED" || platform ? refreshButton
        : <button type="button" className={quietButton} disabled={busy} onClick={loadHistory}><ArrowLeft className="size-4" aria-hidden="true" />{t("history")}</button>}
        secondary={<>{canCorrect && batch.status === "SUBMITTED" && <button type="button" className={dangerQuietButton} disabled={busy} onClick={() => command("cancel")}>{t("withdraw")}</button>}
          {recheck}{canCorrect && batch.status !== "SUBMITTED" && <button type="button" className={secondaryButton} disabled={busy} onClick={correct}><Upload className="size-4" aria-hidden="true" />{t("replace")}</button>}</>}
        primary={close} />;
    }
  }

  return <Modal isOpen onClose={onClose} closeButtonDisabled={busy} title={view === "history" ? t("historyTitle") : t("title")} maxWidth={wide ? "4xl" : "xl"}
    className={cn("flex max-h-[calc(100dvh-2rem)] flex-col max-sm:mx-0", wide && view === "review" && "sm:min-h-[min(36rem,calc(100dvh-2rem))]")}
    headerActions={historyButton} subheader={showSteps ? <Stepper steps={steps} current={stepIndex} /> : undefined} footer={footer}>
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {error && <div role="alert" tabIndex={-1} ref={errorRef} className="flex items-center gap-2.5 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800 focus:outline-none">
        <CircleAlert className="size-[18px] shrink-0" aria-hidden="true" />{e(error)}</div>}
      {busy && <p role="status" className="sr-only">{t("loading")}</p>}
      {body}
    </div>
  </Modal>;
}

/** Dialog actions: one row on wider screens; on phones the primary action takes its own full-width row. */
function Footer({ left, secondary, primary }: { left?: ReactNode; secondary?: ReactNode; primary?: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">
    <div className="flex items-center gap-2">{left}</div>
    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{secondary}</div>
    {primary && <div className="w-full sm:w-auto [&>*]:w-full sm:[&>*]:w-auto [&_button]:w-full sm:[&_button]:w-auto">{primary}</div>}
  </div>;
}
