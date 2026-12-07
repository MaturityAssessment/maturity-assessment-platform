import { useTranslations, useFormatter } from "next-intl";
import { useState } from "react";
import type { ModelEditorQuestion } from "@/api/types";
import { acceptedValueLabel, type AcceptedValue } from "../model/questionBranchingEditor";
import { inputClass, labelClass } from "./FormFields";

const same = (a: AcceptedValue, b: AcceptedValue) => JSON.stringify(a) === JSON.stringify(b);
export const branchingActionClass = "rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-portal-400 disabled:cursor-not-allowed disabled:opacity-40";

export default function BranchingAcceptedAnswers({ parent, values, onChange }: {
  parent: ModelEditorQuestion; values: AcceptedValue[]; onChange: (values: AcceptedValue[]) => void;
}) {
  const t = useTranslations("editor");
  const format = useFormatter();
  const number = (value: number) => format.number(value, { maximumFractionDigits: 8 });
  const [draft, setDraft] = useState("");
  const options: Array<{ value: AcceptedValue; label: string }> = parent.type === "boolean"
    ? [{ value: true, label: t("booleanYes") }, { value: false, label: t("booleanNo") }]
    : parent.type === "multiple_choice" || parent.type === "multiple_selection"
      ? (parent.choices ?? []).filter(choice => choice.id).map(choice => ({ value: choice.id!, label: choice.label || t("untitledOption") }))
      : parent.type === "likert"
        ? Array.from({ length: Math.min(100, Math.max(0, parent.scalePointCount || 0)) }, (_, index) => ({ value: index + 1, label: number(index + 1) })) : [];
  const freeEntry = ["numeric", "percentage", "open_answer"].includes(parent.type);
  if (parent.allowNotApplicable) options.push({ value: { notApplicable: true }, label: t("notApplicableFull") });
  const toggle = (value: AcceptedValue) => onChange(values.some(item => same(item, value)) ? values.filter(item => !same(item, value)) : [...values, value]);
  const numericDraft = Number(draft);
  const draftValid = parent.type === "open_answer" ? Boolean(draft.trim())
    : Boolean(draft.trim()) && Number.isInteger(numericDraft) && numericDraft >= parent.rangeMin && numericDraft <= parent.rangeMax;
  const value = parent.type === "open_answer" ? draft : numericDraft;
  const add = () => { if (draftValid && !values.some(item => same(item, value))) { onChange([...values, value]); setDraft(""); } };
  return <fieldset className="mt-3 min-w-0 space-y-2">
    <legend className="text-xs font-semibold text-gray-700">{t("acceptedAnswers")}</legend>
    <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
      {options.map(option => <label key={JSON.stringify(option.value)} className="flex min-w-0 items-start gap-2 rounded-md border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800">
        <input type="checkbox" checked={values.some(item => same(item, option.value))} onChange={() => toggle(option.value)} className="mt-0.5 rounded border-gray-300 text-portal-600" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{option.label}</span>
      </label>)}
    </div>
    {values.filter(item => !options.some(option => same(option.value, item))).map(item => <div key={JSON.stringify(item)} className="flex items-center justify-between gap-2 rounded border border-gray-200 bg-white px-3 py-2 text-sm">
      <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{acceptedValueLabel(item, parent, t, number)}{!freeEntry && t("answerUnavailable")}</span>
      <button type="button" className={branchingActionClass} onClick={() => toggle(item)} aria-label={t("removeAcceptedAnswer", { answer: acceptedValueLabel(item, parent, t, number) })}>{t("remove")}</button>
    </div>)}
    {freeEntry && <div className="flex flex-wrap items-end gap-2">
      <label className={`${labelClass} min-w-0 flex-1`}>{parent.type === "open_answer" ? t("exactAnswer") : t("wholeNumber", { min: number(parent.rangeMin), max: number(parent.rangeMax) })}
        <input className={inputClass} type={parent.type === "open_answer" ? "text" : "number"} value={draft}
          min={parent.rangeMin} max={parent.rangeMax} step={1} maxLength={10000}
          onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); add(); } }} />
      </label>
      <button type="button" className={branchingActionClass} disabled={!draftValid || values.some(item => same(item, value)) || values.length >= 1000} onClick={add}>{t("addAnswer")}</button>
    </div>}
    <p className="text-xs leading-5 text-gray-500">{parent.type === "multiple_selection"
      ? t("multipleAcceptedHelp")
      : parent.type === "open_answer" ? t("textAcceptedHelp")
        : t("anyAcceptedHelp")}</p>
    {!values.length && <p role="alert" className="text-xs text-red-600">{t("acceptedAnswerRequired")}</p>}
  </fieldset>;
}
