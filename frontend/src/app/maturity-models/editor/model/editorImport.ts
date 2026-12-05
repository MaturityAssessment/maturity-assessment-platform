import type { MaturityModelEditorDocument, MaturityModelEditorImportResponse, WorkbookImportSource } from "@/api/types";
import type { EditorIssue, EditorNotice } from "./editorTypes";
import { hydrateDocument } from "./editorDocument.ts";
import { reconcileDocument } from "./editorChanges.ts";

/** Apply only a completely parsed response. Failed imports never produce a replacement document. */
export function prepareWorkbookImport(
  response: MaturityModelEditorImportResponse,
  editing: boolean,
  current: MaturityModelEditorDocument | null,
  baseline: MaturityModelEditorDocument | null,
): MaturityModelEditorDocument {
  if (!response.success || !response.document) throw new Error(response.errorDetails || response.message || "Could not load this workbook.");
  let document = hydrateDocument(response.document as MaturityModelEditorDocument, editing, true);
  if (editing && current) {
    document.name = current.name;
    document.description = current.description;
    document.domainId = current.domainId;
  }
  if (editing) document = reconcileDocument(document, current, baseline);
  const sources: Record<string, WorkbookImportSource> = {};
  const attach = (path: string, key: string) => {
    if (response.sources?.[path]) sources[key] = response.sources[path];
  };
  attach("model", "model");
  if (editing && sources.model) {
    const { name: _name, description: _description, ...cells } = sources.model.cells;
    sources.model = { ...sources.model, cells };
  }
  document.levels.forEach((_, i) => attach(`levels.${i}`, `level-${i}`));
  document.dimensions.forEach((dimension, d) => {
    const path = `dimensions.${d}`;
    attach(path, dimension.clientKey);
    dimension.modules.forEach((module, m) => {
      const modulePath = `${path}.modules.${m}`;
      attach(modulePath, module.clientKey);
      module.practices.forEach((practice, p) => {
        const practicePath = `${modulePath}.practices.${p}`;
        attach(practicePath, practice.clientKey);
        practice.questions.forEach((question, q) => attach(`${practicePath}.questions.${q}`, question.clientKey));
      });
    });
  });
  attach("targetProfiles", "targetProfiles");
  return { ...document, workbookSources: sources };
}

export function workbookImportNotice(error: unknown): EditorNotice {
  const failure = error as { response?: { data?: Partial<MaturityModelEditorImportResponse> }; message?: string };
  const data = failure?.response?.data;
  return {
    type: "error",
    message: "",
    messageKey: data?.issues?.length ? "workbookFailedCells" : "workbookFailed",
    details: data?.issues,
  };
}

const camelCase = (field: string) => field.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

export function removeWorkbookLevelSource(sources: MaturityModelEditorDocument["workbookSources"], removedIndex: number) {
  if (!sources) return undefined;
  return Object.fromEntries(Object.entries(sources).flatMap(([key, source]) => {
    const match = key.match(/^level-(\d+)$/);
    if (!match) return [[key, source]];
    const index = Number(match[1]);
    return index === removedIndex ? [] : [[`level-${index > removedIndex ? index - 1 : index}`, source]];
  }));
}

export function locateWorkbookIssues(document: MaturityModelEditorDocument, issues: EditorIssue[], translate: import("./ruleMessages").EditorRuleTranslator): EditorIssue[] {
  const sources = document.workbookSources;
  if (!sources) return issues;
  return issues.map(issue => {
    const levelKey = issue.field?.match(/^level-\d+/)?.[0];
    let key = issue.questionKey || issue.selection?.key || levelKey || (issue.step === "overview" ? "model" : issue.step === "profiles" ? "targetProfiles" : undefined);
    // Weight controls may live on the parent, but their source is the child.
    if (issue.field) key = Object.keys(sources).find(candidate => issue.field!.includes(candidate)) || key;
    const source = key ? sources[key] : undefined;
    if (!source) return issue;
    const suffix = issue.field?.replace(key === "model" ? /^model-/ : levelKey ? /^level-\d+-/ : new RegExp(`^[a-z]+-${key}-`), "");
    const property = suffix ? camelCase(suffix) : undefined;
    // Domain selection and preserved model identity have no workbook source.
    if (key === "model" && (!property || !source.cells[property])) return issue;
    const cell = property && source.cells[property];
    return { ...issue, source: cell ? `${source.sheet}!${cell}` : translate("workbookRow", { sheet: source.sheet, row: source.row }) };
  });
}

/** Codes select remedies; source values and schema identifiers remain unchanged. */
export function workbookIssueMessage(issue: import("@/api/types").WorkbookImportIssue, t: import("./ruleMessages").EditorRuleTranslator): string {
  const keys = {"INVALID_WORKBOOK": "workbookIssue_INVALID_WORKBOOK", "UNREADABLE_WORKBOOK": "workbookIssue_UNREADABLE_WORKBOOK", "MIXED_WORKBOOK_FORMAT": "workbookIssue_MIXED_WORKBOOK_FORMAT", "MISSING_HEADER": "workbookIssue_MISSING_HEADER", "MULTIPLE_MODELS": "workbookIssue_MULTIPLE_MODELS", "INVALID_LEVEL_NUMBER": "workbookIssue_INVALID_LEVEL_NUMBER", "UNSUPPORTED_TYPE": "workbookIssue_UNSUPPORTED_TYPE", "INVALID_WORKBOOK_KEY": "workbookIssue_INVALID_WORKBOOK_KEY", "BROKEN_REFERENCE": "workbookIssue_BROKEN_REFERENCE", "INVALID_ELEMENT_IDENTITY": "workbookIssue_INVALID_ELEMENT_IDENTITY", "INVALID_PUBLIC_CODE": "workbookIssue_INVALID_PUBLIC_CODE", "DUPLICATE_PUBLIC_CODE": "workbookIssue_DUPLICATE_PUBLIC_CODE", "MISSING_SHEET": "workbookIssue_MISSING_SHEET", "DUPLICATE_HEADER": "workbookIssue_DUPLICATE_HEADER", "UNSUPPORTED_COLUMN": "workbookIssue_UNSUPPORTED_COLUMN", "INVALID_BOOLEAN": "workbookIssue_INVALID_BOOLEAN", "UNSUPPORTED_VALUE": "workbookIssue_UNSUPPORTED_VALUE", "INVALID_NUMBER": "workbookIssue_INVALID_NUMBER", "INVALID_JSON": "workbookIssue_INVALID_JSON", "CONFLICTING_CONFIGURATION": "workbookIssue_CONFLICTING_CONFIGURATION", "UNSUPPORTED_RANGE": "workbookIssue_UNSUPPORTED_RANGE", "INCOMPATIBLE_FIELD": "workbookIssue_INCOMPATIBLE_FIELD", "AMBIGUOUS_REFERENCE": "workbookIssue_AMBIGUOUS_REFERENCE", "CONFLICTING_REFERENCE": "workbookIssue_CONFLICTING_REFERENCE", "DUPLICATE_IDENTIFIER": "workbookIssue_DUPLICATE_IDENTIFIER", "INVALID_REFERENCE_GRAPH": "workbookIssue_INVALID_REFERENCE_GRAPH", "INVALID_TARGET_PROFILES": "workbookIssue_INVALID_TARGET_PROFILES", "CELL_ERROR": "workbookIssue_CELL_ERROR", "FORMULA_ERROR": "workbookIssue_FORMULA_ERROR"} as const;
  return t(Object.hasOwn(keys, issue.code) ? keys[issue.code as keyof typeof keys] : "workbookIssueUnknown");
}

export function workbookWarningMessage(issue: import("@/api/types").WorkbookImportIssue, t: import("./ruleMessages").EditorRuleTranslator): string {
  const keys = { IGNORED_SHEET: "workbookWarning_IGNORED_SHEET", IGNORED_LEGACY_LEVELS: "workbookWarning_IGNORED_LEGACY_LEVELS", IGNORED_ACTIVATION: "workbookWarning_IGNORED_ACTIVATION", DEFAULT_LEVELS: "workbookWarning_DEFAULT_LEVELS", CONVERTED_LEGACY_RANGES: "workbookWarning_CONVERTED_LEGACY_RANGES" } as const;
  return t(Object.hasOwn(keys, issue.code) ? keys[issue.code as keyof typeof keys] : "workbookWarningUnknown", { sheet: issue.sheet ?? "" });
}
