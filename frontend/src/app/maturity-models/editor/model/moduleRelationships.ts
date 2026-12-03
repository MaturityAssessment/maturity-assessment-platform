import type { EditorRuleTranslator } from "./ruleMessages";
import type { ModelEditorModule } from "@/api/types";

export const SYMMETRIC_RELATION_FIELDS = ["coRequisiteModuleCodes", "mutexModuleCodes"] as const;
export const MODULE_RELATION_FIELDS = ["prerequisiteModuleCodes", ...SYMMETRIC_RELATION_FIELDS] as const;
export type SymmetricRelationField = typeof SYMMETRIC_RELATION_FIELDS[number];
export type RelationshipMessageKey = "relationshipDistinct" | "relationshipConflict" | "coVisibility" | "mutexVisibility" | "cannotHideRequired";
export type RelationshipIssue = { messageKey: RelationshipMessageKey; values: Record<string, string>; code: string; kind: "structure" | "visibility"; message: string };
export class ModuleRelationshipError extends Error {
  readonly issue: Pick<RelationshipIssue, "messageKey" | "values" | "message">;
  constructor(issue: Pick<RelationshipIssue, "messageKey" | "values" | "message">) {
    super(issue.message);
    this.issue = issue;
  }
}

type Module = Pick<ModelEditorModule, "code" | "name" | "visible" | typeof MODULE_RELATION_FIELDS[number]>;
const key = (code: string) => code.trim().toLowerCase();

/** Full documents may declare an edge on either endpoint; the editor displays both. */
export function normalizeModuleRelationships<T extends Module>(modules: T[]): T[] {
  const byCode = new Map(modules.map((item) => [key(item.code), item]));
  return modules.map((item) => {
    const fields = Object.fromEntries(SYMMETRIC_RELATION_FIELDS.map((field) => {
      const codes = new Set((item[field] ?? []).map(key));
      for (const other of modules) if (other[field]?.some((code) => key(code) === key(item.code))) codes.add(key(other.code));
      return [field, [...codes].map((code) => byCode.get(code)?.code ?? code)
        .sort((a, b) => modules.findIndex((item) => key(item.code) === key(a)) - modules.findIndex((item) => key(item.code) === key(b)))];
    }));
    return { ...item, ...fields };
  });
}

/** Editing either endpoint also adds/removes the reciprocal selection. */
export function synchronizeModuleRelationships<T extends Module>(modules: T[], editedCode: string): T[] {
  const edited = modules.find((item) => key(item.code) === key(editedCode));
  if (!edited) return modules;
  return normalizeModuleRelationships(modules.map((item) => {
    if (item === edited) return item;
    return { ...item, ...Object.fromEntries(SYMMETRIC_RELATION_FIELDS.map((field) => {
      const codes = (item[field] ?? []).filter((code) => key(code) !== key(edited.code));
      if (edited[field]?.some((code) => key(code) === key(item.code))) codes.push(edited.code);
      return [field, codes];
    })) };
  }));
}

/** Visibility implications: prerequisite edges are directed, co-requisites are symmetric. */
export function moduleVisibilityClosure(modules: Module[], code: string, coOnly = false) {
  const byCode = new Map(modules.map((item) => [key(item.code), item]));
  const neighbors = new Map(modules.map((item) => [key(item.code), new Set([
    ...(coOnly ? [] : item.prerequisiteModuleCodes ?? []), ...(item.coRequisiteModuleCodes ?? []),
  ].map(key))]));
  for (const item of modules) for (const reference of item.coRequisiteModuleCodes ?? []) {
    neighbors.get(key(reference))?.add(key(item.code));
  }
  const paths = new Map<string, string[]>();
  if (!byCode.has(key(code))) return paths;
  paths.set(key(code), [byCode.get(key(code))!.code]);
  for (const [current, path] of paths) {
    for (const reference of neighbors.get(current) ?? []) if (byCode.has(reference) && !paths.has(reference)) {
      paths.set(reference, [...path, byCode.get(reference)!.code]);
    }
  }
  return paths;
}

export function moduleRelationshipIssues(modules: Module[], options: { firstStructuralIssueOnly?: boolean; translate?: EditorRuleTranslator } = {}): RelationshipIssue[] {
  const issues: RelationshipIssue[] = [];
  const byCode = new Map(modules.map((item) => [key(item.code), item]));
  for (const item of modules) for (const field of SYMMETRIC_RELATION_FIELDS) {
    const seen = new Set<string>();
    for (const reference of item[field] ?? []) {
      const target = byCode.get(key(reference));
      if (!target || target === item || seen.has(key(reference))) issues.push({ code: item.code, kind: "structure",
        messageKey: "relationshipDistinct", values: { name: item.name || item.code, relation: field, reference },
        message: options.translate?.("relationshipDistinct", { name: item.name || item.code, relation: field, reference }) ?? `${item.name || item.code}: ${field === "mutexModuleCodes" ? "mutually exclusive" : "co-requisite"} modules must be distinct other modules in this dimension (${reference}).` });
      seen.add(key(reference));
    }
  }
  const normalized = normalizeModuleRelationships(modules);
  const conflicts = new Set<string>();
  for (const root of normalized) {
    const closure = moduleVisibilityClosure(normalized, root.code);
    for (const item of normalized) {
      if (!closure.has(key(item.code))) continue;
      for (const reference of item.mutexModuleCodes ?? []) {
        if (!closure.has(key(reference))) continue;
        const pair = [key(item.code), key(reference)].sort().join("|");
        if (conflicts.has(pair)) continue;
        conflicts.add(pair);
        issues.push({ code: root.code, kind: "structure", messageKey: "relationshipConflict",
          values: { name: root.name || root.code, first: item.code, second: reference, firstPath: closure.get(key(item.code))!.join(" → "), secondPath: closure.get(key(reference))!.join(" → ") },
          message: options.translate?.("relationshipConflict", { name: root.name || root.code, first: item.code, second: reference, firstPath: closure.get(key(item.code))!.join(" → "), secondPath: closure.get(key(reference))!.join(" → ") }) ?? `${root.name || root.code} requires visibility of both ${item.code} and ${reference}, which are mutually exclusive. Visibility paths: ${closure.get(key(item.code))!.join(" → ")}; ${closure.get(key(reference))!.join(" → ")}.` });
        if (options.firstStructuralIssueOnly) return issues;
      }
    }
  }
  if (options.firstStructuralIssueOnly) return issues;
  const visiblePairs = new Set<string>();
  for (const item of normalized) for (const field of SYMMETRIC_RELATION_FIELDS) {
    for (const reference of item[field] ?? []) {
      const target = byCode.get(key(reference));
      if (!target) continue;
      const pair = `${field}:${[key(item.code), key(reference)].sort().join("|")}`;
      if (visiblePairs.has(pair)) continue;
      visiblePairs.add(pair);
      const visible = item.visible !== false;
      const targetVisible = target.visible !== false;
      if (field === "coRequisiteModuleCodes" ? visible !== targetVisible : visible && targetVisible) issues.push({ code: item.code, kind: "visibility",
        messageKey: field === "coRequisiteModuleCodes" ? "coVisibility" : "mutexVisibility", values: { first: item.code, second: target.code },
        message: options.translate?.(field === "coRequisiteModuleCodes" ? "coVisibility" : "mutexVisibility", { first: item.code, second: target.code }) ?? (field === "coRequisiteModuleCodes"
          ? `Co-requisites ${item.code} and ${target.code} must have the same visibility.`
          : `Mutually exclusive modules ${item.code} and ${target.code} cannot both be visible.`) });
    }
  }
  return issues;
}

/** Prepare an atomic change; never hide prerequisites of remaining visible modules. */
export function planModuleVisibility<T extends Module>(modules: T[], code: string, visible: boolean): T[] {
  const normalized = normalizeModuleRelationships(modules);
  const invalid = moduleRelationshipIssues(normalized).find((issue) => issue.kind === "structure");
  if (invalid) throw new ModuleRelationshipError(invalid);
  const forced = visible ? moduleVisibilityClosure(normalized, code) : new Map<string, string[]>();
  const hidden = visible ? new Set<string>() : new Set(moduleVisibilityClosure(normalized, code, true).keys());
  if (visible) for (const item of normalized) {
    if (!forced.has(key(item.code))) continue;
    for (const reference of item.mutexModuleCodes ?? []) {
      for (const member of moduleVisibilityClosure(normalized, reference, true).keys()) hidden.add(member);
    }
  }
  for (const item of normalized) {
    if (hidden.has(key(item.code)) || (item.visible === false && !forced.has(key(item.code)))) continue;
    for (const [required, path] of moduleVisibilityClosure(normalized, item.code)) if (hidden.has(required)) {
      throw new ModuleRelationshipError({ messageKey: "cannotHideRequired", values: { required, name: item.name || item.code, path: path.join(" → ") }, message: `Cannot hide ${required}: ${item.name || item.code} still requires it (${path.join(" → ")}). Hide dependent modules first.` });
    }
  }
  return normalized.map((item) => forced.has(key(item.code)) ? { ...item, visible: true }
    : hidden.has(key(item.code)) ? { ...item, visible: false } : item);
}
