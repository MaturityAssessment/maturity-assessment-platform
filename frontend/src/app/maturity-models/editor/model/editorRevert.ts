import type { EditorRuleTranslator } from "./ruleMessages";
import { repairTargetReferences } from "../../../../lib/targetProfiles.ts";
import { mapBranchingReferences } from "../../../../lib/questionBranching.ts";
import { encodeConditionalReferences, decodeConditionalReferences } from "./conditionalGating.ts";
import { MODULE_BADGE_REFERENCE_FIELDS } from "./moduleBadges.ts";
import { ModuleRelationshipError, moduleRelationshipIssues, normalizeModuleRelationships, synchronizeModuleRelationships, SYMMETRIC_RELATION_FIELDS } from "./moduleRelationships.ts";
import { hasValidModulePrerequisiteOrder, visibleModuleDependents } from "./modulePrerequisites.ts";
import type { MaturityModelEditorDocument, ModelEditorDimension, ModelEditorModule, ModelEditorPractice, ModelEditorQuestion } from "@/api/types";
import { compareDocuments, type ChangeEntry } from "./editorChanges.ts";
import { codePrefix, codeSuffix } from "./editorCodes.ts";

export class EditorRevertError extends Error {
  readonly messageKey: Parameters<EditorRuleTranslator>[0];
  constructor(messageKey: Parameters<EditorRuleTranslator>[0]) {
    super(messageKey);
    this.messageKey = messageKey;
  }
}

type Item = ModelEditorDimension | ModelEditorModule | ModelEditorPractice | ModelEditorQuestion;
function children(item: Item): Item[] {
  return "modules" in item ? item.modules : "practices" in item ? item.practices : "questions" in item ? item.questions : [];
}
function find(items: Item[], key: string): Item | undefined {
  for (const item of items) {
    if (item.clientKey === key) return item;
    const nested = find(children(item), key);
    if (nested) return nested;
  }
}
function list(document: MaturityModelEditorDocument, entry: ChangeEntry): Item[] {
  const parentKey = entry.location?.at(-1)?.key;
  if (!parentKey) return document.dimensions;
  const parent = find(document.dimensions, parentKey);
  if (!parent) throw new EditorRevertError("revertParentFirst");
  return children(parent);
}

const token = (key: string) => `@revert:${key}`;
/** Temporarily address references by item identity so code collisions during restoration are harmless. */
function encodeReferences(items: Item[]) {
  const resolve = (code: string | undefined, candidates: Item[]) => {
    const matches = candidates.filter(item => item.code.toLowerCase() === code?.toLowerCase());
    if (matches.length > 1) throw new EditorRevertError("revertDuplicateCodes");
    return matches[0] ? token(matches[0].clientKey) : code;
  };
  for (const item of items) {
    if ("practices" in item) {
      item.prerequisiteModuleCodes = (item.prerequisiteModuleCodes ?? []).map(code => resolve(code, items)!);
      for (const field of [...SYMMETRIC_RELATION_FIELDS, ...MODULE_BADGE_REFERENCE_FIELDS]) item[field] = (item[field] ?? []).map(code => resolve(code, items)!);
    }
    if ("dependsOnQuestionCode" in item && item.dependsOnQuestionCode) item.dependsOnQuestionCode = resolve(item.dependsOnQuestionCode, items);

    if ("questions" in item) {
      for (const question of item.questions) if (question.branchingRule) question.branchingRule = mapBranchingReferences(question.branchingRule, code => resolve(code, item.questions)!);
      for (const requirement of item.evidenceRequirements ?? []) if (requirement.questionCodes) requirement.questionCodes = requirement.questionCodes.map(code => resolve(code, item.questions)!);
    }
    encodeReferences(children(item));
  }
}
function finishReferences(items: Item[], deleted: Set<string>, depth = 0) {
  const prefix = (["D", "M", "P", "Q"] as const)[depth];
  items.forEach((item, index) => { item.code = `${codePrefix(prefix, index + 1)}${codeSuffix(item.code)}`; });
  const resolve = (code: string | undefined, candidates: Item[]) => {
    if (!code?.startsWith("@revert:")) return code;
    const key = code.slice("@revert:".length);
    const target = candidates.find(item => item.clientKey === key);
    if (target) return target.code;
    if (deleted.has(key)) return undefined;
    throw new EditorRevertError("revertReferenceFirst");
  };
  for (const item of items) {
    finishReferences(children(item), deleted, depth + 1);
    if ("questions" in item) {
      const reference = (code: string) => resolve(code, item.questions) ?? `missing:${code}`;
      for (const question of item.questions) if (question.branchingRule) question.branchingRule = mapBranchingReferences(question.branchingRule, reference);
      for (const requirement of item.evidenceRequirements ?? []) if (requirement.questionCodes) requirement.questionCodes = requirement.questionCodes.map(reference);
    }
    if ("practices" in item) {
      item.prerequisiteModuleCodes = (item.prerequisiteModuleCodes ?? []).map(code => resolve(code, items) ?? code);
      for (const field of [...SYMMETRIC_RELATION_FIELDS, ...MODULE_BADGE_REFERENCE_FIELDS]) item[field] = (item[field] ?? []).flatMap(code => { const target = resolve(code, items); return target ? [target] : []; });
    }
    if ("dependsOnQuestionCode" in item && item.dependsOnQuestionCode) {
      item.dependsOnQuestionCode = resolve(item.dependsOnQuestionCode, items);
      if (!item.dependsOnQuestionCode) item.dependencyCondition = undefined;
    }

  }
}
function collectKeys(item: Item, keys: Set<string>) {
  keys.add(item.clientKey);
  children(item).forEach(child => collectKeys(child, keys));
}
function restoreOwnFields(current: Item, baseline: Item): Item {
  const result = structuredClone(baseline);
  // Preserve the edited descendants, including their order and identities.
  if ("modules" in result && "modules" in current) result.modules = current.modules;
  if ("practices" in result && "practices" in current) result.practices = current.practices;
  if ("questions" in result && "questions" in current) result.questions = current.questions;
  return result;
}

/** Revert one currently displayed entry; neither input is mutated. */
export function revertEditorChange(current: MaturityModelEditorDocument, baseline: MaturityModelEditorDocument, entryId: string, t: EditorRuleTranslator): MaturityModelEditorDocument {
  const changes = compareDocuments(baseline, current, t);
  const entry = [...changes.overview, ...changes.scale, ...changes.structure, ...(changes.releaseNotes ? [changes.releaseNotes] : [])].find(candidate => candidate.id === entryId);
  if (!entry) return current;
  const next = structuredClone(current);
  if (entry.id === "overview") {
    const { name, description, autoEvaluated, domainId, aggregationRule } = baseline;
    return { ...next, name, description, autoEvaluated, domainId, aggregationRule };
  }
  if (entry.id === "profiles") return repairTargetReferences(baseline, { ...next, targetProfiles: structuredClone(baseline.targetProfiles ?? null) });
  if (entry.id === "notes") return { ...next, changelogMarkdown: baseline.changelogMarkdown };
  if (entry.id.startsWith("level:")) {
    const number = Number(entry.id.slice(6));
    const previous = baseline.levels.find(level => level.number === number);
    const index = next.levels.findIndex(level => level.number === number);
    if (previous && index >= 0) next.levels[index] = structuredClone(previous);
    else if (!previous && index >= 0) {
      next.levels.splice(index, 1);
      next.levels.forEach((level, position) => { level.number = position + 1; });
      next.dimensions.forEach(dimension => {
        dimension.mappingRules = dimension.mappingRules.filter(rule => rule.levelNumber !== number).map((rule, position) => ({ ...rule, levelNumber: position + 1, minimumScore: position === 0 ? 0 : rule.minimumScore }));
      });
    } else if (previous) {
      if (number !== next.levels.length + 1) throw new EditorRevertError("revertLevelFirst");
      next.levels.push(structuredClone(previous));
      next.dimensions.forEach(dimension => {
        const original = baseline.dimensions.find(item => item.clientKey === dimension.clientKey)?.mappingRules.find(rule => rule.levelNumber === number);
        const last = dimension.mappingRules.at(-1)?.minimumScore ?? 0;
        dimension.mappingRules.push(original ? structuredClone(original) : { levelNumber: number, minimumScore: last + (1 - last) / 2 });
      });
    }
    return next;
  }

  const source = structuredClone(baseline);
  encodeConditionalReferences(next);
  encodeConditionalReferences(source);
  encodeReferences(next.dimensions);
  encodeReferences(source.dimensions);
  const siblings = list(next, entry);
  const originalSiblings = list(source, entry);
  const deleted = new Set<string>();
  if (entry.status === "order") {
    const oldKeys = new Set(originalSiblings.map(item => item.clientKey));
    const present = new Map(siblings.map(item => [item.clientKey, item]));
    const ordered = originalSiblings.flatMap(item => present.has(item.clientKey) ? [present.get(item.clientKey)!] : []);
    let index = 0;
    // Newly added items keep their slots; only surviving original siblings are reordered.
    siblings.splice(0, siblings.length, ...siblings.map(item => oldKeys.has(item.clientKey) ? ordered[index++] : item));
  } else if (entry.item) {
    const index = siblings.findIndex(item => item.clientKey === entry.item!.key);
    const originalIndex = originalSiblings.findIndex(item => item.clientKey === entry.item!.key);
    if (entry.status === "added" && index >= 0) {
      collectKeys(siblings[index], deleted);
      siblings.splice(index, 1);
    } else if (entry.status === "removed" && originalIndex >= 0) {
      const following = originalSiblings.slice(originalIndex + 1).find(item => siblings.some(candidate => candidate.clientKey === item.clientKey));
      const position = following ? siblings.findIndex(item => item.clientKey === following.clientKey) : siblings.length;
      siblings.splice(position, 0, structuredClone(originalSiblings[originalIndex]));
    } else if (index >= 0 && originalIndex >= 0) {
      const previous = siblings[index];
      const restored = restoreOwnFields(previous, originalSiblings[originalIndex]);
      // Imports may assign fresh choice IDs. Preserve dependent answers when a unique label matches.
      if ("type" in previous && "type" in restored) {
        for (const sibling of siblings) {
          if (!("dependencyCondition" in sibling) || sibling.dependsOnQuestionCode !== token(previous.clientKey) || sibling.dependencyCondition?.type !== "multiple_choice") continue;
          sibling.dependencyCondition.optionIds = sibling.dependencyCondition.optionIds.map(id => {
            if (restored.choices?.some(choice => choice.id === id)) return id;
            const label = previous.choices?.find(choice => choice.id === id)?.label;
            const matches = restored.choices?.filter(choice => choice.label === label) ?? [];
            return matches.length === 1 && matches[0].id ? matches[0].id : id;
          });
        }
      }
      siblings[index] = restored;
    }
  }
  finishReferences(next.dimensions, deleted);
  decodeConditionalReferences(next);
  for (const dimension of next.dimensions) {
    const edited = dimension.modules.find((module) => module.clientKey === entry.item?.key);
    dimension.modules = edited ? synchronizeModuleRelationships(dimension.modules, edited.code) : normalizeModuleRelationships(dimension.modules);
    const relationshipIssue = moduleRelationshipIssues(dimension.modules)[0];
    if (relationshipIssue) throw new ModuleRelationshipError(relationshipIssue);
    if (!hasValidModulePrerequisiteOrder(dimension.modules)) throw new EditorRevertError("moduleOrderBlocked");
    if (dimension.modules.some((module) => module.visible === false && visibleModuleDependents(dimension.modules, module.code).length)) {
      throw new EditorRevertError("revertVisibility");
    }
  }
  return next;
}
