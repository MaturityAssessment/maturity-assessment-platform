import { useTranslations } from "next-intl";
import type { MappingRule, MaturityLevel } from "@/api/types";
import { inputClass } from "./FormFields";
import { alignThresholds, setThresholdPercentage, thresholdPercentage, thresholdsMatchLevels } from "../model/mappingThresholds";

export default function MappingRuleField({
  idPrefix,
  levels,
  value,
  onChange,
}: {
  idPrefix: string;
  levels: MaturityLevel[];
  value: MappingRule[];
  onChange: (rules: MappingRule[]) => void;
}) {
  const t = useTranslations("editor");
  return (
    <fieldset id={`${idPrefix}-mapping-rules`} tabIndex={-1} className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 md:col-span-2 @lg:p-5">
      <legend className="sr-only">{t("maturityMapping")}</legend>
      <h4 className="text-sm font-semibold text-gray-900">{t("maturityThresholds")}</h4>
      <p className="mt-1 text-sm leading-6 text-gray-500">
        {t("mappingHelp")}
      </p>
      {!thresholdsMatchLevels(levels, value) && (
        <button type="button" className="mt-3 text-sm font-medium text-portal-700 underline"
          onClick={() => onChange(alignThresholds(levels, value))}>
          {t("matchThresholds")}
        </button>
      )}
      <div className="mt-4 divide-y divide-gray-100">
        {levels.map((level, index) => {
          const rule = value[index];
          return (
            <label key={level.number} className="grid grid-cols-[1.75rem_minmax(0,1fr)_5.5rem] items-center gap-3 py-3 text-sm font-medium text-gray-700">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-portal-50 text-xs font-semibold text-portal-800">{index + 1}</span>
              <span className="min-w-0 break-words">
                {level.name || t("unnamedLevel")}
                <span className="mt-0.5 block text-xs font-normal text-gray-400">{index === 0 ? t("startingLevel") : t("levelMinimum", { number: index + 1 })}</span>
              </span>
              <div className="relative">
                <input
                  id={`${idPrefix}-mapping-level-${level.number}`}
                  aria-label={t("levelMinimumScore", { number: index + 1 })}
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  disabled={index === 0 && rule?.minimumScore === 0}
                  className={`${inputClass} pr-8 disabled:bg-gray-50 disabled:text-gray-500`}
                  value={thresholdPercentage(rule)}
                  onChange={(event) => {
                    const percentage = event.target.value === "" ? NaN : Number(event.target.value);
                    onChange(setThresholdPercentage(levels, value, index, percentage));
                  }}
                />
                <span className="pointer-events-none absolute right-3 top-3 text-sm text-gray-400">
                  %
                </span>
              </div>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
