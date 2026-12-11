"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import { Modal } from "@/components";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { assessmentHref } from "@/app/assessment/sharedAssessments";

/** The common organization creation form used by Home, organization and model shortcuts. */
export default function NewAssessmentDialog({ open, onClose, models, administrator, organizationName, selectedModelId }: {
  open: boolean; onClose: () => void; models: MaturityModelSummary[]; administrator: boolean;
  organizationName?: string | null; selectedModelId?: number;
}) {
  const t = useTranslations("dashboard.home");
  const all = useTranslations();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [modelId, setModelId] = useState<number | null>(selectedModelId ?? null);
  const [name, setName] = useState("");
  const [context, setContext] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const retry = useRef<{ body: string; key: string } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const modelInput = useRef<HTMLSelectElement>(null);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const active = useMemo(() => models.filter(m => m.isActive).sort((a,b) => a.name.localeCompare(b.name)), [models]);
  const shown = active.filter(m => m.id === modelId || `${m.name} ${m.version ?? ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  useEffect(() => { if (open && selectedModelId) setModelId(selectedModelId); }, [open, selectedModelId]);
  useEffect(() => { if (open && modelId === null && active.length === 1) setModelId(active[0].id); }, [open, active, modelId]);
  const submit = async () => {
    if (submitting.current || !administrator) return;
    if (!active.some(m => m.id === modelId)) { setError("sharedModelRequired"); modelInput.current?.focus(); return; }
    if (!name.trim() || Array.from(name.trim()).length > 255) { setError("assessmentNameInvalid"); nameInput.current?.focus(); return; }
    const body = JSON.stringify({ maturityModelId: modelId, name: name.trim(), context: context || null });
    if (retry.current?.body !== body) retry.current = { body, key: crypto.randomUUID() };
    submitting.current = true; setBusy(true); setError(null);
    try {
      const result = await apiClient.post<AssessmentResponse>("/api/v1/assessments/organization", { ...JSON.parse(body), operationKey: retry.current.key });
      retry.current = null; setName(""); setContext("");
      router.push(assessmentHref(result.data));
    } catch (e) {
      const key = requestErrorKey(e, "sharedCreateFailed"); setError(key);
      if (key === "assessmentNameExists" || key === "assessmentNameInvalid") nameInput.current?.focus();
    } finally { submitting.current = false; setBusy(false); }
  };
  const nameError = error === "assessmentNameExists" || error === "assessmentNameInvalid";
  useEffect(() => { if (nameError && !busy) nameInput.current?.focus(); }, [nameError,busy]);
  return <Modal isOpen={open} onClose={onClose} closeButtonDisabled={busy} title={t("dialogTitle")} maxWidth="xl">
    <form className="space-y-4" noValidate onSubmit={e => { e.preventDefault(); void submit(); }}>
      <p className="text-sm font-semibold text-slate-800">{all("assessment.organizationOwner", { name: organizationName || "—" })}</p>
      <label className="block text-sm font-semibold">{t("searchModels")}
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
      </label>
      <label className="block text-sm font-semibold">{t("model")}
        <select ref={modelInput} required value={modelId ?? ""} disabled={busy} onChange={e => { setModelId(Number(e.target.value) || null); retry.current = null; setError(null); }} className="mt-1 w-full rounded-lg border p-2">
          <option value="">{t("chooseModel")}</option>
          {shown.map(m => <option key={m.id} value={m.id}>{m.name}{m.version != null ? ` · v${m.version}` : ""}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold">{t("name")}
        <input ref={nameInput} required disabled={busy} value={name} aria-invalid={nameError} aria-describedby={nameError ? "assessment-name-error" : undefined}
          onChange={e => { setName(e.target.value); retry.current = null; setError(null); }} className="mt-1 w-full rounded-lg border p-2" />
      </label>
      {nameError && <p id="assessment-name-error" role="alert" className="text-sm text-red-700">{all(`errors.${error}`)}</p>}
      <div>
        <label htmlFor="organization-assessment-context" className="block text-sm font-semibold">{all("assessment.context")}</label>
        <textarea id="organization-assessment-context" value={context} disabled={busy} onChange={e => { setContext(e.target.value); retry.current = null; setError(null); }} className="mt-1 w-full rounded-lg border p-2" />
      </div>
      {error && !nameError && <p role="alert" className="text-sm text-red-700">{all(`errors.${error}`)}</p>}
      {!administrator && <p role="status">{all("errors.organizationAdminRequired")}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" disabled={busy} onClick={onClose} className="rounded-lg px-4 py-2">{all("common.actions.cancel")}</button>
        <button type="submit" disabled={busy || !administrator || !active.length} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? t("starting") : t("start")}</button>
      </div>
    </form>
  </Modal>;
}
