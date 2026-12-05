import type { EditorRuleTranslator } from "./ruleMessages";
import { describeTargetProfiles, targetProfilesForComparison } from "../../../../lib/targetProfiles.ts";
import { gatingIndex, mapGatingReferences } from "./conditionalGating.ts";
import { mapBranchingReferences } from "../../../../lib/questionBranching.ts";
import { branchingSummary } from "./questionBranchingEditor.ts";
import type { MaturityModelEditorDocument, ModelEditorDimension, ModelEditorModule, ModelEditorPractice, ModelEditorQuestion } from "@/api/types";
import { codeSuffix } from "./editorCodes.ts";

export type ComparisonProvenance = "source" | "import" | "legacy";
export type ChangeField = { label: string; before: string; after: string; beforeEmpty: boolean; afterEmpty: boolean };
export type ChangeLocation = { key: string; code: string; name: string; kind: "Dimension" | "Module" | "Practice" | "Question" };
export type ChangeEntry = {
  id: string; title: string; path: string; status: "updated" | "added" | "removed" | "order";
  fields: ChangeField[]; children?: ChangeEntry[];
  location?: ChangeLocation[]; item?: ChangeLocation;
};
export type ChangesPreview = {
  isNew: boolean; overview: ChangeEntry[]; scale: ChangeEntry[]; structure: ChangeEntry[];
  releaseNotes: ChangeEntry | null; counts: Record<ChangeEntry["status"], number>;
  limitation?: string;
};
type Item = ModelEditorDimension | ModelEditorModule | ModelEditorPractice | ModelEditorQuestion;
const children = (item: Item): Item[] => "modules" in item ? item.modules : "practices" in item ? item.practices : "questions" in item ? item.questions : [];
export function compareDocuments(baseline: MaturityModelEditorDocument | null, current: MaturityModelEditorDocument, t: EditorRuleTranslator, provenance: ComparisonProvenance = "source", domains: readonly { id: number; name: string }[] = [], number: (value: number) => string = String): ChangesPreview {
  const locationItem = (item: Item): ChangeLocation => ({
    key: item.clientKey, code: item.code,
    name: ("text" in item ? item.text : item.name) || t("untitled"),
    kind: "modules" in item ? "Dimension" : "practices" in item ? "Module" : "questions" in item ? "Practice" : "Question",
  });
  const locationPath = (location: ChangeLocation[]) => location.map(item => `${item.code} — ${item.name}`).join(" / ");
  const title = (item: Item) => `${item.code} — ${("text" in item ? item.text : item.name) || t("untitled")}`;
  const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const labels = {
    "branchingRule": "changeField_branchingRule",
    "hiddenScore": "changeField_hiddenScore",
    "questionCodes": "changeField_questionCodes",
    "allowNotApplicable": "changeField_allowNotApplicable",
    "notApplicableScore": "changeField_notApplicableScore",
    "mandatoryBadge": "changeField_mandatoryBadge",
    "reinforcesModuleCodes": "changeField_reinforcesModuleCodes",
    "substitutesModuleCodes": "changeField_substitutesModuleCodes",
    "coRequisiteModuleCodes": "changeField_coRequisiteModuleCodes",
    "mutexModuleCodes": "changeField_mutexModuleCodes",
    "prerequisiteModuleCodes": "changeField_prerequisiteModuleCodes",
    "visible": "changeField_visible",
    "text": "changeField_text",
    "help": "changeField_help",
    "autoEvaluated": "changeField_autoEvaluated",
    "domainId": "changeField_domainId",
    "aggregationRule": "changeField_aggregationRule",
    "requiresEvidence": "changeField_requiresEvidence",
    "evidenceRequirements": "changeField_evidenceRequirements",
    "instructions": "changeField_instructions",
    "format": "changeField_format",
    "frequency": "changeField_frequency",
    "maxAgeDays": "changeField_maxAgeDays",
    "dependsOnQuestionCode": "changeField_dependsOnQuestionCode",
    "dependencyCondition": "changeField_dependencyCondition",
    "mappingRules": "changeField_mappingRules",
    "completionGatingMetadata": "changeField_completionGatingMetadata",
    "scoreLimits": "changeField_scoreLimits",
    "conditionalGatingRules": "changeField_conditionalGatingRules",
    "childStateGatingRules": "changeField_childStateGatingRules",
    "minimumCoverage": "changeField_minimumCoverage",
    "minimumIncludedCount": "changeField_minimumIncludedCount",
    "changelogMarkdown": "changeField_changelogMarkdown",
    "name": "changeField_name",
    "description": "changeField_description",
    "code": "changeField_code",
    "weight": "changeField_weight",
    "type": "changeField_type",
    "required": "changeField_required",
    "booleanCorrectAnswer": "changeField_booleanCorrectAnswer",
    "choices": "changeField_choices",
    "label": "changeField_label",
    "score": "changeField_score",
    "rawValue": "changeField_rawValue",
    "scalePointCount": "changeField_scalePointCount",
    "scaleMinLabel": "changeField_scaleMinLabel",
    "scaleMaxLabel": "changeField_scaleMaxLabel",
    "scaleHighPointIsMaximum": "changeField_scaleHighPointIsMaximum",
    "rangeMin": "changeField_rangeMin",
    "rangeMax": "changeField_rangeMax",
    "rangeHighValueIsMaximum": "changeField_rangeHighValueIsMaximum",
    "levelNumber": "changeField_levelNumber",
    "minimumScore": "changeField_minimumScore",
    "id": "changeField_id",
    "version": "changeField_version",
    "when": "changeField_when",
    "kind": "changeField_kind",
    "conditions": "changeField_conditions",
    "condition": "changeField_condition",
    "predicate": "changeField_predicate",
    "values": "changeField_values",
    "operator": "changeField_operator",
    "threshold": "changeField_threshold",
    "outcome": "changeField_outcome",
    "childType": "changeField_childType",
    "quantifier": "changeField_quantifier",
    "comparison": "changeField_comparison",
    "value": "changeField_value",
    "outcomeKind": "changeField_outcomeKind",
    "maximumScore": "changeField_maximumScore",
    "level": "changeField_level",
    "questionCode": "changeField_questionCode",
    "elementCode": "changeField_elementCode",
    "optionIds": "changeField_optionIds",
    "position": "changeField_position",
    "state": "changeField_state",
    "effect": "changeField_effect",
    "field": "changeField_field",
    "right": "changeField_right",
    "selection": "changeField_selection",
    "codes": "changeField_codes",
    "where": "changeField_where",
    "upperValue": "changeField_upperValue",
    "childStateRule": "changeField_childStateRule",
    "conditionalRule": "changeField_conditionalRule",
    "notApplicable": "changeField_notApplicable",
    "scorePercentage": "changeField_scorePercentage"
  } as const;
  const label = (key: string) => Object.hasOwn(labels, key) ? t(labels[key as keyof typeof labels]) : t("changeOtherField", { field: key });
  const enumKeys = {
    "AVERAGE": "aggregation_AVERAGE",
    "WEIGHTED_AVERAGE": "aggregation_WEIGHTED_AVERAGE",
    "MINIMUM": "aggregation_MINIMUM",
    "MAXIMUM": "aggregation_MAXIMUM",
    "SUM": "aggregation_SUM",
    "MEDIAN": "aggregation_MEDIAN",
    "boolean": "changeValue_boolean",
    "likert": "changeValue_likert",
    "multiple_choice": "changeValue_multiple_choice",
    "multiple_selection": "changeValue_multiple_selection",
    "open_answer": "changeValue_open_answer",
    "numeric": "changeValue_numeric",
    "percentage": "changeValue_percentage",
    "FILE": "changeValue_FILE",
    "URL": "changeValue_URL",
    "FILE_OR_URL": "changeValue_FILE_OR_URL",
    "ANY": "changeValue_ANY",
    "adhoc": "changeValue_adhoc",
    "monthly": "changeValue_monthly",
    "quarterly": "changeValue_quarterly",
    "yearly": "changeValue_yearly",
    "and": "changeValue_and",
    "or": "changeValue_or",
    "not": "changeValue_not",
    "parent": "changeValue_parent",
    "answered": "changeValue_answered",
    "dimension": "changeValue_dimension",
    "module": "changeValue_module",
    "practice": "changeValue_practice",
    "question": "changeValue_question",
    "any": "changeValue_any",
    "every": "changeValue_every",
    "no": "changeValue_no",
    "score": "changeValue_score",
    "none": "changeValue_none",
    "computed": "changeValue_computed",
    "withheld": "changeValue_withheld",
    "flagForReview": "changeValue_flagForReview",
    "unanswered": "changeValue_unanswered",
    "unscored": "changeValue_unscored",
    "floor": "changeValue_floor",
    "ceiling": "changeValue_ceiling",
    "both": "changeValue_both",
    "literal": "changeValue_literal",
    "field": "changeValue_field",
    "comparison": "changeValue_comparison",
    "children": "changeValue_children",
    "in": "changeValue_in",
    "is": "changeValue_is",
    "isNot": "changeValue_isNot",
    "contains": "changeValue_contains",
    "containsAny": "changeValue_containsAny",
    "containsAll": "changeValue_containsAll",
    "coverage": "changeValue_coverage",
    "includedCount": "changeValue_includedCount",
    "answer": "changeValue_answer"
  } as const;
  function display(value: unknown, key?: string, field?: unknown): string {
    if (value === undefined || value === null || value === "") return t("notProvided");
    if (typeof value === "boolean") return t(value ? "booleanYes" : "booleanNo");
    if (Array.isArray(value)) return value.length ? value.map((v, i) => `${number(i + 1)}. ${display(v, key)}`).join("\n") : t("changeNone");
    if (typeof value === "object") return Object.entries(value).map(([k, v]) => `${label(k)}: ${display(v, k, "field" in value ? value.field : undefined)}`).join(" · ");
    if (key === "value" && field === "state" && ["computed", "withheld", "flagForReview", "unanswered", "unscored"].includes(String(value))) return t(`gateState_${value as "computed" | "withheld" | "flagForReview" | "unanswered" | "unscored"}`);
    if (typeof value === "number") return number(value);
    if (key && ["aggregationRule", "type", "format", "frequency", "kind", "operator", "outcome", "childType", "quantifier", "comparison", "outcomeKind", "state", "effect", "field"].includes(key) && Object.hasOwn(enumKeys, String(value))) return t(enumKeys[value as keyof typeof enumKeys]);
    return String(value);
  }
  type SemanticField = { value: unknown; text: string };
  type Fields = Record<string, SemanticField>;
  function fields(item: Item, siblings: Item[], references?: Map<string, Item>): Fields {
    const result: Fields = {};
    const raw = item as unknown as Record<string, unknown>;
    const ignored = new Set(["elementKey", "clientKey", "codeLocked", "modules", "practices", "questions"]);
    const q = "type" in item ? item : null;
    const reference = (code: string | undefined, candidates: Item[]) => candidates.find(i => i.code.toLowerCase() === code?.toLowerCase());
    for (const [key, original] of Object.entries(raw)) {
      if (ignored.has(key)) continue;
      if (q && ((key.startsWith("scale") && q.type !== "likert") || (key.startsWith("range") && !["numeric", "percentage"].includes(q.type)) || (key === "booleanCorrectAnswer" && q.type !== "boolean") || (key === "choices" && !["multiple_choice", "multiple_selection"].includes(q.type)) || (key === "dependencyCondition" && !q.dependsOnQuestionCode) || (key === "notApplicableScore" && !q.allowNotApplicable))) continue;
      let value = typeof original === "string" ? original.trim() : original;
      if (value == null) value = "";
      let text: string | undefined;
      if ((key === "prerequisiteModuleCodes" || key === "coRequisiteModuleCodes" || key === "mutexModuleCodes" || key === "reinforcesModuleCodes" || key === "substitutesModuleCodes") && "practices" in item) {
        value = (item[key] ?? []).map(code => reference(code, siblings)?.clientKey ?? code).sort();
        text = (item[key] ?? []).map(code => { const target = reference(code, siblings); return target ? title(target) : code; }).join("\n") || t("changeNone");
      }
      if (key === "conditionalGatingRules" && "conditionalGatingRules" in item) {
        value = mapGatingReferences(item.conditionalGatingRules ?? [], code => references?.get(code)?.clientKey ?? code);
        text = display(original, key);
      }
      if (key === "code") value = codeSuffix(String(value));
      if (key === "choices" && q) value = (q.choices ?? []).map(c => ({ label: c.label, ...(q.type === "multiple_selection" ? { rawValue: c.rawValue } : { score: c.score }) }));
      if (key === "dependsOnQuestionCode") {
        const target = reference(q?.dependsOnQuestionCode, siblings);
        value = target?.clientKey ?? value;
        text = target ? title(target) : display(original);
      }
      if (key === "branchingRule" && q?.branchingRule) {
        value = mapBranchingReferences(q.branchingRule, code => reference(code, siblings)?.clientKey ?? code);
        text = branchingSummary(q.branchingRule.when, siblings.filter((sibling): sibling is ModelEditorQuestion => "type" in sibling), t, number);
      }
      if (key === "evidenceRequirements" && "questions" in item) {
        const requirements = item.evidenceRequirements ?? [];
        value = requirements.map(requirement => ({ ...requirement,
          ...(requirement.questionCodes && { questionCodes: requirement.questionCodes.map(code => reference(code, item.questions)?.clientKey ?? code).sort() }),
        }));
        text = display(requirements);
      }
      if (key === "dependencyCondition" && q?.dependencyCondition?.type === "multiple_choice") {
        const parent = reference(q.dependsOnQuestionCode, siblings);
        const choices = parent && "choices" in parent ? parent.choices ?? [] : [];
        value = { type: "multiple_choice", options: q.dependencyCondition.optionIds.map(id => {
          const index = choices.findIndex(c => c.id === id);
          return index < 0 ? id : { position: index + 1, label: choices[index].label };
        }) };
      }
      if (["aggregationRule", "type"].includes(key)) text = display(value, key);
      result[key] = { value, text: text ?? display(value, key) };
    }
    return result;
  }
  // Check semantic values, never display placeholders: false and zero are meaningful.
  function isEmpty(value: unknown): boolean {
    return value == null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);
  }
  function changed(before: Fields, after: Fields): ChangeField[] {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => !equal(before[k]?.value ?? "", after[k]?.value ?? "")).map(k => ({ label: label(k), before: before[k]?.text ?? t("changeNotApplicable"), after: after[k]?.text ?? t("changeNotApplicable"), beforeEmpty: isEmpty(before[k]?.value), afterEmpty: isEmpty(after[k]?.value) }));
  }
  function branch(item: Item, status: "added" | "removed", location: ChangeLocation[]): ChangeEntry {
    return { id: `${status}:${item.clientKey}`, title: title(item), path: locationPath(location), location, item: locationItem(item), status, fields: Object.entries(fields(item, [])).filter(([, field]) => !isEmpty(field.value)).map(([key, value]) => ({ label: label(key), before: status === "removed" ? value.text : "", after: status === "added" ? value.text : "", beforeEmpty: status === "added", afterEmpty: status === "removed" })), children: children(item).map(c => branch(c, status, [...location, locationItem(item)])) };
  }
  function compareItems(before: Item[], after: Item[], location: ChangeLocation[], oldReferences: Map<string, Item>, newReferences: Map<string, Item>): ChangeEntry[] {
    const path = locationPath(location);
    const entries: ChangeEntry[] = [];
    const old = new Map(before.map(i => [i.clientKey, i]));
    const next = new Map(after.map(i => [i.clientKey, i]));
    for (const item of after) {
      const previous = old.get(item.clientKey);
      if (!previous) { entries.push(branch(item, "added", location)); continue; }
      const changes = changed(fields(previous, before, oldReferences), fields(item, after, newReferences));
      if (changes.length) entries.push({ id: item.clientKey, title: title(item), path, location, item: locationItem(item), status: "updated", fields: changes });
      entries.push(...compareItems(children(previous), children(item), [...location, locationItem(item)], oldReferences, newReferences));
    }
    for (const item of before) if (!next.has(item.clientKey)) entries.push(branch(item, "removed", location));
    const oldOrder = before.filter(i => next.has(i.clientKey));
    const newOrder = after.filter(i => old.has(i.clientKey));
    if (!equal(oldOrder.map(i => i.clientKey), newOrder.map(i => i.clientKey))) entries.push({ id: `order:${location.map(item => item.key).join("/")}`, title: t("changeOrderTitle"), path, location, status: "order", fields: [{ label: t("changeItemOrder"), before: oldOrder.map(title).join("\n"), after: newOrder.map(title).join("\n"), beforeEmpty: false, afterEmpty: false }] });
    return entries;
  }
  function plainFields(value: Record<string, unknown>): Fields {
    return Object.fromEntries(Object.entries(value).map(([key, v]) => { const normalized = typeof v === "string" ? v.trim() : v ?? ""; return [key, { value: normalized, text: key === "aggregationRule" ? display(normalized, key) : display(normalized) }]; }));
  }

    const overview = (d: MaturityModelEditorDocument) => {
      const values = plainFields({ name: d.name, description: d.description, autoEvaluated: d.autoEvaluated, domainId: d.domainId, aggregationRule: d.aggregationRule });
      values.domainId.text = domains.find(domain => domain.id === d.domainId)?.name ?? (d.domainId == null ? t("notProvided") : t("changeDomain", { id: d.domainId }));
      return values;
    };
    const group = (id: string, name: string, changes: ChangeField[]): ChangeEntry[] => changes.length ? [{ id, title: name, path: "", status: "updated", fields: changes }] : [];
    const overviewEntries = baseline ? group("overview", t("changeModelSettings"), changed(overview(baseline), overview(current))) : [];
    const scale = baseline ? [...new Set([...baseline.levels, ...current.levels].map(l => l.number))].flatMap(number => {
      const a = baseline.levels.find(l => l.number === number); const b = current.levels.find(l => l.number === number);
      const differences = changed(plainFields(a ? { name: a.name, description: a.description } : {}), plainFields(b ? { name: b.name, description: b.description } : {}));
      if ((!a || !b) && !differences.length) differences.push({ label: t("name"), before: a ? display(a.name) : "", after: b ? display(b.name) : "", beforeEmpty: isEmpty(a?.name), afterEmpty: isEmpty(b?.name) });
      return group(`level:${number}`, t("changeLevel", { number }), differences).map(e => ({ ...e, status: !a ? "added" as const : !b ? "removed" as const : e.status }));
    }) : [];
    const structure = baseline ? compareItems(baseline.dimensions, current.dimensions, [], gatingIndex(baseline).byCode, gatingIndex(current).byCode) : current.dimensions.map(i => branch(i, "added", []));
    if (!equal(baseline ? targetProfilesForComparison(baseline) : null, targetProfilesForComparison(current))) structure.push({
      id: "profiles", title: t("changeProfilesTitle"), path: "", status: !baseline?.targetProfiles ? "added" : !current.targetProfiles ? "removed" : "updated",
      fields: [{ label: t("changeProfilesRouting"), before: baseline ? describeTargetProfiles(baseline, t, number) : t("noTargetProfiles"), after: describeTargetProfiles(current, t, number), beforeEmpty: !baseline?.targetProfiles, afterEmpty: !current.targetProfiles }],
    });
    const notes = changed(plainFields({ changelogMarkdown: baseline?.changelogMarkdown ?? "" }), plainFields({ changelogMarkdown: current.changelogMarkdown }));
    const counts = { updated: 0, added: 0, removed: 0, order: 0 };
    [...overviewEntries, ...scale, ...structure].forEach(e => counts[e.status]++);
    return { isNew: !baseline, overview: overviewEntries, scale, structure, releaseNotes: group("notes", t("releaseNotes"), notes)[0] ?? null, counts, limitation: provenance === "source" ? undefined : provenance === "import" ? current.stableIdentityMatching ? t("importIdentityComparison") : t("importLegacyComparison") : t("draftLegacyComparison") };
}

/** Use stable identities; only legacy workbooks fall back to unique codes within their parent. */
export function reconcileDocument(incoming: MaturityModelEditorDocument, current: MaturityModelEditorDocument | null, baseline: MaturityModelEditorDocument | null): MaturityModelEditorDocument {
  const result = structuredClone(incoming);
  const used = new Set<string>();
  const byIdentity = new Map<string, Item[]>();
  const collect = (items: Item[]) => items.forEach(item => {
    if (item.elementKey) {
      const existing = byIdentity.get(item.elementKey) ?? [];
      // Prefer current editor identity when baseline contains the same logical item.
      if (!existing.some(candidate => candidate.clientKey === item.clientKey)) existing.push(item);
      byIdentity.set(item.elementKey, existing);
    }
    collect(children(item));
  });
  collect(current?.dimensions ?? []); collect(baseline?.dimensions ?? []);
  const incomingKeys = new Map<string, number>();
  const count = (items: Item[]) => items.forEach(item => {
    if (item.elementKey) incomingKeys.set(item.elementKey, (incomingKeys.get(item.elementKey) ?? 0) + 1);
    count(children(item));
  });
  count(result.dimensions);
  function reconcile(items: Item[], first: Item[], second: Item[]) {
    for (const item of items) {
      const unique = (pool: Item[]) => { const matches = pool.filter(i => i.code === item.code); return matches.length === 1 && items.filter(i => i.code === item.code).length === 1 ? matches[0] : undefined; };
      const sameKind = (candidate: Item) => ("modules" in candidate) === ("modules" in item) && ("practices" in candidate) === ("practices" in item) && ("questions" in candidate) === ("questions" in item);
      const candidates = item.elementKey ? (byIdentity.get(item.elementKey) ?? []).filter(sameKind) : [];
      const identity = incomingKeys.get(item.elementKey ?? "") === 1 ? candidates.find(candidate => !used.has(candidate.clientKey)) : undefined;
      const a = !item.elementKey && !incoming.stableIdentityMatching ? unique(first) : undefined;
      const b = !item.elementKey && !incoming.stableIdentityMatching ? unique(second) : undefined;
      const match = identity ?? (a && !used.has(a.clientKey) ? a : b && !used.has(b.clientKey) ? b : undefined);
      item.clientKey = match?.clientKey ?? crypto.randomUUID();
      used.add(item.clientKey);
      reconcile(children(item), match ? children(match) : [], b ? children(b) : []);
    }
  }
  reconcile(result.dimensions, current?.dimensions ?? [], baseline?.dimensions ?? []);
  return result;
}

export type ChangeTreeNode = {
  key: string;
  item?: ChangeLocation;
  entry?: ChangeEntry;
  children: ChangeTreeNode[];
};

/** Group by stable identity, so renamed parents and names containing slashes stay together. */
export function buildChangeTree(entries: ChangeEntry[]): ChangeTreeNode[] {
  const roots: ChangeTreeNode[] = [];
  for (const entry of entries) {
    let siblings = roots;
    for (const item of entry.location ?? []) {
      let node = siblings.find(candidate => candidate.key === item.key);
      if (!node) {
        node = { key: item.key, item, children: [] };
        siblings.push(node);
      }
      siblings = node.children;
    }
    const key = entry.item?.key ?? entry.id;
    const existing = siblings.find(node => node.key === key);
    if (existing) {
      existing.entry = entry;
      existing.item = entry.item;
    } else {
      siblings.push({ key, item: entry.item, entry, children: [] });
    }
  }
  return roots;
}
