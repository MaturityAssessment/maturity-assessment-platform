import { useTranslations } from "next-intl";
import type {
  MaturityModelEditorDocument,
  ModelEditorDimension,
} from "@/api/types";
import {
  CodeField,
  inputClass,
  labelClass,
} from "../../components/FormFields";
import { suggestCode } from "../../model/editorDocument";
import { codePrefix } from "../../model/editorCodes";
import type {
  Selection,
  StructureEditorCommands,
} from "../../model/editorTypes";
import ChildItemList from "./ChildItemList";
import ItemHeader from "./ItemHeader";
import { TEXT_LIMITS } from "@/config/textLimits";
import AggregationRuleField from "../../components/AggregationRuleField";
import MappingRuleField from "../../components/MappingRuleField";
import GatingRuleField from "../../components/GatingRuleField";
import ScoreLimitFields from "../../components/ScoreLimitFields";
import ElementEditorTabs, { EditorSectionHeading } from "./ElementEditorTabs";

export default function DimensionEditor({
  document,
  dimension,
  onSelect,
  commands,
  initialTab,
}: {
  document: MaturityModelEditorDocument;
  dimension: ModelEditorDimension;
  onSelect: (selection: Selection) => void;
  commands: StructureEditorCommands;
  initialTab?: string;
}) {
  const t = useTranslations("editor");
  const dimensionIndex = document.dimensions.findIndex(
    (candidate) => candidate.clientKey === dimension.clientKey
  );
  const update = (next: ModelEditorDimension) =>
    commands.updateDimension(dimension.clientKey, next);

  return (
    <>
      <ItemHeader
        kind="dimension"
        code={dimension.code}
        name={dimension.name}
        context={t("dimensionContext", { count: dimension.modules.length })}
        canMoveUp={dimensionIndex > 0}
        canMoveDown={dimensionIndex < document.dimensions.length - 1}
        canDelete={document.dimensions.length > 1}
        onMoveUp={() => commands.moveDimension(dimension.clientKey, -1)}
        onMoveDown={() => commands.moveDimension(dimension.clientKey, 1)}
        onDelete={() => {
          if (!window.confirm(t("dimensionDeleteConfirm")))
            return;
          commands.deleteDimension(dimension.clientKey);
        }}
      />
      <ElementEditorTabs
        kind="dimension"
        initialTab={initialTab}
        tabs={[
          {
            id: "details",
            label: t("detailsTab"),
            content: (
              <>
                <EditorSectionHeading
                  title={t("dimensionDetails")}
                  description={t("dimensionDetailsHelp")}
                />
                <div className="grid gap-6 rounded-xl border border-gray-200 bg-white p-4 @lg:p-5 @2xl:grid-cols-2">
                  <label className={labelClass}>
                    {t("name")} <span className="text-portal-600" aria-hidden="true">*</span>
                    <input
                      className={inputClass}
                      id={`dimension-${dimension.clientKey}-name`}
                      value={dimension.name}
                      aria-required="true"
                      placeholder={t("dimensionNamePlaceholder")}
                      maxLength={TEXT_LIMITS.name}
                      onChange={(event) =>
                        update({
                          ...dimension,
                          name: event.target.value,
                          code:
                            dimension.codeLocked || dimension.name ||
                            dimension.code !== suggestCode("D", dimensionIndex + 1, "Dimension")
                              ? dimension.code
                              : suggestCode(
                                  "D",
                                  dimensionIndex + 1,
                                  event.target.value
                                ),
                        })
                      }
                    />
                  </label>
                  <CodeField
                    id={`dimension-${dimension.clientKey}-code`}
                    value={dimension.code}
                    prefix={codePrefix("D", dimensionIndex + 1)}
                    locked={dimension.codeLocked}
                    onChange={(code) => update({ ...dimension, code })}
                  />
                  <label className={`${labelClass} @2xl:col-span-2`}>
                    <span className="flex items-center justify-between gap-3">
                      {t("description")} <span className="text-xs font-normal text-gray-400">{t("optional")}</span>
                    </span>
                    <textarea
                      rows={5}
                      className={`${inputClass} resize-y leading-6`}
                      id={`dimension-${dimension.clientKey}-description`}
                      value={dimension.description}
                      maxLength={TEXT_LIMITS.description}
                      placeholder={t("dimensionDescriptionPlaceholder")}
                      onChange={(event) =>
                        update({ ...dimension, description: event.target.value })
                      }
                    />
                  </label>
                </div>
              </>
            ),
          },
          {
            id: "scoring",
            label: t("scoringTab"),
            content: (
              <>
                <EditorSectionHeading
                  title={t("scoreCalculation")}
                  description={t("moduleScoringHelp")}
                />
                <AggregationRuleField
                  cards
                  id={`dimension-${dimension.clientKey}-aggregation-rule`}
                  label={t("moduleAggregation")}
                  value={dimension.aggregationRule}
                  onChange={(aggregationRule) =>
                    update({ ...dimension, aggregationRule })
                  }
                />
                <MappingRuleField
                  idPrefix={`dimension-${dimension.clientKey}`}
                  levels={document.levels}
                  value={dimension.mappingRules}
                  onChange={(mappingRules) =>
                    update({ ...dimension, mappingRules })
                  }
                />
                <ScoreLimitFields
                  owner={dimension}
                  onChange={(scoreLimits) => update({ ...dimension, scoreLimits })}
                />
              </>
            ),
          },
          {
            id: "gating",
            label: t("gatingTab"),
            count: (dimension.conditionalGatingRules?.length ?? 0) + (dimension.childStateGatingRules?.length ?? 0),
            content: (
              <GatingRuleField
                idPrefix={`dimension-${dimension.clientKey}`}
                aggregationRule={dimension.aggregationRule}
                isPractice={false}
                childType="module"
                childStateGatingRules={dimension.childStateGatingRules}
                conditionalGatingRules={dimension.conditionalGatingRules}
                childOptions={dimension.modules.map(item => ({ code: `${dimension.code}.${item.code}`, name: item.name }))}
                minimumCoverage={dimension.minimumCoverage}
                minimumIncludedCount={dimension.minimumIncludedCount}
                onChange={(thresholds) => update({ ...dimension, ...thresholds })}
              />
            ),
          },
          {
            id: "modules",
            label: t("modulesTab"),
            count: dimension.modules.length,
            content: (
              <ChildItemList
                title={t("modulesTab")}
                parentCode={dimension.code}
                itemType="module"
                items={dimension.modules}
                onWeightChange={dimension.aggregationRule === "WEIGHTED_AVERAGE" ? (moduleKey, weight) => {
                  const selectedModule = dimension.modules.find((item) => item.clientKey === moduleKey);
                  if (selectedModule) commands.updateModule(dimension.clientKey, moduleKey, { ...selectedModule, weight });
                } : undefined}
                onAdd={() => commands.addModule(dimension.clientKey)}
                onDelete={(moduleKey) => {
                  const selectedModule = dimension.modules.find((item) => item.clientKey === moduleKey);
                  if (!selectedModule) return;
                  const message = t("moduleDeleteConfirm");
                  if (window.confirm(message)) commands.deleteModule(dimension.clientKey, moduleKey);
                }}
                onSelect={onSelect}
                onMove={(moduleKey, direction) =>
                  commands.moveModule(dimension.clientKey, moduleKey, direction)
                }
                onReorder={(activeKey, overKey) =>
                  commands.reorderModule(
                    dimension.clientKey,
                    activeKey,
                    overKey
                  )
                }
              />
            ),
          },
        ]}
      />
    </>
  );
}
