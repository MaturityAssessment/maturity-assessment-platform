import { useTranslations } from "next-intl";
import type { AggregationRule } from "@/api/types";
import { inputClass, labelClass } from "./FormFields";

type Thresholds = { minimumCoverage: number; minimumIncludedCount: number };

export default function CompletionThresholdFields({
  idPrefix, aggregationRule, isPractice, minimumCoverage, minimumIncludedCount, onChange,
}: Thresholds & {
  idPrefix: string;
  aggregationRule: AggregationRule;
  isPractice: boolean;
  onChange: (thresholds: Thresholds) => void;
}) {
  const t = useTranslations("editor");
  const weighted = aggregationRule === "WEIGHTED_AVERAGE";
  return <section aria-labelledby={`${idPrefix}-thresholds-title`} className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
    <h3 id={`${idPrefix}-thresholds-title`} className="text-base font-semibold text-gray-950">{t("completionThresholds")}</h3>
    <p className="mt-1 text-sm leading-6 text-gray-500">{t("completionHelp")}</p>
    <div className="mt-5 grid gap-5 sm:grid-cols-2">
      <label className={labelClass} htmlFor={`${idPrefix}-minimum-included-count`}>
        {t("minimumIncluded")}
        <input id={`${idPrefix}-minimum-included-count`} type="number" min={0} max={100} step="any" className={inputClass}
          value={Number.isFinite(minimumIncludedCount) ? minimumIncludedCount : ""}
          aria-describedby={`${idPrefix}-count-help`}
          onChange={event => onChange({ minimumCoverage, minimumIncludedCount: event.target.valueAsNumber })} />
        <span id={`${idPrefix}-count-help`} className="text-xs font-normal leading-5 text-gray-500">
          {isPractice ? t("includedQuestionHelp") : t("includedChildHelp")}
        </span>
      </label>
      <label className={labelClass} htmlFor={`${idPrefix}-minimum-coverage`}>
        {t("minimumCoverage")}
        <input id={`${idPrefix}-minimum-coverage`} type="number" min={0} max={100} step="any" disabled={!weighted}
          className={`${inputClass} disabled:bg-slate-100 disabled:text-gray-400`}
          value={Number.isFinite(minimumCoverage) ? minimumCoverage : ""}
          aria-describedby={`${idPrefix}-coverage-help`}
          onChange={event => onChange({ minimumCoverage: event.target.valueAsNumber, minimumIncludedCount })} />
        <span id={`${idPrefix}-coverage-help`} className="text-xs font-normal leading-5 text-gray-500">
          {weighted ? t("coverageWeightedHelp") : t("coverageOtherHelp")}
        </span>
      </label>
    </div>
    <p className="mt-4 text-xs leading-5 text-gray-500">{t("thresholdEquality")}</p>
  </section>;
}
