import { useTranslations } from "next-intl";
import type { AggregationRule } from "@/api/types";
import { inputClass, labelClass } from "./FormFields";

const AGGREGATION_RULES: AggregationRule[] = ["AVERAGE", "WEIGHTED_AVERAGE", "MINIMUM", "MAXIMUM", "SUM", "MEDIAN"];

export default function AggregationRuleField({
  id,
  label,
  value,
  onChange,
  cards = false,
}: {
  id: string;
  label?: string;
  value: AggregationRule;
  onChange: (rule: AggregationRule) => void;
  cards?: boolean;
}) {
  const t = useTranslations("editor");
  const title = label ?? t("aggregationRule");
  if (cards) {
    return (
      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-gray-900">{title}</legend>
        <div className="grid gap-3 @lg:grid-cols-2">
          {AGGREGATION_RULES.map((rule) => (
            <label key={rule} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-portal-400 ${value === rule ? "border-portal-500 bg-portal-50/60" : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"}`}>
              <input
                type="radio"
                name={id}
                value={rule}
                checked={value === rule}
                onChange={() => onChange(rule)}
                className="mt-0.5 h-4 w-4 shrink-0 border-gray-300 text-portal-600 focus:ring-portal-400"
              />
              <span>
                <span className="block text-sm font-semibold text-gray-900">{t(`aggregation_${rule}`)}</span>
                <span className="mt-1 block text-xs leading-5 text-gray-500">{t(`aggregationHelp_${rule}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <label className={labelClass} htmlFor={id}>
      {title}
      <select
        id={id}
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value as AggregationRule)}
      >
        {AGGREGATION_RULES.map((rule) => (
          <option key={rule} value={rule}>
            {t(`aggregation_${rule}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
