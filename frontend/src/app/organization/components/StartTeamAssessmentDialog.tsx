"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import { useRouter } from "next/navigation";
import apiClient from "@/api/axios";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import { Modal } from "@/components/ui/modal";

const field = "mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

/** Creates a shared assessment for the organization and opens it on its Team step. */
export default function StartTeamAssessmentDialog({ open, models, onClose }: { open: boolean; models: MaturityModelSummary[]; onClose: () => void }) {
  const t = useTranslations("organization");
  const common = useTranslations("common");
  const errorText = useTranslations("errors");
  const router = useRouter();
  const [modelId, setModelId] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);
  const active = models.filter(model => model.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const close = () => { if (!busy) { setError(null); onClose(); } };

  return (
    <Modal isOpen={open} onClose={close} title={t("startTeamTitle")} maxWidth="lg" closeButtonDisabled={busy}>
      <form className="space-y-4" onSubmit={async event => {
        event.preventDefault(); setBusy(true); setError(null);
        try {
          const result = await apiClient.post<AssessmentResponse>("/api/v1/assessments/shared", { maturityModelId: Number(modelId), name: name.trim() });
          router.push(`/assessment?draftId=${result.data.id}`);
        } catch (createError) { setError(requestErrorKey(createError, "organizationStartFailed")); setBusy(false); }
      }}>
        <p className="text-sm text-slate-600">{t("startTeamHelp")}</p>
        <label className="block text-sm font-semibold text-slate-800">{t("maturityModel")}
          <select required className={field} value={modelId} onChange={event => setModelId(event.target.value)}>
            <option value="">{t("chooseModel")}</option>
            {active.map(model => <option key={model.id} value={model.id}>{model.name}{model.version != null ? ` · v${model.version}` : ""}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-800">{t("assessmentName")} <span className="font-normal text-slate-500">{t("optional")}</span>
          <input className={field} maxLength={255} value={name} onChange={event => setName(event.target.value)} placeholder={t("assessmentNamePlaceholder")} />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{errorText(error)}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={close} disabled={busy} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">{common("actions.cancel")}</button>
          <button type="submit" disabled={busy || !modelId} className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{t(busy ? "starting" : "startAssessment")}</button>
        </div>
      </form>
    </Modal>
  );
}
