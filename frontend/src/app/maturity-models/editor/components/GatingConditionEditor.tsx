import { useTranslations } from "next-intl";
import type { RuleChildType } from "../model/ruleMessages";
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";
import { PlusIcon, TrashIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import type { GatingChildCondition, GatingComparison, GatingField, GatingOperand, GatingOperator } from "@/api/types";
import type { GatingChildOption } from "../model/conditionalGating";
import { emptySelectionDescription, operatorNames, quantifierNames } from "../model/gatingRuleLabels";
import { inputClass as baseInputClass } from "./FormFields";

const inputClass = `${baseInputClass} !mt-0 min-h-11 rounded-lg border-gray-200 shadow-none`;
const labelClass = "block min-w-0 space-y-2 text-xs font-medium text-gray-600";
const removeClass = "shrink-0 rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600";
const comparison = (): GatingComparison => ({ kind: "comparison", field: "score", operator: "<", right: { kind: "literal", value: 0.7 } });
function LiteralInput({ value, onChange, field, operator, selected }: { value: unknown; onChange: (value: unknown) => void; field: GatingField; operator: GatingOperator; selected: GatingChildOption[] }) {
  const t = useTranslations("editor");
  const q = selected[0]?.question;
  const na = !!value && typeof value === "object" && !Array.isArray(value) && "notApplicable" in value;
  const options = selected.flatMap(child => child.question?.choices?.map(choice => ({ id: choice.id ?? "", label: `${choice.label}${selected.length > 1 ? ` (${child.code})` : ""}` })) ?? []);
  let control;
  if (field === "state") control = <select aria-label={t("stateValue")} className={inputClass} value={String(value)} onChange={e => onChange(e.target.value)}>{["computed", "withheld", "flagForReview", ...(q ? ["unanswered", "unscored"] : [])].map(state => <option key={state} value={state}>{t(`gateState_${state}` as "gateState_computed")}</option>)}</select>;
  else if (field === "answered" || field === "answer" && q?.type === "boolean") control = <select aria-label={t("answerValue")} className={inputClass} disabled={na} value={String(value)} onChange={e => onChange(e.target.value === "true")}><option value="true">{field === "answered" ? t("answerAnswered") : t("booleanYes")}</option><option value="false">{field === "answered" ? t("answerUnanswered") : t("booleanNo")}</option></select>;
  else if (field === "answer" && ["multiple_choice", "multiple_selection"].includes(q?.type ?? "")) {
    const multiple = operator === "containsAny" || operator === "containsAll";
    control = <select aria-label={t("answerOption")} multiple={multiple} disabled={na} className={inputClass} value={multiple ? Array.isArray(value) ? value as string[] : [] : typeof value === "string" ? value : ""} onChange={e => onChange(multiple ? Array.from(e.target.selectedOptions, option => option.value) : e.target.value)}>{!multiple && <option value="">{t("selectAnswer")}</option>}{options.map((option, i) => <option key={`${option.id}-${i}`} value={option.id}>{option.label}</option>)}</select>;
  } else if (field === "answer" && q?.type === "open_answer") control = <input aria-label={t("answerText")} disabled={na} className={inputClass} value={typeof value === "string" ? value : ""} onChange={e => onChange(e.target.value)} />;
  else control = <input aria-label={t("numericValue")} type="number" disabled={na} className={inputClass} step={field === "answer" ? 1 : "any"} min={field === "answer" ? q?.type === "likert" ? 1 : q?.rangeMin : 0} max={field === "score" ? 100 : field === "answer" ? q?.type === "likert" ? q.scalePointCount : q?.rangeMax : 100} value={typeof value === "number" && Number.isFinite(value) ? field === "score" ? Number((value * 100).toFixed(8)) : value : ""} onChange={e => onChange(field === "score" ? e.target.valueAsNumber / 100 : e.target.valueAsNumber)} />;
  return <div className="space-y-2">{control}{field === "state" && value === "computed" && <p className="text-xs font-normal leading-4 text-gray-500">{t("includesFlagged")}</p>}{field === "answer" && selected.length > 0 && selected.every(child => child.question?.allowNotApplicable) && <label className="flex items-center gap-2 text-xs font-normal text-gray-500"><input type="checkbox" checked={na} onChange={e => onChange(e.target.checked ? { notApplicable: true } : q?.type === "boolean" ? true : "")} />{t("compareNA")}</label>}</div>;
}

function ReferenceField({ code, options, childType, onChange }: { code: string; options: GatingChildOption[]; childType: RuleChildType; onChange: (code: string) => void }) {
  const t = useTranslations("editor");
  const selected = options.find(option => option.code === code);
  return <div className="mt-4 space-y-2 border-t border-gray-200/70 pt-4">
    <p className="text-xs font-medium text-gray-500">{t("referenceChild", { childType })}</p>
    <Listbox value={code} onChange={onChange}>
      <ListboxButton aria-label={t("referenceChild", { childType })} className={`${inputClass} flex items-center justify-between gap-3 text-left`}>
        <span className="min-w-0"><span className={`block text-sm font-medium ${selected ? "text-gray-900" : "text-red-700"}`}>{selected?.name || (selected ? t("unnamedElement") : t("chooseReference"))}</span><span className="mt-1 block break-all font-mono text-xs leading-5 text-gray-500">{code || t("selectElement")}</span></span>
        <ChevronDownIcon className="h-4 w-4 shrink-0 text-gray-400" />
      </ListboxButton>
      <ListboxOptions anchor="bottom start" className="z-[60] max-h-72 w-[var(--button-width)] overflow-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl [--anchor-gap:6px] focus:outline-none">
        {options.map(option => <ListboxOption key={option.code} value={option.code} className="cursor-pointer rounded-lg px-3 py-2.5 data-[focus]:bg-portal-50 data-[selected]:bg-portal-50/60">
          <span className="block text-sm font-medium text-gray-900">{option.name || t("unnamedElement")}</span><span className="mt-0.5 block break-all font-mono text-xs leading-5 text-gray-500">{option.code}</span>
        </ListboxOption>)}
      </ListboxOptions>
    </Listbox>
  </div>;
}


export type ConditionPart = "selection" | "match" | "comparisons";
export default function GatingConditionEditor({ condition, part, childOptions: options, childType, groupIndex = 0, legacyState = false, onChange }: {
  condition: GatingChildCondition;
  part: ConditionPart;
  childOptions: GatingChildOption[];
  childType: RuleChildType;
  groupIndex?: number;
  legacyState?: boolean;
  onChange: (condition: GatingChildCondition) => void;
}) {
  const t = useTranslations("editor");
  const c = groupIndex;
  const selected = condition.selection.codes ? options.filter(option => condition.selection.codes!.includes(option.code)) : options;
  const comparisons = condition.where.conditions;
  const updateComparison = (index: number, next: GatingComparison) => onChange({
    ...condition, where: { kind: "and", conditions: comparisons.map((old, i) => i === index ? next : old) },
  });
  if (legacyState && part === "selection") return <p className="text-sm text-gray-600">{t("legacySelection", { childType })}</p>;
  if (legacyState && part === "comparisons") return <label className={labelClass}>{t("gateField_state")}
    <select className={inputClass} aria-label={t("stateValue")} value={String(comparisons[0].right.kind === "literal" ? comparisons[0].right.value : "computed")}
      onChange={event => onChange({ ...condition, where: { kind: "and", conditions: [{ kind: "comparison", field: "state", operator: "is", right: { kind: "literal", value: event.target.value } }] } })}>
      <option value="computed">{t("gateState_computed")}</option><option value="withheld">{t("gateState_withheld")}</option>
    </select><span className="block text-xs text-gray-500">{t("computedHelp")}</span>
  </label>;
  if (part === "selection") return <div className="space-y-3">
                <label className={labelClass}>{t("selectionQuestion", { childType })}
                  <select aria-label={t("conditionSelection", { number: c + 1 })} className={inputClass} value={condition.selection.codes ? "specific" : "all"} onChange={event => onChange({ ...condition, selection: event.target.value === "all" ? {} : { codes: [] } })}><option value="all">{t("allVisible", { childType })}</option><option value="specific">{t("selectedChildren", { childType })}</option></select>
                </label>

              {condition.selection.codes && <fieldset className="space-y-2"><legend className="mb-2 text-xs font-medium text-gray-500">{t("selectChildren", { childType, count: condition.selection.codes.length })}</legend><div className="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-1">
                {options.map(option => <label key={option.code} className={`flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5 ${condition.selection.codes!.includes(option.code) ? "bg-portal-50/70" : "hover:bg-gray-50"}`}><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 rounded border-gray-300 accent-portal-600" checked={condition.selection.codes!.includes(option.code)} onChange={event => onChange({ ...condition, selection: { codes: event.target.checked ? [...condition.selection.codes!, option.code] : condition.selection.codes!.filter(code => code !== option.code) } })} /><span className="min-w-0"><span className="block text-sm font-medium text-gray-800">{option.name || t("unnamedElement")}</span><span className="mt-0.5 block break-all font-mono text-xs leading-5 text-gray-500">{option.code}</span></span></label>)}
              </div></fieldset>}
              {condition.selection.codes?.filter(code => !options.some(option => option.code === code)).map(code => <p key={code} className="break-all text-sm text-red-700">{t("missingReference", { code })} <button type="button" className="underline" onClick={() => onChange({ ...condition, selection: { codes: condition.selection.codes!.filter(candidate => candidate !== code) } })}>{t("removeReference")}</button></p>)}
              {!options.length ? <p className="text-xs text-gray-600">{t("addChildrenFirst", { childType })}</p> : !selected.length && <p className="text-xs text-gray-600">{t("selectChildFirst", { childType })}</p>}

    <p className="text-xs text-gray-500">{t("visibleElementsHelp")}</p>
  </div>;
  if (part === "match") return <div className="space-y-3">
    <label className={labelClass}>{t("howManyComparisons")}
      <select aria-label={t("conditionMatch", { number: c + 1 })} className={inputClass} value={condition.quantifier} onChange={event => onChange({ ...condition, quantifier: event.target.value as GatingChildCondition["quantifier"] })}>
        {quantifierNames.map(value => <option key={value} value={value}>{t(`gateQuantifier_${value}`)}</option>)}
      </select>
    </label>
    <p className="text-xs leading-5 text-gray-500">{emptySelectionDescription(condition.quantifier, childType, t)}</p>
  </div>;
  return <div className="space-y-3">
    <p className="text-xs text-gray-500">{t("sameChildHelp", { childType })}</p>
                {condition.where.conditions.map((item, p) => {
                  const fields: GatingField[] = options[0]?.question ? ["score", "state", "answer", "answered"] : ["score", "state", "coverage", "includedCount"];
                  const questionType = selected[0]?.question?.type;
                  const operators: GatingOperator[] = item.field === "answer" && questionType === "multiple_selection" ? ["contains", "containsAny", "containsAll", ...(selected.every(option => option.question?.allowNotApplicable) ? ["==", "!="] as GatingOperator[] : [])] : item.field === "answer" && ["boolean", "multiple_choice", "open_answer"].includes(questionType ?? "") ? ["==", "!="] : item.field === "state" ? ["is", "isNot"] : item.field === "answered" ? ["==", "!="] : ["<", "<=", "==", "!=", ">=", ">"];
                  const numeric = ["score", "coverage", "includedCount"].includes(item.field);
                  return <div key={p}>
                    {p > 0 && <p className="mb-3 ml-3 text-[10px] font-semibold tracking-widest text-gray-400">{t("and")}</p>}
                    <div role="group" aria-label={t("conditionComparison", { number: c + 1, comparison: p + 1 })} className="rounded-xl bg-slate-50 p-3.5 sm:p-4">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="mr-auto text-xs font-medium text-gray-500">{t("comparisonNumber", { number: p + 1 })}</span>
                        {numeric && <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5" role="group" aria-label={t("comparisonTarget", { number: p + 1 })}>
                          {(["literal", "field"] as const).map(kind => <button key={kind} type="button" aria-pressed={item.right.kind === kind} className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 ${item.right.kind === kind ? "bg-portal-50 text-portal-700" : "text-gray-500 hover:text-gray-900"}`} onClick={() => {
                            if (item.right.kind === kind) return;
                            updateComparison(p, { ...item, right: kind === "field" ? { kind: "field", code: options[0]?.code ?? "", field: item.field as "score" | "coverage" | "includedCount" } : { kind: "literal", value: item.field === "score" ? 0.7 : 70 } });
                          }}>{kind === "literal" ? t("literalValue") : t("anotherChild", { childType })}</button>)}
                        </div>}
                        {condition.where.conditions.length > 1 && <button type="button" aria-label={t("removeConditionComparison", { number: c + 1, comparison: p + 1 })} title={t("removeComparison")} className={removeClass} onClick={() => onChange({ ...condition, where: { kind: "and", conditions: condition.where.conditions.filter((_, i) => i !== p) } })}><TrashIcon className="h-4 w-4" /></button>}
                      </div>
                      <div className={`grid items-start gap-3 ${item.right.kind === "field" ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
                        <label className={labelClass}>{t("property")}
                          <select aria-label={t("comparisonProperty", { number: c + 1, comparison: p + 1 })} className={inputClass} value={item.field} onChange={event => {
                            const field = event.target.value as GatingField, q = selected[0]?.question;
                            const answer = q?.type === "boolean" ? true : q?.type === "multiple_choice" || q?.type === "multiple_selection" ? q.choices?.[0]?.id ?? "" : q?.type === "likert" ? 1 : ["numeric", "percentage"].includes(q?.type ?? "") ? q?.rangeMin ?? 0 : "";
                            updateComparison(p, { kind: "comparison", field, operator: field === "state" ? "is" : field === "answer" && q?.type === "multiple_selection" ? "contains" : "==", right: { kind: "literal", value: field === "state" ? "computed" : field === "answered" ? true : field === "answer" ? answer : field === "score" ? 0.7 : 70 } });
                          }}>{fields.map(field => <option key={field} value={field}>{t(`gateField_${field}`)}</option>)}</select>
                        </label>
                        <label className={labelClass}>{t("comparison")}
                          <select aria-label={t("comparisonOperator", { number: c + 1, comparison: p + 1 })} className={inputClass} value={item.operator} onChange={event => updateComparison(p, { ...item, operator: event.target.value as GatingOperator })}>{!operators.includes(item.operator) && <option value={item.operator}>{t("invalidComparison", { operator: t(`gateOperator_${operatorNames[item.operator]}`) })}</option>}{operators.map(operator => <option key={operator} value={operator}>{t(`gateOperator_${operatorNames[operator]}`)}</option>)}</select>
                        </label>
                        {item.right.kind === "literal" && <div className={labelClass}><span>{item.field === "score" ? t("valuePercent") : ["coverage", "includedCount"].includes(item.field) ? t("valuePercent") : t("value")}</span><LiteralInput key={`${item.field}:${item.operator}`} field={item.field} operator={item.operator} selected={selected} value={item.right.value} onChange={newValue => updateComparison(p, { ...item, right: { kind: "literal", value: newValue } as GatingOperand })} /></div>}
                      </div>
                      {item.right.kind === "field" && <ReferenceField code={item.right.code} options={options} childType={childType} onChange={code => updateComparison(p, { ...item, right: { kind: "field", code, field: item.field as "score" | "coverage" | "includedCount" } })} />}
                    </div>
                  </div>;
                })}
                <button type="button" disabled={comparisons.length >= 50} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold text-portal-600 transition hover:bg-portal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-portal-400 disabled:opacity-50" onClick={() => onChange({ ...condition, where: { kind: "and", conditions: [...comparisons, comparison()] } })}><PlusIcon className="h-3.5 w-3.5" />{comparisons.length ? t("addGroupComparison") : t("addFirstComparison")}</button>

  </div>;
}
