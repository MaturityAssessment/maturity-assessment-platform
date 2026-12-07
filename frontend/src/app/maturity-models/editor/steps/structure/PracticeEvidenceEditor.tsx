import { useTranslations } from "next-intl";
import type { EvidenceRequirement, ModelEditorQuestion } from "@/api/types";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { inputClass, labelClass } from "../../components/FormFields";
import { TEXT_LIMITS } from "@/config/textLimits";
import { EVIDENCE_AGE_DEFAULTS, effectiveMaxAgeDays } from "@/app/assessment/evidenceLifecycle";

export default function PracticeEvidenceEditor({ requirements, questions = [], onChange }: {
  requirements: EvidenceRequirement[];
  questions?: ModelEditorQuestion[];
  onChange: (requirements: EvidenceRequirement[]) => void;
}) {
  const t = useTranslations("editor");
  const update = (index: number, patch: Partial<EvidenceRequirement>) =>
    onChange(requirements.map((item, i) => i === index ? { ...item, ...patch } : item));
  return <div className="space-y-4">
    <p className="text-sm leading-6 text-slate-600">{t("evidenceHelp")}</p>
    {!requirements.length && <p className="rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("evidenceEmpty")}</p>}
    {requirements.map((item, index) => {
      const frequency = item.frequency ?? "adhoc";
      const defaultAge = EVIDENCE_AGE_DEFAULTS[frequency];
      const age = effectiveMaxAgeDays(item);
      const custom = item.maxAgeDays != null;
      return <fieldset key={item.code} className="@container space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <legend className="px-1 text-sm font-semibold text-slate-800">{t("evidenceNumber", { number: index + 1 })}</legend>
      <label className={labelClass}>{t("name")} <span aria-hidden="true">*</span>
        <input className={inputClass} value={item.name} required maxLength={TEXT_LIMITS.name}
          placeholder={t("evidenceNamePlaceholder")} onChange={event => update(index, { name: event.target.value })} />
      </label>
      <label className={labelClass}>{t("acceptanceCriteria")} <span className="font-normal text-slate-400">{t("optionalParen")}</span>
        <textarea className={inputClass} rows={3} value={item.instructions} maxLength={TEXT_LIMITS.evidenceDescription}
          placeholder={t("acceptancePlaceholder")}
          onChange={event => update(index, { instructions: event.target.value })} />
        <span className="text-xs font-normal text-slate-500">{t("acceptanceHelp")}</span>
      </label>
      <section aria-label={t("evidenceVisibilityNumber", { number: index + 1 })} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <label className={labelClass}>{t("evidenceVisibility")}
          <select className={inputClass} value={item.questionCodes == null ? "practice" : "questions"}
            onChange={event => update(index, { questionCodes: event.target.value === "practice" ? undefined : [] })}>
            <option value="practice">{t("wholePractice")}</option><option value="questions">{t("linkQuestions")}</option>
          </select>
        </label>
        {item.questionCodes != null && <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-semibold text-slate-700">{t("evidenceQuestionsHelp")}</legend>
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {questions.map(question => <label key={question.clientKey} className="flex items-start gap-2 rounded-md border border-slate-200 bg-white p-2 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5 rounded border-gray-300 text-portal-600"
                checked={item.questionCodes!.some(code => code.toLowerCase() === question.code.toLowerCase())}
                onChange={event => update(index, { questionCodes: event.target.checked ? [...item.questionCodes!, question.code]
                  : item.questionCodes!.filter(code => code.toLowerCase() !== question.code.toLowerCase()) })} />
              <span className="min-w-0 [overflow-wrap:anywhere]"><span className="font-mono text-xs">{question.code}</span> — {question.text || t("questionUntitled")}</span>
            </label>)}
          </div>
          {item.questionCodes.filter(code => !questions.some(question => question.code.toLowerCase() === code.toLowerCase())).map(code =>
            <p key={code} role="alert" className="text-xs text-red-600">{t("missingQuestion", { code })} <button type="button" className="ml-2 underline"
              onClick={() => update(index, { questionCodes: item.questionCodes!.filter(candidate => candidate !== code) })}>{t("removeLink")}</button></p>)}
          {!item.questionCodes.length && <p role="alert" className="text-xs text-red-600">{t("selectQuestion")}</p>}
        </fieldset>}
        <p className="text-xs leading-5 text-slate-500">{item.questionCodes == null ? t("evidenceWholeHelp")
          : t("evidenceLinkedHelp")}</p>
      </section>
      <section aria-label={t("evidenceFreshnessNumber", { number: index + 1 })} className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t("freshness")}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">{t("ageHelp")}</p>
        </div>
        <div className="grid gap-4 @lg:grid-cols-2">
          <label className={labelClass}>{t("frequency")}
            <select className={inputClass} value={frequency}
              onChange={event => update(index, { frequency: event.target.value as EvidenceRequirement["frequency"] })}>
              <option value="adhoc">{t("adhoc")}</option>
              <option value="monthly">{t("monthly")}</option>
              <option value="quarterly">{t("quarterly")}</option>
              <option value="yearly">{t("yearly")}</option>
            </select>
            <span className="mt-1 block text-xs font-normal text-slate-500">{defaultAge == null ? t("noDefaultExpiry") : t("defaultExpiry", { days: defaultAge })}</span>
          </label>
          <label className={labelClass}>{t("customAge")} <span className="font-normal text-slate-400">{t("optionalParen")}</span>
            <div className="relative">
              <input type="number" min={0} max={2147483647} step={1} className={`${inputClass} pr-14`}
                value={item.maxAgeDays ?? ""} placeholder={t("agePlaceholder")}
                onChange={event => update(index, { maxAgeDays: event.target.value === "" ? null : Number(event.target.value) })} />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center pt-1 text-xs font-normal text-slate-500">{t("days")}</span>
            </div>
            <span className="mt-1 block text-xs font-normal text-slate-500">{t("emptyAgeHelp")}</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3" aria-live="polite">
          <div>
            <p className="text-sm font-medium text-slate-800">{age == null ? t("noExpiry") : age === 0 ? t("outdatedNextDay") : t("outdatedAfter", { days: age })}</p>
            <p className="mt-0.5 text-xs text-slate-500">{custom ? t("customAge") : t("frequencyDefault")} · {t("freshnessWarningHelp")}</p>
          </div>
          {custom && <button type="button" className="rounded px-1 py-1 text-xs font-medium text-portal-700 hover:underline focus-visible:outline-portal-600"
            onClick={() => update(index, { maxAgeDays: null })}>{defaultAge == null ? t("removeAge") : t("useDefaultAge", { days: defaultAge })}</button>}
        </div>
      </section>
      <div className="grid items-end gap-4 @lg:grid-cols-2">
        <label className={labelClass}>{t("acceptedFormats")}
          <select className={inputClass} value={item.format} onChange={event => update(index, { format: event.target.value as EvidenceRequirement["format"] })}>
            <option value="FILE_OR_URL">{t("filesLinks")}</option><option value="FILE">{t("files")}</option>
            <option value="URL">{t("links")}</option><option value="ANY">{t("filesLinksNotes")}</option>
          </select>
        </label>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 py-2 text-sm text-slate-700"><input type="checkbox" checked={item.required}
          onChange={event => update(index, { required: event.target.checked })} />{t("requiredSubmission")}</label>
      </div>
      <div className="flex justify-end border-t border-slate-100 pt-3">
        <button type="button" className="inline-flex items-center gap-2 rounded px-2 py-1 text-xs text-red-700 hover:bg-red-50"
          aria-label={t("removeEvidence", { name: item.name || t("evidenceNumber", { number: index + 1 }) })}
          onClick={() => onChange(requirements.filter((_, i) => i !== index))}><TrashIcon className="h-4 w-4" />{t("remove")}</button>
      </div>
    </fieldset>;
    })}
    <button type="button" disabled={requirements.length >= 50} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-50"
      onClick={() => onChange([...requirements, { code: `E_${crypto.randomUUID()}`, name: "", instructions: "", required: true, format: "FILE_OR_URL" }])}>
      <PlusIcon className="h-4 w-4" />{t("addEvidence")}
    </button>
  </div>;
}
