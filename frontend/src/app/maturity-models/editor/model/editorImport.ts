import type { MaturityModelEditorDocument, MaturityModelEditorImportResponse, WorkbookImportSource } from "@/api/types";
import type { EditorIssue, EditorNotice } from "./editorTypes";
import { hydrateDocument } from "./editorDocument.ts";
import { reconcileDocument } from "./editorChanges.ts";

export const EDIT_VERSION_IMPORT_WARNING = "Importing replaces this draft’s structure, scoring, and release notes. Items absent from the workbook will be removed from the draft. The model’s name, description, and domain are preserved. Retain the hidden identity column when editing an exported workbook; elements without an identity are treated as new. Review all additions, removals, and scoring changes before saving a new inactive version. Existing saved versions and assessments stay unchanged.";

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
    message: data?.issues?.length ? "Workbook could not be imported. Correct the listed cells and try again. Your current draft has been kept."
      : data?.errorDetails || data?.message || failure?.message || "Could not load this workbook. Your current draft has been kept.",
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

export function locateWorkbookIssues(document: MaturityModelEditorDocument, issues: EditorIssue[]): EditorIssue[] {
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
    return { ...issue, source: cell ? `${source.sheet}!${cell}` : `${source.sheet}, row ${source.row}` };
  });
}
