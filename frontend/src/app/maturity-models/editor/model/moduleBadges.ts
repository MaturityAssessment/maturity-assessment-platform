import type { EditorRuleTranslator } from "./ruleMessages";
import type { ModelEditorDimension, ModelEditorModule } from "@/api/types";

/** Directional editor notes. Keep these out of relationship and evaluation rules. */
export const MODULE_BADGE_REFERENCE_FIELDS = ["reinforcesModuleCodes", "substitutesModuleCodes"] as const;

export function getModuleBadges(dimension: ModelEditorDimension, module: ModelEditorModule, t: EditorRuleTranslator) {
  const badges: Array<{ key: string; label: string; title: string; color: "violet" | "cyan" | "gray" }> = [];
  if (module.mandatoryBadge) badges.push({ key: "mandatory", label: t("mandatoryBadge"), title: t("mandatoryBadgeTitle"), color: "violet" });
  for (const field of MODULE_BADGE_REFERENCE_FIELDS) {

    for (const code of module[field] ?? []) {
      const target = dimension.modules.find((candidate) => candidate.code.toLowerCase() === code.toLowerCase());
      badges.push({ key: `${field}:${code}`, label: t("moduleBadgeLabel", { field, name: target?.name || code }),
        title: t("moduleBadgeTitle", { field, name: target?.name || code, code: target?.code || code }), color: field === "reinforcesModuleCodes" ? "cyan" : "gray" });
    }
  }
  return badges;
}
