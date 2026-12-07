import { useTranslations, useFormatter } from "next-intl";
import { FlaskConical, Plus, Trash2 } from "lucide-react";
import type { MaturityModelEditorDocument, ModelEditorDimension } from "@/api/types";
import { Card, inputClass } from "../components/FormFields";
import AggregationRuleField from "../components/AggregationRuleField";
import ChildWeightField from "../components/ChildWeightField";
import { TEXT_LIMITS } from "@/config/textLimits";
import { defaultMappingRules } from "../model/editorDocument";
import { removeWorkbookLevelSource } from "../model/editorImport";
import { updateDimension } from "../model/editorMutations";
import {
  alignThresholds,
  sameThresholds,
  setThresholdPercentage,
  thresholdExample,
  thresholdPercentage,
  thresholdsAreValid,
} from "../model/mappingThresholds";

const MIN_LEVELS = 2;
const MAX_LEVELS = 12;

export default function ScaleStep({
  document,
  onChange,
}: {
  document: MaturityModelEditorDocument;
  onChange: (document: MaturityModelEditorDocument) => void;
}) {
  const t = useTranslations("editor");
  const format = useFormatter();
  const updateLevel = (
    index: number,
    field: "name" | "description",
    value: string
  ) => {
    onChange({
      ...document,
      levels: document.levels.map((level, levelIndex) =>
        levelIndex === index ? { ...level, [field]: value } : level
      ),
    });
  };

  const removeLevel = (removedIndex: number) => {
    const levels = document.levels
      .filter((_, index) => index !== removedIndex)
      .map((level, index) => ({ ...level, number: index + 1 }));
    onChange({
      ...document,
      levels,
      workbookSources: removeWorkbookLevelSource(document.workbookSources, removedIndex),
      targetProfiles: document.targetProfiles ? { ...document.targetProfiles, profiles: document.targetProfiles.profiles.map(profile => ({ ...profile, expectedLevel: profile.expectedLevel == null ? null : profile.expectedLevel === removedIndex + 1 ? -1 : profile.expectedLevel > removedIndex + 1 ? profile.expectedLevel - 1 : profile.expectedLevel })) } : null,
      dimensions: document.dimensions.map((dimension) => ({
        ...dimension,
        mappingRules: dimension.mappingRules
          .filter((_, index) => index !== removedIndex)
          .map((rule, index) => ({
            levelNumber: index + 1,
            minimumScore: index === 0 ? 0 : rule.minimumScore,
          })),
      })),
    });
  };

  const addLevel = () => {
    const levelCount = document.levels.length + 1;
    onChange({
      ...document,
      levels: [
        ...document.levels,
        { number: levelCount, name: "", description: "" },
      ],
      dimensions: document.dimensions.map((dimension) => {
        const previous = dimension.mappingRules.at(-1)?.minimumScore ?? 0;
        const mappingRules = previous < 1
          ? [
              ...dimension.mappingRules,
              {
                levelNumber: levelCount,
                minimumScore: previous + (1 - previous) / 2,
              },
            ]
          : defaultMappingRules(levelCount);
        return { ...dimension, mappingRules };
      }),
    });
  };

  const setDimension = (dimension: ModelEditorDimension) =>
    onChange(updateDimension(document, dimension.clientKey, dimension));

  const weightTotal = document.dimensions.reduce((sum, dimension) => sum + (Number.isFinite(dimension.weight) && dimension.weight > 0 ? dimension.weight : 0), 0);
  const first = document.dimensions[0];
  const canCopyFirst = Boolean(first) && document.dimensions.length > 1 &&
    thresholdsAreValid(document.levels, first.mappingRules) &&
    document.dimensions.some((dimension) => !sameThresholds(dimension.mappingRules, first.mappingRules));
  const exampleDimension = document.dimensions.find((dimension) => thresholdsAreValid(document.levels, dimension.mappingRules));
  const example = exampleDimension ? thresholdExample(exampleDimension.mappingRules) : null;
  const percent = (value: number) => format.number(value / 100, { style: "percent", maximumFractionDigits: 1 });

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <h1 className="sr-only">{t("scaleStep")}</h1>
      <Card title={t("levelsTitle")} description={t("levelsHelp")}>
        <ol className="space-y-2">
          {document.levels.map((level, index) => (
            <li
              key={index}
              className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-x-3 gap-y-2 rounded-lg border border-slate-200 p-2.5 sm:grid-cols-[2.25rem_13rem_minmax(0,1fr)_2.25rem]"
            >
              <span aria-hidden="true" className="grid size-9 place-items-center rounded-lg bg-portal-900 text-[15px] font-bold text-white">
                {format.number(index + 1)}
              </span>
              <input
                id={`level-${index}-name`}
                aria-label={t("levelName", { number: index + 1 })}
                className={`${inputClass} mt-0 h-10 font-semibold`}
                value={level.name}
                maxLength={TEXT_LIMITS.name}
                placeholder={t("levelNamePlaceholder")}
                onChange={(event) =>
                  updateLevel(index, "name", event.target.value)
                }
              />
              <input
                id={`level-${index}-description`}
                aria-label={t("levelDescription", { number: index + 1 })}
                className={`${inputClass} col-span-full mt-0 h-10 sm:order-none sm:col-span-1`}
                value={level.description ?? ""}
                maxLength={TEXT_LIMITS.description}
                placeholder={t("optionalDescription")}
                onChange={(event) =>
                  updateLevel(index, "description", event.target.value)
                }
              />
              <button
                type="button"
                aria-label={t("removeLevel", { number: index + 1 })}
                title={t("removeLevel", { number: index + 1 })}
                disabled={document.levels.length <= MIN_LEVELS}
                onClick={() => removeLevel(index)}
                className="col-start-3 row-start-1 grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-30 disabled:hover:bg-transparent sm:col-start-4"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <button
            type="button"
            disabled={document.levels.length >= MAX_LEVELS}
            onClick={addLevel}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-portal-700 hover:bg-portal-50 disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("addLevel")}
          </button>
          <span className="text-xs text-slate-500">{t("levelLimits", { min: MIN_LEVELS, max: MAX_LEVELS })}</span>
        </div>
      </Card>

      <Card title={t("overallScore")} description={t("overallAggregationHelp")}>
        <div className="max-w-sm">
          <AggregationRuleField
            id="overall-aggregation-rule"
            label={t("dimensionsAggregation")}
            value={document.aggregationRule}
            onChange={(aggregationRule) =>
              onChange({ ...document, aggregationRule })
            }
          />
          <p className="mt-1.5 text-[13px] text-slate-600">{t(`aggregationHelp_${document.aggregationRule}`)}</p>
        </div>
        {document.aggregationRule === "WEIGHTED_AVERAGE" && document.dimensions.length > 0 && (
          <div className="mt-5">
            <h3 className="text-sm font-semibold text-slate-900">{t("dimensionWeights")}</h3>
            <p className="mt-0.5 text-[13px] text-slate-600">{t("dimensionWeightsHelp")}</p>
            <div className="mt-2 divide-y divide-slate-100">
              {document.dimensions.map((dimension) => {
                const share = weightTotal > 0 && dimension.weight > 0 ? dimension.weight / weightTotal : 0;
                return (
                  <div key={dimension.clientKey} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,14rem)_7rem_minmax(0,1fr)_3.5rem]">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-slate-900">{dimension.name || t("dimensionUntitled")}</p>
                      <p className="break-words font-mono text-xs text-slate-500">{dimension.code}</p>
                    </div>
                    <ChildWeightField
                      id={`dimension-${dimension.clientKey}-weight`}
                      name={dimension.name || dimension.code}
                      value={dimension.weight}
                      onChange={(weight) => setDimension({ ...dimension, weight })}
                    />
                    <span aria-hidden="true" className="hidden h-2 overflow-hidden rounded-full bg-slate-100 sm:block">
                      <span className="block h-full rounded-full bg-portal-600" style={{ width: `${share * 100}%` }} />
                    </span>
                    <span className="hidden text-right text-[13px] tabular-nums text-slate-600 sm:block">
                      {format.number(share, { style: "percent", maximumFractionDigits: 0 })}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <Card
        title={t("scoreToLevel")}
        description={t("scoreToLevelHelp")}
        actions={canCopyFirst ? (
          <button
            type="button"
            onClick={() => onChange({
              ...document,
              dimensions: document.dimensions.map((dimension) => ({
                ...dimension,
                mappingRules: first.mappingRules.map((rule) => ({ ...rule })),
              })),
            })}
            className="inline-flex h-9 items-center rounded-lg px-2 text-sm font-semibold text-portal-700 hover:bg-portal-50"
          >
            {t("useThresholdsForAll", { name: first.name || first.code })}
          </button>
        ) : undefined}
      >
        {document.dimensions.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{t("scoreToLevelEmpty")}</p>
        ) : (
          <>
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="text-xs font-semibold text-slate-600">
                    <th scope="col" className="py-2 pr-3">{t("dimension")}</th>
                    {document.levels.map((level, index) => (
                      <th key={index} scope="col" className="px-2 py-2">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="inline-grid size-5 place-items-center rounded bg-portal-50 font-bold text-portal-800">{format.number(index + 1)}</span>
                          <span className="max-w-[9rem] truncate" title={level.name}>{level.name || t("unnamedLevel")}</span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {document.dimensions.map((dimension) => {
                    const rules = alignThresholds(document.levels, dimension.mappingRules);
                    const valid = thresholdsAreValid(document.levels, dimension.mappingRules);
                    const name = dimension.name || dimension.code;
                    return (
                      <tr key={dimension.clientKey} className="border-t border-slate-100 align-top">
                        <th scope="row" className="py-2.5 pr-3 text-sm font-semibold text-slate-900">
                          <span className="block min-w-[7rem] max-w-[14rem] break-words">{dimension.name || t("dimensionUntitled")}</span>
                          {!valid && (
                            <span id={`scale-${dimension.clientKey}-invalid`} className="mt-0.5 block text-xs font-normal text-red-700">{t("thresholdsInvalid")}</span>
                          )}
                        </th>
                        {rules.map((rule, index) => (
                          <td key={index} className="px-2 py-1.5">
                            {index === 0 && rule.minimumScore === 0 ? (
                              <span className="inline-flex h-9 items-center whitespace-nowrap text-[13px] text-slate-500">{t("fromZero")}</span>
                            ) : (
                              <label className="relative block w-[5.5rem]">
                                <span className="sr-only">{t("thresholdFor", { name, number: index + 1 })}</span>
                                <input
                                  id={`scale-${dimension.clientKey}-level-${index + 1}`}
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.1"
                                  aria-invalid={!valid || undefined}
                                  aria-describedby={valid ? undefined : `scale-${dimension.clientKey}-invalid`}
                                  className={`${inputClass} mt-0 h-9 pr-7 tabular-nums ${valid ? "" : "border-red-300"}`}
                                  value={thresholdPercentage(dimension.mappingRules[index])}
                                  onChange={(event) => {
                                    const percentage = event.target.value === "" ? NaN : Number(event.target.value);
                                    setDimension({ ...dimension, mappingRules: setThresholdPercentage(document.levels, dimension.mappingRules, index, percentage) });
                                  }}
                                />
                                <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">%</span>
                              </label>
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {example && exampleDimension && (
              <p className="mt-3 flex gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] leading-5 text-slate-700">
                <FlaskConical className="mt-0.5 size-4 shrink-0 text-portal-700" aria-hidden="true" />
                <span>
                  {t.rich(example.upper === null ? "thresholdExampleTop" : "thresholdExample", {
                    dimension: exampleDimension.name || exampleDimension.code,
                    score: percent(example.score),
                    number: example.index + 1,
                    level: document.levels[example.index]?.name || t("unnamedLevel"),
                    lower: percent(example.lower),
                    upper: example.upper === null ? "" : percent(example.upper),
                    strong: (chunks) => <strong className="font-semibold text-slate-900">{chunks}</strong>,
                  })}
                </span>
              </p>
            )}
            <p className="mt-3 text-xs text-slate-500">{t("scoreToLevelElsewhere")}</p>
          </>
        )}
      </Card>
    </div>
  );
}
