"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Search, User, Users } from "lucide-react";
import apiClient from "@/api/axios";
import type { AssessmentResponse, MaturityModelSummary } from "@/api/types";
import { Modal } from "@/components";
import DraftSelectionModal from "@/components/assessment/DraftSelectionModal";
import { requestErrorKey, type RequestErrorKey } from "@/i18n/requestError";
import useModelAssessmentStart from "@/app/maturity-models/useModelAssessmentStart";
import { primaryButtonClass } from "./HomePrimitives";

type Who = "me" | "team";

const SEARCH_FROM = 6;

/**
 * The one way to start an assessment from Home: a model, then who answers.
 * "Just me" reuses the model catalogue's draft flow; "My team" (organization admins) creates a
 * shared assessment with a name.
 */
export default function NewAssessmentDialog({ open, onClose, models, administrator, organizationName }: {
  open: boolean;
  onClose: () => void;
  models: MaturityModelSummary[];
  administrator: boolean;
  organizationName?: string | null;
}) {
  const t = useTranslations("dashboard.home");
  const tAll = useTranslations();
  const router = useRouter();
  const start = useModelAssessmentStart();
  const [query, setQuery] = useState("");
  const [modelId, setModelId] = useState<number | null>(null);
  const [who, setWho] = useState<Who>("me");
  const [name, setName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [teamBusy, setTeamBusy] = useState(false);
  const [error, setError] = useState<RequestErrorKey | null>(null);

  const active = useMemo(() => models.filter(model => model.isActive).sort((a, b) => a.name.localeCompare(b.name)), [models]);
  const shown = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return needle ? active.filter(model => `${model.name} ${model.domainName ?? ""}`.toLocaleLowerCase().includes(needle)) : active;
  }, [active, query]);
  const selected = active.find(model => model.id === modelId) ?? null;
  const teamName = nameEdited ? name : selected ? `${selected.name} ${new Date().getFullYear()}` : "";
  const busy = teamBusy || start.checkingModelId !== null;

  useEffect(() => {
    if (!open) return;
    setQuery(""); setWho("me"); setName(""); setNameEdited(false); setError(null);
    setModelId(current => current ?? (active.length === 1 ? active[0].id : null));
  }, [open, active]);

  // The draft choice opens in its own dialog.
  useEffect(() => { if (start.selection) onClose(); }, [start.selection, onClose]);

  const pickModel = (model: MaturityModelSummary) => { setModelId(model.id); setError(null); };

  const submit = async () => {
    if (!selected) { setError("sharedModelRequired"); return; }
    setError(null);
    if (who === "me") { await start.startAssessment(selected); return; }
    setTeamBusy(true);
    try {
      const result = await apiClient.post<AssessmentResponse>("/api/v1/assessments/shared", { maturityModelId: selected.id, name: teamName.trim() });
      router.push(`/assessment?draftId=${result.data.id}`);
    } catch (e) {
      setError(requestErrorKey(e, "sharedCreateFailed"));
      setTeamBusy(false);
    }
  };

  const message = error === "sharedModelRequired" ? t("chooseModel") : error ? tAll(`errors.${error}`) : start.selection ? null : start.error;

  return (
    <>
      <Modal
        isOpen={open}
        onClose={onClose}
        closeButtonDisabled={busy}
        title={t("dialogTitle")}
        maxWidth="xl"
        className="flex max-h-[calc(100vh-2rem)] flex-col"
        footer={(
          <div className="flex items-center justify-end gap-3">
            <button type="button" onClick={onClose} disabled={busy} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">{tAll("common.actions.cancel")}</button>
            <button type="submit" form="new-assessment-form" disabled={busy || !active.length} className={primaryButtonClass}>{busy ? t("starting") : t("start")}</button>
          </div>
        )}
      >
        <form id="new-assessment-form" noValidate className="-my-1 min-h-0 space-y-5 overflow-y-auto py-1" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-slate-900">{t("model")}</legend>
            {active.length >= SEARCH_FROM && (
              <label className="relative mb-2 block">
                <span className="sr-only">{t("searchModels")}</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t("searchModels")}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
              </label>
            )}
            {!active.length ? (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{t("noModels")}</p>
            ) : !shown.length ? (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{t("noModelsMatch")}</p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {shown.map(model => (
                  <label key={model.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 transition ${model.id === modelId ? "border-indigo-500 bg-indigo-50/60" : "border-slate-200 hover:border-slate-300"}`}>
                    <input type="radio" name="model" value={model.id} checked={model.id === modelId} onChange={() => pickModel(model)} className="h-4 w-4 shrink-0 accent-indigo-600" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-semibold text-slate-950">{model.version != null ? t("modelVersion", { name: model.name, version: model.version }) : model.name}</span>
                      <span className="block text-xs text-slate-500">{t("modelMeta", { modules: model.moduleCount, questions: model.totalQuestions })}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          {administrator && (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold text-slate-900">{t("whoAnswers")}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <WhoOption value="me" who={who} onChange={setWho} icon={<User className="h-4 w-4" />} title={t("justMe")} hint={t("justMeHint")} />
                <WhoOption value="team" who={who} onChange={setWho} icon={<Users className="h-4 w-4" />} title={t("myTeam")}
                  hint={organizationName ? t("myTeamHint", { organization: organizationName }) : t("myTeamHintNoOrg")} />
              </div>
            </fieldset>
          )}

          {who === "team" && (
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-900">{t("name")}</span>
              <input value={teamName} maxLength={255} onChange={event => { setName(event.target.value); setNameEdited(true); }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </label>
          )}

          {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
        </form>
      </Modal>

      <DraftSelectionModal
        isOpen={start.selection !== null}
        modelName={start.selectedModel?.name ?? tAll("models.model")}
        activeVersion={start.selectedModel?.version}
        selection={start.selection}
        actionInProgress={start.actionInProgress}
        error={start.error}
        onClose={start.closeSelection}
        onContinueDraft={start.continueDraft}
        onStartNew={start.startNew}
      />
    </>
  );
}

function WhoOption({ value, who, onChange, icon, title, hint }: {
  value: Who; who: Who; onChange: (value: Who) => void; icon: ReactNode; title: string; hint: string;
}) {
  const checked = value === who;
  return (
    <label className={`flex cursor-pointer gap-3 rounded-lg border p-3.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-300 ${checked ? "border-indigo-500 bg-indigo-50/60" : "border-slate-200 hover:border-slate-300"}`}>
      <input type="radio" name="who" value={value} checked={checked} onChange={() => onChange(value)} className="sr-only" />
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${checked ? "bg-white text-indigo-700" : "bg-slate-100 text-slate-600"}`} aria-hidden="true">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-950">{title}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );
}
